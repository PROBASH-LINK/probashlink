import test from 'node:test';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {seedSprint15,opsId,opsKeys,masterId,signInStaff} from '../fixtures/sprint15-staff.mjs';
import {installOperationsWriter,applyOperations,rollbackOperations} from '../fixtures/sprint15-operations-writer.mjs';
const scope=['operations_staff','alislah'];
const rpc=async(db,name,...args)=>(await db.query('select public.'+name+'('+args.map((_,i)=>'$'+(i+1)).join(',')+') x',args)).rows[0].x;
const opts=(db,section='medical',id=1501)=>rpc(db,'s15_staff_workflow_options',...scope,section,id);
const edit=(db,s,v,proof,confirm=true)=>rpc(db,'s15_staff_workflow_update',...scope,s,1501,v,proof,confirm);
const source=process.env.SPRINT15_OPERATIONS_SOURCE;
test('Operations migration installs without native writer, denies missing scope, rolls back without changing source',async()=>{
  const db=new PGlite();
  try{
    await seedSprint15(db);await applyOperations(db);await signInStaff(db,opsId);
    await assert.rejects(opts(db),e=>e.code==='42501');
    await signInStaff(db,masterId);
    await rpc(db,'s11_set_agency_grant',opsId,scope[0],scope[1],'active',[...opsKeys,'medical.edit'],null,true);
    await signInStaff(db,opsId);assert.equal((await opts(db)).available,false);
    await db.exec('reset role');await rollbackOperations(db);
    assert.equal((await db.query("select to_regprocedure('public.s15_staff_workflow_options(text,text,text,bigint)') x")).rows[0].x,null);
  }finally{await db.close();}
});
test('pinned native Operations writer preserves central guards and writes only assigned nonterminal transitions with audit', {skip:!source},async()=>{
  const db=new PGlite();
  try{
    await seedSprint15(db);await installOperationsWriter(db,source);await signInStaff(db,opsId);
    const start=await opts(db);
    assert.equal(start.available,true);assert.deepEqual(start.options,['IN-PROGRESS','UNDER REVIEW']);assert.equal(start.current,'PENDING');
    await assert.rejects(opts(db,'medical',1503),e=>e.code==='42501');
    await assert.rejects(edit(db,'medical','FIT',start.revision),e=>e.code==='22023');
    await assert.rejects(edit(db,'medical','IN-PROGRESS',start.revision,false),e=>e.code==='22023');
    assert.equal((await edit(db,'medical','IN-PROGRESS',start.revision)).value,'IN-PROGRESS');
    await assert.rejects(edit(db,'medical','UNDER REVIEW',start.revision),e=>e.code==='40001');
    await db.exec("reset role;update public.passport_list set status='Flight Confirmed' where id=1501");await signInStaff(db,opsId);
    assert.equal((await opts(db,'flight')).available,false);
    await db.exec("reset role;update public.passport_list set status='Active' where id=1501");await signInStaff(db,opsId);
    const refreshed=await opts(db);assert.deepEqual(refreshed.options,['UNDER REVIEW']);
    assert.equal((await edit(db,'flight','BOOKING',(await opts(db,'flight')).revision)).value,'BOOKING');
    assert.equal((await opts(db,'flight')).available,false);
    await db.exec('reset role');
    const events=(await db.query('select actor_id,passport_id,field,previous_value,new_value from app_private.operations_work_audit order by id')).rows;
    assert.deepEqual(events.map(e=>[e.actor_id,Number(e.passport_id),e.field,e.previous_value,e.new_value]),[[opsId,1501,'medical_status','PENDING','IN-PROGRESS'],[opsId,1501,'ticket_status','PENDING','BOOKING']]);
    await db.exec("update central_services_private.company_config set enforcement_enabled=true where company='alislah'");
    await signInStaff(db,opsId);
    assert.equal((await opts(db)).available,false);
    await assert.rejects(edit(db,'medical','UNDER REVIEW',refreshed.revision),e=>e.code==='55000');
    await db.exec("reset role;update central_services_private.company_config set enforcement_enabled=false;alter table public.passport_list disable trigger fresh_workflow_medical_sync");
    await signInStaff(db,opsId);assert.equal((await opts(db)).available,false);
    await db.exec("reset role;alter table public.passport_list enable trigger fresh_workflow_medical_sync;alter table public.passport_list rename is_medical_done to unrelated_flag");
    await signInStaff(db,opsId);assert.equal((await opts(db)).available,false);
  }finally{await db.close();}
});
