import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as crypto from 'node:crypto';
import vm from 'node:vm';
import ts from 'typescript';

const central='https://qxuxaymcsrjpzjserwzd.supabase.co';
function compiled(path,globals) {
  const code=readFileSync(new URL('../../'+path,import.meta.url),'utf8');
  const js=ts.transpileModule(code,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  const exports={};
  vm.runInNewContext(js,{exports,...globals},{filename:path});
  return exports;
}

function fixture(env={}) {
  const config={NODE_ENV:'production',PROBASHLINK_COMMUNICATION_MODE:'central',PROBASHLINK_COMMUNICATION_WRITES_ENABLED:'true',NEXT_PUBLIC_SUPABASE_URL:central,
    SUPABASE_SERVICE_ROLE_KEY:'synthetic-fixture',...env};
  const process={env:config};
  const mode=compiled('src/lib/lead-routing/communication-mode.ts',{process});
  const calls=[],jar=new Map(),receiptOwners=new Map();
  class AccessError extends Error { constructor(status,code){super(code);this.status=status;} }
  const modules={
    '@/lib/lead-routing/communication-worker':{drainCommunicationAgent:()=>{throw Error('unexpected drain');}},
    'node:crypto':crypto,'next/headers':{cookies:async()=>({get:k=>jar.get(k),set:(k,v,options)=>jar.set(k,{value:v,options})})},
    'next/server':{after:()=>{throw Error('unexpected delivery');}},'@/lib/security/owner-pilot':{ownerPilotOrigin:central},
    '@/lib/security/access':{AccessError,accessFailure:e=>new Response(null,{status:e.status||503})},
    '@/lib/security/policy':{isUuid:v=>typeof v==='string' && /^[a-f0-9-]{36}$/.test(v)},
    '@/lib/security/http':{privateHeaders:{'Cache-Control':'private, no-store'},readJson:r=>r.json(),textField:s=>s.trim()},
    '@/lib/security/preview-write-policy':{previewRuntime:e=>e.APP_ENV==='isolated'},
    '@/lib/security/workspace-origin':{workspaceHostMatches:r=>!r.headers.has('host') || new URL(r.url).host===r.headers.get('host')},
    '@/lib/lead-routing/project-refs.mjs':{serviceHeaders:()=>({})},'@/lib/lead-routing/communication-mode':mode,
  };
  const request=async(url,options)=>{
    assert.ok(url.startsWith(central+'/rest/v1/rpc/'));
    const args=JSON.parse(options.body),name=url.split('/').pop();calls.push({name,args});
    if(name==='app_marketplace_web_inquiry'){
      receiptOwners.set(args.p_request,args.p_session);
      return Response.json({receipt:args.p_request,threadReceipt:args.p_request,state:'review'});
    }
    if(name==='app_marketplace_web_followup'){
      assert.equal(receiptOwners.get(args.p_parent),args.p_session);
      return Response.json({receipt:args.p_request,threadReceipt:args.p_parent,state:'review'});
    }
    if(name==='app_marketplace_web_thread'){
      if(receiptOwners.get(args.p_receipt)!==args.p_session)return Response.json(null);
      return Response.json({state:'review',closed:false,contactStopped:false,private:'internal',
        interest:{country:null,work:null,service:null,agency:null},
        replies:[{body:'Welcome',source:'assistant',created_at:'demo',private:'hidden'}]});
    }
    if(name==='app_marketplace_web_contact_token')return Response.json({token:'a'.repeat(64),expiresIn:600});
    if(name==='app_marketplace_web_transfer')return Response.json({request:args.p_request,state:'pending'});
    throw Error('unexpected RPC');
  };
  const route=compiled('src/app/api/marketplace/inquiries/route.ts',{process,Response,URL,AbortSignal,fetch:request,require:k=>{
    assert.ok(Object.hasOwn(modules,k),k);return modules[k];}});
  const path='https://probashlink.com/api/marketplace/inquiries';
  const post=(data,origin='https://probashlink.com')=>route.POST(new Request(path,{method:'POST',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify(data)}));
  return {route,path,post,jar,calls,mode};
}

test('public website intake is independent of ERP mode and private replies use the receipt-bound session',async()=>{
  const {route,path,post,jar,calls}=fixture();
  const request=crypto.randomUUID(),data={request,text:'General question',confirm:true};
  assert.equal((await post(data)).status,409);
  const ready=await route.GET(new Request(path));
  assert.equal(ready.status,200);
  assert.equal(jar.get('__Host-probashlink-inquiry').options.httpOnly,true);
  assert.equal(jar.get('__Host-probashlink-inquiry').options.secure,true);
  assert.deepEqual(await (await post(data)).json(),{receipt:request,threadReceipt:request,state:'review'});
  assert.equal(calls[0].args.p_country,null);assert.equal(calls[0].args.p_work,null);
  assert.equal(calls[0].args.p_new_inquiry,false);
  assert.equal((await post({...data,request:crypto.randomUUID(),newInquiry:true})).status,200);
  assert.equal(calls.at(-1).args.p_new_inquiry,true);
  const followup=crypto.randomUUID();
  const reply=await post({request:followup,parent:request,replyOnly:true,text:'One more question',confirm:true});
  assert.equal(reply.status,200);
  assert.deepEqual(await reply.json(),{receipt:followup,threadReceipt:request,state:'review'});
  assert.equal(calls.at(-1).name,'app_marketplace_web_followup');
  const response=await route.GET(new Request(path+'?receipt='+request));
  assert.equal(response.status,200);
  assert.deepEqual(await response.json(),{state:'review',closed:false,contactStopped:false,assignedAgency:null,
    requestedAgency:null,waitReason:null,interest:{country:null,work:null,service:null,agency:null},
    replies:[{body:'Welcome',created_at:'demo',source:'assistant'}]});
  assert.match(response.headers.get('Cache-Control'),/no-store/);
  assert.deepEqual(calls.at(-1),{name:'app_marketplace_web_thread',args:{p_receipt:request,p_session:calls[0].args.p_session}});
  assert.notEqual(calls[0].args.p_session,jar.get('__Host-probashlink-inquiry').value);
  jar.clear();
  await route.GET(new Request(path));
  const otherSession=await route.GET(new Request(path+'?receipt='+request));
  assert.equal(otherSession.status,200);
  assert.deepEqual(await otherSession.json(),{replies:[]});
  assert.notEqual(calls.at(-1).args.p_session,calls[0].args.p_session);
});

test('consent requires an explicit same-origin action and preserves the current agency on ordinary messages',async()=>{
  const {route,path,post,calls}=fixture();
  await route.GET(new Request(path));
  const receipt=crypto.randomUUID(),request=crypto.randomUUID();
  const transfer={action:'transfer',receipt,request,agency:'thawabet',confirm:true};
  assert.equal((await post({...transfer,confirm:false})).status,400);
  assert.equal((await post(transfer,'https://outside.invalid')).status,403);
  assert.equal((await post({...transfer,staff:'any'})).status,400);
  assert.equal(calls.length,0);
  assert.deepEqual(await (await post(transfer)).json(),{request,state:'pending'});
  assert.equal(calls.at(-1).name,'app_marketplace_web_transfer');
  const link={action:'whatsapp_consent',receipt,confirm:true};
  assert.equal((await post({...link,confirm:false})).status,400);
  assert.equal((await post({...link,phone:'fictional'})).status,400);
  assert.equal((await (await post(link)).json()).expiresIn,600);
  assert.equal(calls.at(-1).name,'app_marketplace_web_contact_token');
});

test('independent cutover can be disabled and localhost demo flags cannot activate the hosted write path',async()=>{
  const disabled=fixture({PROBASHLINK_DATA_MODE:'central',PROBASHLINK_DATABASE_MODE:'central',PROBASHLINK_COMMUNICATION_MODE:'off'});
  assert.equal((await disabled.route.GET(new Request(disabled.path))).status,404);
  const hosted=fixture({APP_ENV:'localqa',PROBASHLINK_COMMUNICATION_DEMO:'true',APP_ORIGIN:'http://localhost:3000',VERCEL:'1'});
  assert.equal(hosted.mode.localCommunicationDemo(),false);
  assert.equal((await hosted.route.GET(new Request('http://localhost:3000/api/marketplace/inquiries'))).status,403);
  const isolated=fixture({APP_ENV:'isolated'});
  assert.equal((await isolated.route.GET(new Request(isolated.path))).status,404);
});
