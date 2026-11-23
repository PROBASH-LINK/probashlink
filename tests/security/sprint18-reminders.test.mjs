import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {PGlite} from '@electric-sql/pglite';
import {seedSprint18,signInWorkflow,setWorkflowGrant,leaderId,firstMemberId,secondMemberId,agencyAdminId,masterId,marketingId,opsId} from '../fixtures/sprint18-workflows.mjs';

const agency='alislah',worker='operations_staff';
const scalar=async(db,sql,args=[] )=>Object.values((await db.query(sql,args)).rows[0])[0];
const read=(db,role,view='reminders',scope=agency,module=null)=>scalar(db,'select public.s18_workflow_read($1,$2,$3,null,$4,0,25,null)',[role,scope,view,module]);
const act=(db,role,action,fields)=>scalar(db,'select public.s18_workflow_action($1,$2,$3)',[role,agency,JSON.stringify({action,confirmed:true,requestId:randomUUID(),...fields})]);
const next=(db,role,action,row,fields={})=>act(db,role,action,{id:row.id,version:row.version,...fields});
const path=(dir,file)=>new URL('../../supabase/'+dir+'/'+file,import.meta.url);
const migration='20261124020200_sprint18_reminders_audit.sql';
async function original(db,file,regex){
 const source=await readFile(path('migrations',file),'utf8');
 const definition=source.match(regex)?.[0];assert.ok(definition,file);await db.exec(definition);
}
async function installConsentFixture(db){
 await db.exec(`reset role;
  alter table lead_routing.conversation add column account text,add column peer_key text;
  update lead_routing.conversation set account='1316430438228100',peer_key='test-peer' where id=1602;
  create table lead_routing.marketplace_inquiry(conversation bigint,channel text);
  create table lead_routing.peer_lane(account text,peer_key text,lane text,recipient text);
  create table lead_routing.marketplace_consent(account text,peer_key text,opted_out boolean,occurred_at timestamptz);
  create table lead_routing.event(conversation bigint,account text,provider_event text);
  create table lead_routing.message(account text,provider_event text,occurred_at timestamptz,content jsonb);
  create table lead_routing.ingress_identity(account text,provider_event text,peer_key text);
  create table lead_routing.official_whatsapp_takeover(conversation bigint,agency text,staff text,subject uuid,owner_version bigint,taken_at timestamptz);
  create table lead_routing.official_wa_template_attempt(conversation bigint,consent_event text);
  create table lead_routing.marketplace_agent_control(singleton boolean,enabled boolean,meta_replies_enabled boolean);
  create table public.ai_settings(key text,value text);
  insert into lead_routing.marketplace_agent_control values(true,true,true);
  insert into lead_routing.marketplace_inquiry values(1602,'whatsapp');
  insert into lead_routing.peer_lane values('1316430438228100','test-peer','central','10000000000');
  insert into lead_routing.event values(1602,'1316430438228100','wamid.synthetic');
  insert into lead_routing.ingress_identity values('1316430438228100','wamid.synthetic','test-peer');`);
 for(const table of ['marketplace_inquiry','peer_lane','marketplace_consent','event','message','ingress_identity','official_whatsapp_takeover','official_wa_template_attempt'])
   await db.exec('alter table lead_routing.'+table+' enable row level security');
 await original(db,'202611180003_lead_delivery.sql',/create function lead_routing\.owner_scope\([\s\S]*?\$\$;/);
 await original(db,'20261120010000_marketplace_communication.sql',/create function public\.app_marketplace_channel_settings\([\s\S]*?\$\$;/);
 await original(db,'20261120023950_official_whatsapp_inquiry_templates.sql',/create function lead_routing\.official_wa_template_consent_text\([\s\S]*?\$f\$;/);
 await db.exec(`insert into lead_routing.message select '1316430438228100','wamid.synthetic',now()-interval '5 minutes',
  jsonb_build_object('type','text','text',lead_routing.official_wa_template_consent_text(1602,'requested_followup','bn',true));`);
}
test('Recipient-bound internal reminder, escalation, consent and retained audit projections',async t=>{
 const db=new PGlite();try{
  await seedSprint18(db);
  await t.test('deadline reminder is stable through accept, reassignment changes recipient, expiry and terminal state hide it',async()=>{
   await signInWorkflow(db,leaderId);
   let row=await act(db,'team_leader','create',{module:'internal',priority:'normal',dueAt:'2024-01-01T00:00:00Z',assigneeId:firstMemberId,assigneeRole:worker});
   await signInWorkflow(db,firstMemberId);
   const before=(await read(db,worker)).items[0];assert.equal(before.kind,'overdue');assert.equal(before.delivery,'internal');
   row=await next(db,worker,'accept',row);
   const after=(await read(db,worker)).items[0];assert.equal(after.id,before.id);assert.notEqual(after.version,before.version);
   await signInWorkflow(db,leaderId);row=await next(db,'team_leader','reassign',row,{assigneeId:secondMemberId,assigneeRole:worker,reason:'coverage'});
   await signInWorkflow(db,firstMemberId);assert.equal((await read(db,worker)).total,0);
   await signInWorkflow(db,secondMemberId);const moved=(await read(db,worker)).items[0];assert.notEqual(moved.id,before.id);
   await signInWorkflow(db,masterId);await setWorkflowGrant(db,secondMemberId,worker,[],'suspended');
   await signInWorkflow(db,secondMemberId);await assert.rejects(()=>read(db,worker),e=>e.code==='42501');
   await signInWorkflow(db,masterId);await setWorkflowGrant(db,secondMemberId,worker,['staff.task.view','staff.task.edit','audit.view']);
   await signInWorkflow(db,secondMemberId);await next(db,worker,'cancel',row,{reason:'withdrawn'});assert.equal((await read(db,worker)).total,0);
  });
  await t.test('only an active independent reviewer receives a current pending-approval reminder; Sprint 17 filters real decisions',async()=>{
   await signInWorkflow(db,agencyAdminId);const role='agency_admin';
   let row=await act(db,role,'create',{module:'internal',priority:'normal',assigneeId:agencyAdminId,assigneeRole:role});
   row=await next(db,role,'start',row);row=await next(db,role,'submit',row);
   assert.equal((await read(db,role)).items.some(v=>v.kind==='approval_pending'),false);
   await signInWorkflow(db,masterId);assert.ok((await read(db,'master_admin')).items.some(v=>v.taskId===row.id&&v.kind==='approval_pending'));
   row=await next(db,'master_admin','approve',row);assert.ok(!(await read(db,'master_admin')).items.some(v=>v.taskId===row.id));
   const audit=await scalar(db,"select public.s17_audit_read('master_admin','alislah',p_module=>'tasks',p_action=>'workflow.approve')");
   const decision=audit.items.find(v=>v.recordId===row.id);
   assert.equal(decision.outcome,'approved');assert.equal(decision.actorId,masterId);assert.equal(decision.source,'workflow_history');
   assert.equal(audit.summary.approvals,1);assert.equal(audit.summary.workflowChanges,1);
   await signInWorkflow(db,firstMemberId);const own=await scalar(db,"select public.s17_audit_read('operations_staff','alislah',p_action=>'workflow.approve')");
   assert.ok(!own.items.some(v=>v.recordId===row.id));
  });
  await t.test('inquiry draft checks actual sender ownership, separate consents, takeover, suppression and one-use consumption',async()=>{
   await installConsentFixture(db);await signInWorkflow(db,marketingId);
   const record=(await read(db,'marketing_staff','sources',agency,'inquiry')).items.find(r=>r.id==='1602');
   const row=await act(db,'marketing_staff','create',{module:'inquiry',recordId:record.id,sourceRevision:record.revision,priority:'normal',
    assigneeId:marketingId,assigneeRole:'marketing_staff',dueAt:'2024-01-01T00:00:00Z'});
   async function blocker(){await signInWorkflow(db,marketingId);
    const item=(await read(db,'marketing_staff')).items.find(i=>i.kind==='overdue'&&i.taskId===row.id);assert.ok(item);
    assert.doesNotMatch(JSON.stringify(item),/test-peer|wamid|10000000000|যাচাই/);
    assert.deepEqual(item.metaDraft,item.metaBlocker==='template_confirmation_required'?{
     state:'draft',purpose:'requested_followup',language:'bn',templateStatus:'provider_confirmation_required'
    }:null);return item.metaBlocker;
   }
   assert.equal(await blocker(),'takeover_required');
   await db.exec('reset role');await db.query("insert into lead_routing.official_whatsapp_takeover values(1602,'alislah','160',$1,1,now()-interval '10 minutes')",[marketingId]);
   assert.equal(await blocker(),'template_confirmation_required');
   await db.exec("reset role;insert into lead_routing.marketplace_consent values('1316430438228100','test-peer',true,now())");
   assert.equal(await blocker(),'opted_out');
   await db.exec("reset role;update lead_routing.marketplace_consent set opted_out=false");assert.equal(await blocker(),'consent_unavailable');
   await db.exec("reset role;delete from lead_routing.marketplace_consent;insert into lead_routing.official_wa_template_attempt values(1602,'wamid.synthetic')");
   assert.equal(await blocker(),'consent_unavailable');
   await db.exec("reset role;delete from lead_routing.official_wa_template_attempt;update lead_routing.ingress_identity set peer_key='wrong-peer'");
   assert.equal(await blocker(),'consent_unavailable');
   await db.exec("reset role;update lead_routing.ingress_identity set peer_key='test-peer';update lead_routing.marketplace_agent_control set meta_replies_enabled=false");
   assert.equal(await blocker(),'sender_unavailable');
   await db.exec('reset role');assert.equal(await scalar(db,'select count(*)::int from lead_routing.official_wa_template_attempt'),0);
  });
  await t.test('only two distinct recent owned failures qualify, unrelated receipts and repeated webhooks do not',async()=>{
   const failures=async()=>{await signInWorkflow(db,marketingId);return (await read(db,'marketing_staff')).items.filter(x=>x.kind==='repeated_provider_failure');};
   assert.deepEqual(await failures(),[]);
   await db.exec("reset role;delete from lead_routing.official_meta_event where id=16210");
   const receipt=(id,provider,status,thread)=>db.query(`insert into lead_routing.official_meta_event
    (id,thread,kind,payload,channel,account,peer,received_at) values ($1,$4,'receipt',jsonb_build_object('id',$2::text,'status',$3::text),'whatsapp','1495328603655136','5550001',now())`,[id,provider,status,thread]);
   await receipt(18001,'synthetic-private-id','failed',null);await receipt(18002,'synthetic-private-id','failed',null);assert.deepEqual(await failures(),[]);
   await db.exec('reset role');await db.query(`insert into lead_routing.official_meta_reply(request_id,thread,subject,ownership_version,body,kind,created_at,status,provider_id,accepted_at)
    select $1,thread,subject,ownership_version,'synthetic','text',now(),'accepted','synthetic-second',now() from lead_routing.official_meta_reply where provider_id='synthetic-private-id'`,[randomUUID()]);
   await receipt(18003,'synthetic-second','failed','46000000-0000-4000-8000-000000000104');assert.deepEqual(await failures(),[]);
   await db.exec('reset role');await receipt(18004,'synthetic-second','failed',null);assert.equal((await failures()).length,1);
   await db.exec('reset role');await receipt(18005,'synthetic-second','delivered',null);assert.deepEqual(await failures(),[]);
  });
  await t.test('Dhaka due window, missing document, native dependency change and actual manager escalation remain independently scoped',async()=>{
   await db.exec("reset role; update public.passport_list set passport_scan=null where id=1501");
   await signInWorkflow(db,opsId);const doc=(await read(db,worker,'sources',agency,'document')).items[0];
   const upcoming=await scalar(db,"select to_char((statement_timestamp() at time zone 'Asia/Dhaka')::date+1,'YYYY-MM-DD')||'T21:00:00+06:00'");
   await act(db,worker,'create',{module:'document',recordId:doc.id,sourceRevision:doc.revision,priority:'normal',dueAt:upcoming,assigneeId:opsId,assigneeRole:worker});
   await signInWorkflow(db,masterId);const m=(await read(db,'master_admin','sources',agency,'medical')).items.find(x=>x.id==='1501');
   const medical=await act(db,'master_admin','create',{module:'medical',recordId:m.id,sourceRevision:m.revision,priority:'normal',
    dueAt:'2024-01-01T00:00:00Z',assigneeId:opsId,assigneeRole:worker});
   assert.ok((await read(db,'master_admin')).items.some(x=>x.kind==='processing_delayed'&&x.scope==='escalation'&&x.taskId===medical.id));
   await signInWorkflow(db,opsId);const personal=(await read(db,worker)).items;
   assert.deepEqual(personal.filter(x=>x.module==='document').map(x=>x.kind).sort(),['document_missing','due_soon']);
   assert.ok(!personal.some(x=>x.kind==='processing_delayed'));
   await db.exec("reset role;update public.passport_list set medical_status='Pending' where id=1501");
   await signInWorkflow(db,opsId);assert.ok((await read(db,worker)).items.some(x=>x.kind==='dependency_blocked'&&x.taskId===medical.id));
   await signInWorkflow(db,firstMemberId);assert.ok(!(await read(db,worker)).items.some(x=>x.taskId===medical.id));
  });
  await t.test('downgrade preserves source tasks and original Sprint 17 reader, reapply restores the signed audit projection',async()=>{
   await db.exec('reset role');const count=await scalar(db,'select count(*) from app_private.s18_history');assert.ok(+count>0);
   await db.exec(await readFile(path('rollbacks',migration),'utf8'));await signInWorkflow(db,masterId);
   const prior=await scalar(db,"select public.s17_audit_read('master_admin','alislah',p_module=>'tasks',p_action=>'workflow.create')");
   assert.deepEqual(prior.items,[]);
   await db.exec('reset role');assert.equal(await scalar(db,'select count(*) from app_private.s18_history'),count);
   await db.exec(await readFile(path('migrations',migration),'utf8'));await signInWorkflow(db,masterId);
   assert.ok((await scalar(db,"select public.s17_audit_read('master_admin','alislah',p_action=>'workflow.create')")).items.length);
  });
 }finally{await db.close();}
});
