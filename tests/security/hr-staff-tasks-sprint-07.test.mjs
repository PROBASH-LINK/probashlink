import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import {createJiti} from 'jiti';

const jiti=createJiti(import.meta.url,{alias:{'@':path.resolve('src')}});
const {dhakaTaskDay,eligibleReassignment,leadTaskState,taskDay,taskPriority,taskReminderDraft,workflowTasks}=
  await jiti.import('../../src/lib/staff-work/tasks.ts');
const {parseStaffWorkflowPage}=await jiti.import('../../src/lib/staff-work/workflow-source.ts');
const today='2026-11-23';
const row={id:42,staff:'fixture-staff',country:'Saudi Arabia',status:'Active'};

test('staff task deadlines respect the Dhaka day and reject nonexistent dates',()=>{
  assert.equal(dhakaTaskDay(new Date('2026-11-22T18:00:00Z')),today);
  assert.equal(taskDay('2026-02-30'),null);
  assert.equal(taskDay('2028-02-29'),'2028-02-29');
  assert.equal(leadTaskState('New','2026-11-22',today),'overdue');
  assert.equal(leadTaskState('New',today,today),'pending');
  assert.equal(taskPriority('overdue','2026-11-22',today),'urgent');
  assert.equal(taskPriority('pending',today,today),'high');
  assert.equal(taskPriority('in-progress',null,today),'normal');
});

test('lead task state preserves terminal and unverified source values',()=>{
  assert.equal(leadTaskState('Interested',null,today),'in-progress');
  assert.equal(leadTaskState('Verified','2026-11-21',today),'completed');
  assert.equal(leadTaskState('Recycled','2026-11-01',today),'closed');
  assert.equal(leadTaskState('Novel status','2026-11-01',today),'unavailable');
  assert.equal(taskPriority('completed',today,today),'normal');
});

test('workflow tasks only claim status from source evidence',()=>{
  const source={...row,visa_status:'DONE',visa_issued_date:'2026-11-21',medical_status:'UNFIT',medical_date:'2026-11-20',
    flight_date:'2026-11-22',iqama_no:'fixture-iqama'};
  const tasks=workflowTasks('alislah',[source],today);
  const byStage=Object.fromEntries(tasks.map(item=>[item.stage,item]));
  assert.equal(byStage.passport.state,'in-progress');
  assert.equal(byStage.visa.state,'completed');
  assert.equal(byStage.visa.milestoneAt,'2026-11-21');
  assert.equal(byStage.medical.state,'pending');
  assert.equal(byStage.flight.state,'overdue');
  assert.equal(byStage.flight.milestoneAt,null);
  assert.equal(byStage.iqama.state,'completed');
  assert.equal(byStage.iqama.milestoneAt,null);
  assert.ok(!JSON.stringify(tasks).includes('fixture-iqama'));
  assert.deepEqual(workflowTasks('alislah',[{...row,status:'unknown'}],today),[]);
  assert.deepEqual(workflowTasks('alislah',[{...row,staff:''}],today),[]);
});

test('workflow projections deduplicate by agency, record and stage',()=>{
  const source={...row,medical_status:'FIT'};
  const visible=workflowTasks('thawabet',[source,source],today);
  assert.equal(visible.length,2);
  assert.equal(visible.find(v=>v.stage==='medical').state,'completed');
  const other=workflowTasks('srp',[source],today);
  assert.ok(visible.every(item=>!other.some(task=>task.id===item.id)));
});

test('workflow page rejects wrong agency, assignment, pagination and repeated records',()=>{
  const value={company:'mahmuda',page:0,total:1,rows:[row]};
  assert.deepEqual(parseStaffWorkflowPage(value,'mahmuda',0,['fixture-staff']),{rows:[row],total:1});
  for(const change of [{company:'ayman'},{page:1},{total:0},{rows:[{...row,staff:'other'}]},
    {rows:[row,row],total:2},{rows:[]}]){
    assert.throws(()=>parseStaffWorkflowPage({...value,...change},'mahmuda',0,['fixture-staff']),/SCOPE_UNVERIFIED/);
  }
  assert.throws(()=>parseStaffWorkflowPage(value,'mahmuda',0,[]),/SCOPE_UNVERIFIED/);
});

test('only eligible staff can be selected and a linked lead retains its current owner',()=>{
  const chat={id:'fixture-conversation',assigned_staff:'alice',lead_id:null},eligible=[{username:'alice'},{username:'bob'}];
  assert.deepEqual(eligibleReassignment(chat,'bob',eligible),{id:chat.id,previous:'alice',username:'bob'});
  assert.equal(eligibleReassignment(chat,'alice',eligible),null);
  assert.equal(eligibleReassignment(chat,'other-agency',eligible),null);
  assert.equal(eligibleReassignment({...chat,lead_id:123},'bob',eligible),null);
  assert.equal(eligibleReassignment({...chat,id:null},'bob',eligible),null);
});

test('reminder and escalation preparation uses an internal reference and open status',()=>{
  assert.match(taskReminderDraft('LEAD-42','Review the follow-up.','pending',today,'en'),/^Reminder draft · LEAD-42/);
  assert.match(taskReminderDraft('#42','Review the workflow.','overdue',today,'en'),/^Escalation draft · #42/);
  assert.equal(taskReminderDraft('#42','Review the workflow.','completed',today,'en'),null);
  assert.equal(taskReminderDraft('Fixture customer','Review the workflow.','pending',today,'en'),null);
});
