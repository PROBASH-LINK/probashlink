import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import ts from 'typescript';
import {projectRefs} from '../../src/lib/lead-routing/project-refs.mjs';

const key='10000000-0000-4000-8000-000000000011';
const active={NODE_ENV:'production',VERCEL_ENV:'production',LEAD_ROUTING_STAFF_INBOX_ENABLED:'true',PROBASHLINK_ROUTED_REPLY_MODE:'smoke'};
const central={...active,PROBASHLINK_COMMUNICATION_MODE:'central',PROBASHLINK_ROUTED_REPLY_MODE:'enabled'};

function compile(file,imports={},globals={}){
  const source=readFileSync(new URL('../../'+file,import.meta.url),'utf8');
  const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  const exports={};
  runInNewContext(code,{exports,require(name){assert.ok(Object.hasOwn(imports,name),name);return imports[name];},
    Request,Response,AbortSignal,URL,TextDecoder,Uint8Array,...globals});
  return exports;
}
const gate=compile('src/lib/lead-routing/staff-send-gate.ts');
const policy=compile('src/lib/security/policy.ts');
class AccessError extends Error{constructor(status,msg){super(msg);this.status=status;}}
const accessFailure=e=>Response.json({error:e.message},{status:e.status??500});
const http=compile('src/lib/security/http.ts',{'./access':{AccessError},'./policy':policy});

test('direct send gate requires explicit production web platform, release and mode',()=>{
  for(const env of [{},{NODE_ENV:'development'},{VERCEL_ENV:undefined},{VERCEL_ENV:'preview'},{APP_ENV:'isolated'},
    {ROUTING_FIXTURE_DATABASE:'/tmp/synthetic'},{UPGRADE_PREVIEW:'true'},{LEAD_ROUTING_STAFF_INBOX_ENABLED:'false'},
    {PROBASHLINK_ROUTED_REPLY_MODE:undefined},{PROBASHLINK_ROUTED_REPLY_MODE:'observe'}]){
    if(!Object.keys(env).length)assert.equal(gate.staffSendEnabled(env),false);
    else assert.equal(gate.staffSendEnabled({...active,...env}),false);
  }
  assert.equal(gate.staffSendEnabled({...active,PROBASHLINK_COMMUNICATION_MODE:'central',PROBASHLINK_ROUTED_REPLY_MODE:undefined}),true);
  assert.equal(gate.staffSendEnabled({...active,PROBASHLINK_COMMUNICATION_MODE:'central',PROBASHLINK_ROUTED_REPLY_MODE:'off'}),false);
  for(const mode of ['smoke','enabled'])assert.equal(gate.staffSendEnabled({...active,PROBASHLINK_ROUTED_REPLY_MODE:mode}),true);
});

function broker({env=active,agency='srp',companyRole='staff',needsLogin=false,grants=[{id:'42',agency}],sessionUser='u',
  owner={subject:'u',agency,version:1,staff:'7',channel:'whatsapp'},authUrl='https://'+projectRefs.alislah+'.supabase.co',outcome='accepted'}={}){
  const calls=[],auth=[];
  const actor={user:{id:'u'},companyRole,supabase:{rpc:async(name,p)=>{
    auth.push([name,p]);
    if(name==='app_marketplace_reply_identity')return {data:owner};
    assert.ok(['app_marketplace_staff_scope','routing_my_scope'].includes(name),name);
    return {data:grants};
  },auth:{getUser:async()=>({data:{user:needsLogin?null:{id:'u'}}}),
    getSession:async()=>({data:{session:{user:{id:sessionUser},access_token:'synthetic-user-session'}}})}}};
  const authorize=async scope=>{auth.push(scope);if(needsLogin)throw new AccessError(401,'SIGN_IN_REQUIRED');return actor;};
  const {POST}=compile('src/app/api/lead-routing/inbox/[company]/send/route.ts',{
    '@/lib/companies/catalog':{isCompanyId:value=>Object.hasOwn(projectRefs,value)},
    '@/lib/companies/access':{requireCompanyAccess:authorize},
    '@/lib/security/access':{AccessError,accessFailure,requirePermission:authorize},
    '@/lib/security/auth-config':{authConfiguration:async()=>({url:authUrl,key:'synthetic-public-key',preview:false})},
    '@/lib/security/http':http,'@/lib/security/policy':policy,'@/lib/lead-routing/project-refs.mjs':{projectRefs},
    '@/lib/security/workspace-origin':compile('src/lib/security/workspace-origin.ts',{'./policy':policy}),
    '@/utils/supabase/server':{createServerSupabase:async()=>actor.supabase},
    '@/lib/lead-routing/communication-mode':compile('src/lib/lead-routing/communication-mode.ts'),
    '@/lib/lead-routing/staff-send-gate':gate
  },{process:{env},fetch:async(url,init)=>{calls.push({url,init});
    if(outcome==='timeout')throw new Error('synthetic timeout');
    return Response.json({state:outcome},{status:outcome==='denied'?403:200});
  }});
  return {calls,auth,post:(body={id:'42',requestId:key},company=agency)=>POST(new Request('https://probashlink.com/api/lead-routing/inbox/'+company+'/send',{
    method:'POST',headers:{'content-type':'application/json',origin:'https://probashlink.com'},body:JSON.stringify(body)}),{params:Promise.resolve({company})})};
}
test('disabled broker, untrusted company/session, forged fields and unsafe IDs never dispatch',async()=>{
  for(const [config,body,company,status] of [
    [{env:{}},undefined,'srp',404],[{},undefined,'unknown',404],[{needsLogin:true},undefined,'srp',401],
    [{companyRole:'admin'},undefined,'srp',403],[{grants:[]},undefined,'srp',403],
    [{grants:[{id:'42',agency:'ayman'}]},undefined,'srp',403],[{sessionUser:'another'},undefined,'srp',401],
    [{authUrl:'https://'+projectRefs.ayman+'.supabase.co'},undefined,'srp',503],
    [{},{id:'42',requestId:key,text:'injected'},'srp',400],[{},{id:'9999999999999999',requestId:key},'srp',400]
  ]){
    const b=broker(config);
    assert.equal((await b.post(body,company)).status,status);
    assert.equal(b.calls.length,0);
  }
});
test('broker submits only the durable intent key and scoped id using verified session and public key',async()=>{
  for(const agency of ['alislah','srp','thawabet','mahmuda','ayman']){
    const b=broker({agency});
    const r=await b.post();
    assert.equal(r.status,200);assert.deepEqual(await r.json(),{state:'accepted'});
    assert.equal(b.calls.length,1);const {url,init}=b.calls[0];
    assert.equal(url,'https://'+projectRefs.alislah+'.supabase.co/functions/v1/ai-channel/routed-reply');
    assert.deepEqual(JSON.parse(init.body),{id:42,request_id:key});
    assert.equal(init.headers.Authorization,'Bearer synthetic-user-session');
    assert.equal(init.headers.apikey,'synthetic-public-key');
    assert.equal(init.cache,'no-store');assert.equal(init.redirect,'error');
    assert.equal(b.auth[1][0],'routing_my_scope');assert.equal(b.auth[1][1].p_agency,agency);
    assert.equal(b.auth[1][1].p_id,'42');
  }
});
test('timeout, edge rejection and ambiguous provider state hold the attempt without replay',async()=>{
  for(const outcome of ['timeout','denied','review']){
    const b=broker({outcome});const r=await b.post();
    assert.equal(r.status,409);assert.deepEqual(await r.json(),{state:'review'});assert.equal(b.calls.length,1);
  }
});

test('Mahmuda WhatsApp inquiry uses only the official marketplace sender with its scoped intent',async()=>{
  const b=broker({env:central,agency:'mahmuda'});
  assert.equal((await b.post()).status,200);
  assert.deepEqual(b.auth.map(([operation])=>operation),['app_marketplace_staff_scope','app_marketplace_reply_identity']);
  assert.equal(b.auth[0][1].p_agency,'mahmuda');
  assert.equal(b.auth[1][1].p_id,'42');
  assert.equal(b.calls.length,1);
  const [{url,init}]=b.calls;
  assert.equal(url,'https://'+projectRefs.alislah+'.supabase.co/functions/v1/marketplace-channel/staff-wa-send');
  assert.deepEqual(JSON.parse(init.body),{id:42,request_id:key});
  assert.equal(init.headers.Authorization,'Bearer synthetic-user-session');
});

test('Mahmuda unverified origin, unauthorized ownership and client sender selection stop before dispatch',async()=>{
  const owner={subject:'u',agency:'mahmuda',staff:'7',version:1};
  const valid={id:'42',requestId:key};
  for(const [records,body,expected] of [
    [{owner:{...owner,channel:null}},valid,400], [{owner},valid,400], [{owner:{...owner,channel:'unknown'}},valid,400],
    [{owner:null},valid,403], [{owner:{...owner,agency:'srp',channel:'whatsapp'}},valid,403],
    [{grants:[{id:'42',agency:'srp'}]},valid,403], [{owner:{...owner,subject:'other',channel:'whatsapp'}},valid,403],
    [{},{...valid,sender:'mahmuda'},400], [{},{...valid,origin:'whatsapp'},400], [{},{...valid,channel:'linked_whatsapp'},400],
  ]){
    const b=broker({env:central,agency:'mahmuda',...records});
    assert.equal((await b.post(body)).status,expected);
    assert.equal(b.calls.length,0);
  }
});

test('other agencies retain their historical route when marketplace origin is absent',async()=>{
  for(const agency of ['alislah','thawabet','srp','ayman']){
    const b=broker({env:central,agency,owner:{subject:'u',agency,channel:null}});
    assert.equal((await b.post()).status,200);
    assert.equal(b.calls.length,1);
    assert.equal(b.calls[0].url,'https://'+projectRefs.alislah+'.supabase.co/functions/v1/ai-channel/routed-reply');
  }
});
