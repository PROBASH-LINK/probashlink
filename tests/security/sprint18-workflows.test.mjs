import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import test from 'node:test';
import {PGlite} from '@electric-sql/pglite';
import {seedSprint18,signInWorkflow,setWorkflowGrant,firstMemberId,secondMemberId,otherMemberId,masterId,auditCentralId,leaderId,
 agencyAdminId,financeId,marketingId,opsId} from '../fixtures/sprint18-workflows.mjs';

const agency='alislah',worker='operations_staff',leader='team_leader',admin='agency_admin';
const input=(action,rest={})=>({action,requestId:randomUUID(),confirmed:true,...rest});
const make=(id=firstMemberId,rest={})=>input('create',{module:'internal',priority:'normal',assigneeId:id,assigneeRole:worker,...rest});
const act=async(db,r,command,a=agency)=>(await db.query('select public.s18_workflow_action($1,$2,$3) value',[r,a,JSON.stringify(command)])).rows[0].value;
const read=async(db,r,view='tasks',a=agency,extra={})=>(await db.query('select public.s18_workflow_read($1,$2,$3,$4,$5,$6,$7,$8) value',
 [r,a,view,extra.status??null,extra.module??null,extra.offset??0,extra.limit??25,extra.assignee??null])).rows[0].value;
async function err(db,call,code='42501') {
 await db.exec('savepoint expected_refusal');
 try{await assert.rejects(call,e=>e.code===code);}finally{await db.exec('rollback to expected_refusal;release expected_refusal');}
}
const taskCmd=(action,t,more={})=>input(action,{id:t.id,version:t.version,...more});
async function clean(db,fn){await db.exec('reset role;begin');try{await fn();}finally{await db.exec('rollback;reset role');}}

test('Sprint 18 workflow controls on the seven verified roles and private task and history stores',async t=>{
 const db=new PGlite();try{
  await seedSprint18(db);
  await t.test('all seven roles, active grants, foreign agencies, empty queues and bounded paging',()=>clean(db,async()=>{
   for(const [id,role] of [[masterId,'master_admin'],[auditCentralId,'central_admin'],[agencyAdminId,admin],[financeId,'finance_staff'],
    [opsId,worker],[leaderId,leader],[marketingId,'marketing_staff']]){
     await signInWorkflow(db,id);
     const page=await read(db,role);assert.equal(page.role,role);assert.equal(page.userId,id);assert.equal(page.state,'empty');
     if(role!=='master_admin'){await err(db,()=>read(db,role,'tasks','test-101'));await err(db,()=>read(db,role,'tasks',null));}
   }
   await signInWorkflow(db,masterId);assert.equal((await read(db,'master_admin','tasks',null)).state,'empty');
   await err(db,()=>read(db,'master_admin','tasks',null,{limit:101}),'22023');
   await err(db,()=>db.query('select * from app_private.s18_history'));await err(db,()=>db.query('select * from app_private.s18_tasks'));
   await err(db,()=>db.query("select app_private.s18_effective('master_admin',null,$1)",[masterId]));
   await signInWorkflow(db,auditCentralId);await err(db,()=>act(db,'central_admin',make(auditCentralId,{assigneeRole:'central_admin'})));
   await signInWorkflow(db,masterId);
   for(const a of ['mahmuda','test-100'])await setWorkflowGrant(db,auditCentralId,'central_admin',['staff.task.view'],'active',a);
   await assert.rejects(setWorkflowGrant(db,auditCentralId,'central_admin',['staff.task.view'],'active','test-101'),/AGENCY_LIMIT/);
   await signInWorkflow(db,auditCentralId);
   for(const a of [agency,'mahmuda','test-100'])assert.equal((await read(db,'central_admin','tasks',a)).state,'empty');
   await err(db,()=>read(db,'central_admin','tasks','test-101'));
   await signInWorkflow(db,financeId);
   await err(db,()=>act(db,'finance_staff',make(financeId,{module:'finance',recordId:'1502',sourceRevision:'0'.repeat(64),assigneeRole:'finance_staff',
    receipt:{accountId:randomUUID(),amount:'1.00',revision:'0'.repeat(64),actor:masterId}})),'22023');
  }));
  await t.test('team roster assignment, stable replay, reassignment, prior access loss and original history',()=>clean(db,async()=>{
   await signInWorkflow(db,leaderId);
   const roster=await read(db,leader,'recipients');assert.ok(roster.items.some(v=>v.id===firstMemberId));assert.ok(roster.items.some(v=>v.id===secondMemberId));
   assert.ok(!roster.items.some(v=>v.id===otherMemberId));
   await err(db,()=>act(db,leader,make(otherMemberId)));const request=make(firstMemberId,{priority:'urgent',taskCode:'review',dueAt:'2024-01-01T12:00:00+06:00'});
   const created=await act(db,leader,request),again=await act(db,leader,request);assert.equal(again.id,created.id);assert.ok(again.replayed);
   await err(db,()=>act(db,leader,{...request,priority:'low'}),'40001');
   assert.equal((await read(db,leader,'overdue')).total,1);
   const team=await read(db,leader,'team');assert.equal(team.items[0].taskCode,'review');assert.ok(team.items[0].actions.includes('reassign'));
   assert.equal((await read(db,leader,'recipients')).items.find(v=>v.id===firstMemberId).workload.overdue,1);
   const moved=await act(db,leader,taskCmd('reassign',created,{assigneeId:secondMemberId,assigneeRole:worker,reason:'workload'}));
   assert.equal(moved.version,2);await err(db,()=>act(db,leader,taskCmd('reassign',created,{assigneeId:firstMemberId,assigneeRole:worker,reason:'coverage'})),'40001');
   await signInWorkflow(db,firstMemberId);assert.equal((await read(db,worker)).total,0);await err(db,()=>act(db,worker,taskCmd('accept',moved)));
   await signInWorkflow(db,secondMemberId);assert.equal((await read(db,worker,'mine')).total,1);
   const reassignment=(await read(db,worker,'history')).items[0];assert.equal(reassignment.action,'reassign');assert.equal(reassignment.priorAssigneeId,null);
   await signInWorkflow(db,leaderId);assert.equal((await read(db,leader,'history')).total,2);
   const split=await read(db,leader,'team',agency,{assignee:firstMemberId});assert.equal(split.total,0);
   await db.exec('reset role');await err(db,()=>db.exec('delete from app_private.s18_history'));
   await db.query("update public.app_memberships set active=false where user_id=$1",[leaderId]);
   await signInWorkflow(db,leaderId);const noTeam=await read(db,leader,'team');
   assert.equal(noTeam.state,'unavailable');assert.equal(noTeam.total,null);assert.equal(noTeam.summary.total,null);
   assert.equal((await read(db,leader,'recipients')).state,'partial');
  }));
  await t.test('maker-checker approval, correction reasons, expiry, withdrawal, escalation and active checker authority',()=>clean(db,async()=>{
   await signInWorkflow(db,agencyAdminId);
   let task=await act(db,admin,make(agencyAdminId,{assigneeRole:admin}));task=await act(db,admin,taskCmd('start',task));
   task=await act(db,admin,taskCmd('submit',task));await err(db,()=>act(db,admin,taskCmd('approve',task)));
   await signInWorkflow(db,masterId);await err(db,()=>act(db,'master_admin',taskCmd('reject',task,{reason:'PRIVATE free form'})),'22023');
   task=await act(db,'master_admin',taskCmd('correct',task,{reason:'incomplete'}));assert.equal(task.status,'needs_correction');
   await signInWorkflow(db,agencyAdminId);task=await act(db,admin,taskCmd('start',task));task=await act(db,admin,taskCmd('submit',task));
   await db.exec('reset role');await db.query("update app_private.s18_tasks set expires_at=now()-interval '1 second' where id=$1",[task.id]);
   await signInWorkflow(db,masterId);await err(db,()=>act(db,'master_admin',taskCmd('approve',task)));
   await signInWorkflow(db,agencyAdminId);task=await act(db,admin,taskCmd('withdraw',task,{reason:'withdrawn'}));task=await act(db,admin,taskCmd('submit',task));
   task=await act(db,admin,taskCmd('escalate',task,{reason:'coverage'}));await err(db,()=>act(db,admin,taskCmd('escalate',task,{reason:'coverage'})));
   await signInWorkflow(db,auditCentralId);task=await act(db,'central_admin',taskCmd('approve',task));assert.equal(task.status,'approved');
   await signInWorkflow(db,masterId);await setWorkflowGrant(db,auditCentralId,'central_admin',[],'revoked');
   await signInWorkflow(db,agencyAdminId);assert.ok(!(await read(db,admin,'mine')).items[0].actions.includes('complete'));
   await err(db,()=>act(db,admin,taskCmd('complete',task)));
   await signInWorkflow(db,masterId);await setWorkflowGrant(db,auditCentralId,'central_admin',['staff.task.view','workflow.approve']);
   await signInWorkflow(db,agencyAdminId);task=await act(db,admin,taskCmd('complete',task));assert.equal(task.status,'completed');
   await err(db,()=>act(db,admin,taskCmd('submit',task)));await err(db,()=>act(db,admin,taskCmd('complete',task)));
  }));
  await t.test('current native record permission, binding revision and real completion evidence',()=>clean(db,async()=>{
   await signInWorkflow(db,opsId);
   const choices=await read(db,worker,'sources',agency,{module:'medical'});const record=choices.items.find(v=>v.id==='1501');assert.ok(record);
   const base={module:'medical',recordId:record.id,sourceRevision:record.revision,priority:'normal',assigneeId:opsId,assigneeRole:worker};
   await err(db,()=>act(db,worker,input('create',{...base,sourceRevision:'0'.repeat(64)})),'40001');
   await err(db,()=>act(db,worker,input('create',{...base,recordId:'1502'})));
   const created=await act(db,worker,input('create',base));await err(db,()=>act(db,worker,input('create',base)),'40001');
   let task=await act(db,worker,taskCmd('start',created));task=await act(db,worker,taskCmd('submit',task));
   await db.exec('reset role');await db.exec("update public.passport_list set medical_status='UNDER REVIEW' where id=1501");
   await signInWorkflow(db,masterId);await err(db,()=>act(db,'master_admin',taskCmd('approve',task)),'40001');
   await signInWorkflow(db,opsId);task=await act(db,worker,taskCmd('withdraw',task,{reason:'correction'}));task=await act(db,worker,taskCmd('submit',task));
   await signInWorkflow(db,masterId);task=await act(db,'master_admin',taskCmd('approve',task));
   await signInWorkflow(db,opsId);await err(db,()=>act(db,worker,taskCmd('complete',task)),'55000');
   const staleNav=await read(db,worker);assert.ok(!staleNav.items[0].actions.includes('complete'));
   task=await act(db,worker,taskCmd('withdraw',task,{reason:'correction'}));task=await act(db,worker,taskCmd('submit',task));
   await signInWorkflow(db,masterId);task=await act(db,'master_admin',taskCmd('correct',task,{reason:'incomplete'}));
   await db.exec('reset role');await db.exec("update public.passport_list set medical_status='IN-PROGRESS' where id=1501");
   await signInWorkflow(db,opsId);assert.ok((await read(db,worker)).items[0].actions.includes('submit'));
   assert.equal((await act(db,worker,taskCmd('submit',task))).status,'awaiting_approval');
  }));
  await t.test('master lists 101 populated synthetic agencies with distinct totals and disjoint pages',()=>clean(db,async()=>{
   await db.query(`insert into app_private.s18_tasks(agency,module,task_code,creator,creator_role,assignee,assignee_role,priority,status,version)
      select 'test-'||n,'internal','review',$1,'master_admin',$1,'operations_staff','normal','assigned',1
       from generate_series(1,101)n cross join generate_series(1,5)`,[masterId]);
   await signInWorkflow(db,masterId);
   const p1=await read(db,'master_admin','tasks',null,{limit:100}),p2=await read(db,'master_admin','tasks',null,{offset:100,limit:100});
   assert.equal(p1.total,505);assert.equal(p2.total,505);assert.equal(new Set([...p1.items,...p2.items].map(t=>t.id)).size,200);
   assert.equal((await read(db,'master_admin','tasks','test-101')).total,5);
   await signInWorkflow(db,agencyAdminId);assert.equal((await read(db,admin)).total,0);
  }));
 }finally{await db.close();}
});
