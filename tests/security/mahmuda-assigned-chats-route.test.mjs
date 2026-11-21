import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
import {centralCommunicationEnabled,communicationWritesEnabled} from '../../src/lib/lead-routing/communication-mode.ts';
import {staffSendEnabled} from '../../src/lib/lead-routing/staff-send-gate.ts';

const path='../../src/app/api/lead-routing/inbox/[company]/chats/route.ts';
const compiled=ts.transpileModule(readFileSync(new URL(path,import.meta.url),'utf8'),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},
}).outputText;
const origin='https://probashlink.com',ref='qxuxaymcsrjpzjserwzd';
const user='00000000-0000-4000-8000-000000000007';
class AccessError extends Error {constructor(status,code){super(code);this.status=status;}}
const mark={scope:'staff',id:'11',version:'1',throughTime:'2026-11-20T01:02:03.123456Z',throughEvent:'wamid.synthetic'};
function fixture(overrides={},role='staff',returnedUser=user){
  const env={NODE_ENV:'production',VERCEL_ENV:'production',PROBASHLINK_COMMUNICATION_MODE:'central',
    PROBASHLINK_COMMUNICATION_WRITES_ENABLED:'true',LEAD_ROUTING_STAFF_INBOX_ENABLED:'true',...overrides};
  const calls=[];
  const actor={user:{id:user},companyRole:role,supabase:{rpc:async(name,args)=>{
    calls.push({name,args});
    return {data:name==='app_mahmuda_mark_chat_seen'?true:{rows:[],actor:returnedUser}};
  }}};
  const modules={
    '@/lib/companies/access':{requireCompanyAccess:async(company)=>{assert.equal(company,'mahmuda');return actor;}},
    '@/lib/lead-routing/communication-mode':{centralCommunicationEnabled:()=>centralCommunicationEnabled(env),communicationWritesEnabled:()=>communicationWritesEnabled(env)},
    '@/lib/lead-routing/staff-send-gate':{staffSendEnabled},
    '@/lib/lead-routing/project-refs.mjs':{projectRefs:{alislah:ref}},
    '@/lib/security/access':{AccessError,accessFailure:e=>Response.json({error:e.message},{status:e.status??500})},
    '@/lib/security/auth-config':{authConfiguration:async()=>({url:'https://'+ref+'.supabase.co'})},
    '@/lib/security/http':{privateHeaders:{'Cache-Control':'private, no-store'},readJson:r=>r.json()},
    '@/lib/security/workspace-origin':{workspaceReadOrigin:r=>new URL(r.url).origin===origin},
  };
  const exports={};
  vm.runInNewContext(compiled,{require:key=>{assert.ok(modules[key],key);return modules[key];},exports,process:{env},URL,Response,Date});
  const request=(method='GET',search='',body=mark,company='mahmuda')=>exports[method](
    new Request(origin+'/api/lead-routing/inbox/'+company+'/chats'+search,
      method==='POST'?{method,headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(body)}:{}),{params:Promise.resolve({company})});
  return {request,calls};
}

test('CHATS GET uses personal scope, exact inquiry ID and the verified actor',async()=>{
  const f=fixture();const response=await f.request('GET','?id=11');
  assert.equal(response.status,200);assert.match(response.headers.get('cache-control'),/no-store/);
  const data=await response.json();assert.equal(data.actor,user);assert.equal(data.canMarkSeen,true);assert.equal(data.canSendReply,true);
  assert.equal(f.calls[0].name,'app_mahmuda_assigned_chats');assert.equal(f.calls[0].args.p_id,'11');assert.equal(f.calls[0].args.p_scope,'staff');
  assert.equal((await fixture({},'staff','different subject').request()).status,503);
});

test('other agencies, roles, forged filters and conflicting cursors stop before the RPC',async()=>{
  for(const [company,role,query,status] of [
    ['srp','staff','',404],['mahmuda','operations','',403],['mahmuda','staff','?scope=agency',403],
    ['mahmuda','staff','?staff=2',400],['mahmuda','staff','?scope=staff&scope=agency',400],
    ['mahmuda','staff','?id=11&beforeId=10&beforeTime=2026-11-20T00:00:00Z',400],
  ]){
    const f=fixture({},role);assert.equal((await f.request('GET',query,null,company)).status,status);assert.equal(f.calls.length,0);
  }
  const f=fixture({},'admin');assert.equal((await f.request('GET','?scope=agency')).status,200);
});

test('central read acknowledgements require a verified production release and enabled writes',async()=>{
  for(const env of [{NODE_ENV:'development'},{VERCEL_ENV:'preview'},{APP_ENV:'localqa'},{APP_ENV:'isolated'},
    {UPGRADE_PREVIEW:'true'},{PROBASHLINK_COMMUNICATION_DEMO:'true'},{ROUTING_FIXTURE_DATABASE:'fixture'},
    {PROBASHLINK_COMMUNICATION_WRITES_ENABLED:'false'}]){
    const f=fixture(env);const data=await (await f.request()).json();assert.equal(data.canMarkSeen,false);assert.equal(data.canSendReply,false);
    assert.equal((await f.request('POST')).status,403);assert.equal(f.calls.length,1);assert.equal(f.calls[0].name,'app_mahmuda_assigned_chats');
  }
  const f=fixture();assert.equal((await f.request('POST','',{...mark,actor:user})).status,400);assert.equal(f.calls.length,0);
  assert.equal((await f.request('POST')).status,200);assert.equal(f.calls[0].args.p_event,'wamid.synthetic');
});

test('disabling routed replies leaves private read acknowledgements available',async()=>{
  const f=fixture({PROBASHLINK_ROUTED_REPLY_MODE:'disabled'});
  const data=await (await f.request()).json();
  assert.equal(data.canMarkSeen,true);
  assert.equal(data.canSendReply,false);
});
