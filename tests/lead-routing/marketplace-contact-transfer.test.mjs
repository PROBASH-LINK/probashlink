import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
import { PGlite } from '@electric-sql/pglite';
import { setup } from './central-marketplace-fixture.mjs';

const account='1316430438228100', session='e'.repeat(64);
const apply=async(db,name)=>db.exec(await readFile(new URL('../../supabase/migrations/'+name+'.sql',import.meta.url),'utf8'));
const first=async(db,sql,args=[])=>Object.values((await db.query(sql,args)).rows[0])[0];
const web=(db,key,parent=null,text='Customer question')=>first(db,
  "select public.app_marketplace_web_inquiry($1,$2,'saudi','drive','driver','agency-six',$3,$4,false,false)",[session,key,text,parent]);

test('transfer HTTP only allows a verified same-origin Master decision and exposes the actual recorded result',async()=>{
  const source=await readFile(new URL('../../src/app/api/admin/communication/transfer/route.ts',import.meta.url),'utf8');
  const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  const origin='https://fixture.invalid',project='https://central.fixture.invalid';
  const calls=[];
  let config={url:project,preview:false}, enabled=false, verified=true, rpcError=null, rpcResult={state:'approved',successor:'42'};
  class AccessError extends Error{constructor(status,code){super(code);this.status=status;}}
  const scope={
    '@/lib/lead-routing/agency-intake-policy':{centralRoutingDecisionsEnabled:()=>enabled},
    '@/lib/security/access':{AccessError,accessFailure:error=>Response.json({error:error.message},{status:error.status})},
    '@/lib/security/auth-config':{authConfiguration:async()=>config},
    '@/lib/security/http':{privateHeaders:{'Cache-Control':'private, no-store'},readJson:request=>request.json()},
    '@/lib/security/master-owner':{requireMasterOwner:async()=>{
      if(!verified)throw new AccessError(403,'MASTER_ACCESS_DENIED');
      return {organizationId:'verified-org',supabase:{rpc:async(name,args)=>{
        calls.push({name,args:{...args}});return {data:rpcResult,error:rpcError};
      }}};
    }},
    '@/lib/security/owner-pilot':{ownerPilotOrigin:project},
    '@/lib/security/workspace-origin':{workspaceSameOrigin:request=>request.headers.get('origin')===origin},
  };
  const api={};vm.runInNewContext(js,{exports:api,require:name=>scope[name],Response,URL,process:{env:{APP_ORIGIN:origin}}});
  const post=(body={id:'13',approve:true},actualOrigin=origin,search='')=>api.POST(new Request(origin+'/api/admin/communication/transfer'+search,{
    method:'POST',headers:{origin:actualOrigin,'Content-Type':'application/json'},body:JSON.stringify(body),
  }));
  assert.equal((await post()).status,404);enabled=true;
  assert.equal((await post(undefined,'https://other.invalid')).status,403);
  config={url:project,preview:true};assert.equal((await post()).status,503);
  config={url:'https://other.invalid',preview:false};assert.equal((await post()).status,503);
  config={url:project,preview:false};verified=false;assert.equal((await post()).status,403);verified=true;
  for(const invalid of [{id:13,approve:true},{id:'9223372036854775808',approve:true},{id:'13',approve:'true'},{id:'13',approve:true,p_org:'other-org'}]){
    assert.equal((await post(invalid)).status,400);
  }
  assert.equal((await post(undefined,origin,'?agency=other')).status,400);
  assert.deepEqual(calls,[]);
  const response=await post();assert.equal(response.status,200);
  assert.equal(response.headers.get('cache-control'),'private, no-store');
  assert.deepEqual(await response.json(),{state:'approved',successor:'42'});
  assert.deepEqual(calls,[{name:'app_master_review_marketplace_transfer',args:{p_org:'verified-org',p_id:'13',p_approve:true}}]);
  rpcError={code:'55000'};assert.equal((await post()).status,409);
  rpcError=null;assert.equal((await post({id:'13',approve:false})).status,503);
  rpcResult={state:'declined',successor:null};assert.deepEqual(await (await post({id:'13',approve:false})).json(),rpcResult);
});

test('customer consent and Master decision produce one separate successor without disclosing source history',async()=>{
  const db=new PGlite();
  try{
    await setup(db);
    await apply(db,'20261120031000_marketplace_transfer_review');
    const owner=randomUUID(), org=randomUUID(), receipt=randomUUID(), transfer=randomUUID();
    await db.query('insert into public.app_organizations values($1,true)',[org]);
    await db.query('update lead_routing.master_read_control set organization_id=$1',[org]);
    await db.exec("create or replace function app_private.master_identity(uuid,uuid) returns boolean language sql stable as $$select $1=nullif(current_setting('test.master',true),'')::uuid$$");
    await db.query("select set_config('test.master',$1,false)",[owner]);
    const ask=(consented,peer=session,key=transfer)=>first(db,
      "select public.app_marketplace_web_transfer($1,$2,$3,'agency-seven',$4)",[peer,receipt,key,consented]);
    await db.exec('set role service_role');
    await web(db,receipt);
    await assert.rejects(ask(false),e=>e.code==='22023');
    await assert.rejects(ask(true,'f'.repeat(64)),e=>e.code==='22023');
    assert.deepEqual(await ask(true),{request:transfer,state:'pending'});
    assert.deepEqual(await ask(true),{request:transfer,state:'pending'});
    await assert.rejects(web(db,transfer),e=>e.code==='23505');
    await db.exec('reset role;set role authenticated');
    await assert.rejects(first(db,'select public.app_master_marketplace_transfers($1)',[org]),e=>e.code==='42501');
    await db.query("select set_config('test.subject',$1,false)",[owner]);
    const pending=await first(db,'select public.app_master_marketplace_transfers($1)',[org]);
    assert.equal(pending.items.length,1);
    const decide=approve=>first(db,'select public.app_master_review_marketplace_transfer($1,$2,$3)',[org,pending.items[0].id,approve]);
    const decision=await decide(true);
    assert.deepEqual(await decide(true),decision);
    await assert.rejects(decide(false),e=>e.code==='55000');
    await db.exec('reset role;set role service_role');
    assert.deepEqual(await ask(true),{request:transfer,state:'approved',inquiryState:'assigned'});
    await assert.rejects(web(db,randomUUID(),receipt),e=>e.code==='22023');
    await db.exec('reset role');
    const {rows}=await db.query(`select c.agency,c.staff,c.closed_at is not null as closed,
      (select count(*)::int from lead_routing.event e where e.conversation=c.id) as messages
      from lead_routing.conversation c order by id`);
    assert.deepEqual(rows,[{agency:'agency-six',staff:'one',closed:true,messages:1},
      {agency:'agency-seven',staff:'one',closed:false,messages:0}]);
    const nextReceipt=randomUUID(), declined=randomUUID(), waiting=randomUUID();
    await first(db,"select public.app_marketplace_web_inquiry($1,$2,'saudi','drive','driver','agency-six','Separate job request',null,false,true)",[session,nextReceipt]);
    const requestAgain=id=>first(db,"select public.app_marketplace_web_transfer($1,$2,$3,'agency-seven',true)",[session,nextReceipt,id]);
    const reviewAgain=async (id,approve)=>{
      const transferId=await first(db,'select id from lead_routing.marketplace_transfer where request_id=$1',[id]);
      return first(db,'select public.app_master_review_marketplace_transfer($1,$2,$3)',[org,transferId,approve]);
    };
    await requestAgain(declined);
    assert.deepEqual(await reviewAgain(declined,false),{state:'declined',successor:null});
    assert.equal((await requestAgain(declined)).state,'declined');
    await requestAgain(waiting);
    await db.exec("update lead_routing.staff set available=false where agency='agency-seven'");
    await reviewAgain(waiting,true);
    assert.equal((await requestAgain(waiting)).inquiryState,'consent_required');
  }finally{await db.close();}
});

test('only both ends of an explicit opt-in open WhatsApp contact on the original inquiry',async()=>{
  const db=new PGlite();
  try{
    await setup(db);
    await db.exec("create table ai_private.channels(account_id text,channel text,enabled boolean,verified_at timestamptz,webhook_verified_at timestamptz);"+
      "insert into ai_private.channels values('1316430438228100','whatsapp',true,now(),now())");
    await apply(db,'20261120032000_marketplace_contact_consent');
    const receipt=randomUUID(), phone='00000098765',at=new Date();
    await db.exec('set role service_role');
    await web(db,receipt);
    const issue=(key=receipt,confirmed=true)=>first(db,'select public.app_marketplace_web_contact_token($1,$2,$3)',[session,key,confirmed]);
    const connect=(id,token,from=phone)=>first(db,'select public.app_marketplace_connect_whatsapp($1,$2,$3,$4,$5)',[account,id,from,at,token]);
    const wa=(id,text)=>first(db,'select public.app_marketplace_whatsapp($1,$2,$3,$4,$5)',[account,id,phone,at,{type:'text',text}]);
    await assert.rejects(issue(receipt,false),e=>e.code==='22023');
    await assert.rejects(issue(randomUUID()),e=>e.code==='22023');
    const old=await issue(), current=await issue();
    assert.equal(current.expiresIn,600);
    assert.match(current.token,/^[0-9a-f]{64}$/);
    await connect('rotated',old.token);
    await connect('malformed','');
    await db.exec('reset role');
    await db.query(`insert into lead_routing.peer_lane values($1,encode(sha256(convert_to($2,'UTF8')),'hex'),$2,'legacy')`,
      [account,'00000022222']);
    await db.exec('set role service_role');
    assert.equal(await connect('legacy',current.token,'00000022222'),'legacy');
    await connect('first',current.token);
    assert.equal(await connect('first',current.token),'central');
    await assert.rejects(connect('first',current.token,'00000098888'),e=>e.code==='23505');
    await connect('reuse',current.token,'00000098888');
    await wa('followup','Please tell me more');
    await wa('followup','Please tell me more');
    await db.exec('reset role');
    const source=await first(db,'select conversation from lead_routing.marketplace_web_event where request_id=$1',[receipt]);
    const target=()=>first(db,'select lead_routing.marketplace_verified_contact($1)',[source]);
    assert.equal(await target(),phone);
    assert.equal(await first(db,'select count(*)::int from lead_routing.marketplace_contact_link'),1);
    assert.equal(await first(db,'select count(*)::int from lead_routing.conversation'),1);
    assert.equal(await first(db,'select count(*)::int from lead_routing.marketplace_contact_event where conversation is not null'),1);
    assert.equal(await first(db,"select count(*)::int from lead_routing.message where content::text like '%'||$1||'%' ",[current.token]),0);
    assert.equal(await first(db,"select count(*)::int from lead_routing.event where conversation=$1 and provider_event='followup'",[source]),1);
    await wa('stop','STOP');
    assert.equal(await target(),null);
    const another=randomUUID();
    await first(db,"select public.app_marketplace_web_inquiry($1,$2,'saudi','drive','driver','agency-six','Separate question',null,false,true)",[session,another]);
    const expired=await issue(another);
    await db.query("update lead_routing.marketplace_contact_token set expires_at=now()-interval '1 second' where digest=sha256(convert_to($1,'UTF8'))",[expired.token]);
    await connect('expired',expired.token,'00000033333');
    assert.equal(await first(db,"select conversation is null from lead_routing.marketplace_contact_event where event_id='expired'"),true);
    await db.exec('set role authenticated');
    await assert.rejects(target(),e=>e.code==='42501');
  }finally{await db.close();}
});
