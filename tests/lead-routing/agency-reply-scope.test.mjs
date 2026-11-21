import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import {PGlite} from '@electric-sql/pglite';
import ts from 'typescript';
import {communicationWritesEnabled} from '../../src/lib/lead-routing/communication-mode.ts';
import * as sendGate from '../../src/lib/lead-routing/staff-send-gate.ts';
import {missingMasterRpc} from '../../src/lib/lead-routing/missing-master-rpc.ts';
import * as work from '../../src/lib/lead-routing/inbox-work.ts';
import {setup} from './central-marketplace-fixture.mjs';
import {setupInformationDirectory} from './information-routing-fixture.mjs';

const source=path=>readFileSync(new URL('../../'+path,import.meta.url),'utf8');
const env={NODE_ENV:'production',VERCEL_ENV:'production',PROBASHLINK_COMMUNICATION_MODE:'central',
  PROBASHLINK_COMMUNICATION_WRITES_ENABLED:'true',LEAD_ROUTING_STAFF_INBOX_ENABLED:'true'};
class AccessError extends Error { constructor(status,code){super(code); this.status=status;} }
const imports={'@/lib/lead-routing/missing-master-rpc':{missingMasterRpc},'./recorded-inbox':{},'@/lib/security/access':{AccessError},'@/lib/security/http':{},'@/lib/lead-routing/inbox-work':work,
  '@/lib/lead-routing/communication-mode':{communicationWritesEnabled:()=>communicationWritesEnabled(env)},
  '@/lib/lead-routing/staff-send-gate':sendGate};
const api={};
vm.runInNewContext(ts.transpileModule(source('src/app/api/lead-routing/inbox/[company]/work-inbox.ts'),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},
}).outputText,{exports:api,process:{env},require:key=>{assert.ok(Object.hasOwn(imports,key),key);return imports[key];}});
const read=(client,agency,id)=>api.readWorkInbox(client,agency,new URLSearchParams({scope:'agency'}),id,null,null);

test('five agency supervisor views offer the assigned reply only to the same current personal Staff owner',async t=>{
  const db=new PGlite();t.after(()=>db.close());
  await setup(db);
  const people=await setupInformationDirectory(db);
  await db.exec(`create table public.ai_settings(key text,value text);
    create table ai_private.channels(account_id text,channel text,enabled boolean,verified_at timestamptz,webhook_verified_at timestamptz);
    create table ai_private.delivery_jobs(account_id text,channel text,peer text);`);
  for(const name of ['20261120010000_marketplace_communication','20261120032000_marketplace_contact_consent',
    '20261120040000_marketplace_linked_replies','20261120235900_marketplace_communication_monitoring',
    '20261121000000_marketplace_agency_admin_access']){
    await db.exec(source('supabase/migrations/'+name+'.sql'));
  }
  const cases={};
  for(const [agency,subject] of Object.entries(people)){
    await db.query("update lead_routing.agency set approved=true,connection_verified_until=now()+interval '1 day' where id=$1",[agency]);
    await db.query(`insert into lead_routing.staff(agency,id,position,auth_user_id,staff_role,active,lead_permission,suspended,membership_verified_until)
      values($1,'107',1,$2,'Staff',true,true,false,now()+interval '1 day')`,[agency,subject]);
    // The agency oversight grant is independently verified; it does not convey personal Staff ownership.
    const supervisor=randomUUID();
    await db.query("insert into auth.users values($1,now(),false,null,null)",[supervisor]);
    await db.query(`insert into lead_routing.staff(agency,id,position,auth_user_id,active,suspended,membership_verified_until)
      values($1,'108',2,$2,true,false,now()+interval '1 day')`,[agency,supervisor]);
    for(const [member,id] of [[subject,'107'],[supervisor,'108']]){
      await db.query("insert into lead_routing.marketplace_member values($1,$2,$3,'admin',true,now()+interval '1 day')",[agency,id,member]);
    }
    const {rows:[lead]}=await db.query(`insert into lead_routing.conversation(account,peer_key,agency,staff)
      values ('1316430438228100',$1,$2,'107') returning id::text,agency,staff,version::text`,['fixture:'+agency,agency]);
    cases[agency]={subject,supervisor,lead:{...lead,open:true,channel:'whatsapp'}};
  }
  const signIn=async subject=>{await db.exec('reset role');await db.query("select set_config('test.subject',$1,false)",[subject]);await db.exec('set role authenticated');};
  const permitted=async agency=>(await db.query('select public.app_marketplace_can_supervise($1) as ok',[agency])).rows[0].ok;
  for(const [agency,{subject,supervisor,lead}] of Object.entries(cases)){
    const client={rpc:async(name,args)=>{
      if(name==='app_marketplace_inbox_detail'){
        return await permitted(args.p_agency)?{data:{lead,messages:[]}}:{error:{code:'42501'}};
      }
      assert.equal(name,'app_marketplace_staff_scope');assert.equal(args.p_agency,agency);assert.equal(args.p_id,lead.id);
      return {data:(await db.query('select * from public.app_marketplace_staff_scope($1,$2,$3)',
        [args.p_agency,args.p_id,args.p_before])).rows};
    }};
    await signIn(subject);
    assert.equal((await read(client,agency,lead.id)).canOpenAssignedReply,true,agency);
    await signIn(supervisor);
    assert.equal((await read(client,agency,lead.id)).canOpenAssignedReply,false,agency);
    await signIn(cases[agency==='srp'?'alislah':'srp'].subject);
    await assert.rejects(read(client,agency,lead.id),e=>e.status===403);
    await signIn(randomUUID());
    await assert.rejects(read(client,agency,lead.id),e=>e.status===403);
    await db.exec('reset role');
    await db.query("update lead_routing.agency set connection_verified_until=now()-interval '1 minute' where id=$1",[agency]);
    await signIn(subject);
    assert.equal((await read(client,agency,lead.id)).canOpenAssignedReply,false,agency);
    await db.exec('reset role');
    await db.query("update lead_routing.staff set membership_verified_until=now()-interval '1 minute' where agency=$1 and id='107'",[agency]);
    await signIn(subject);
    await assert.rejects(read(client,agency,lead.id),e=>e.status===403);
  }
});

test('the permission probe is current, exact, non-mutating and fails closed without losing the agency read',async()=>{
  const lead={id:'3',agency:'srp',staff:'11',version:'8',open:true,channel:'whatsapp'};
  const run=(scopeResult,record=lead)=>read({rpc:async(name)=>{
    if(name==='app_marketplace_inbox_detail')return {data:{lead:record,messages:[]}};
    assert.equal(name,'app_marketplace_staff_scope');return scopeResult();
  }},'srp','3');
  for(const grant of [{...lead,agency:'ayman'},{...lead,id:'4'},{...lead,version:'7'},{...lead,staff:'12'}]){
    assert.equal((await run(()=>({data:[grant]}))).canOpenAssignedReply,false);
  }
  for(const result of [()=>({data:[]}),()=>({data:[lead,lead]}),()=>({error:{code:'42501'}}),()=>{throw Error('offline');}]){
    assert.equal((await run(result)).canOpenAssignedReply,false);
  }
  let probes=0;const authorized=()=>{probes++;return {data:[lead]};};
  for(const record of [{...lead,open:false},{...lead,channel:'messenger'},{...lead,version:null}]){
    assert.equal((await run(authorized,record)).canOpenAssignedReply,false);
  }
  env.VERCEL_ENV='preview';
  try{assert.equal((await run(authorized)).canOpenAssignedReply,false);}finally{env.VERCEL_ENV='production';}
  assert.equal(probes,0);
});
