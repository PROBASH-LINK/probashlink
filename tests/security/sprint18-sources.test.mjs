import assert from 'node:assert/strict';
import test from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { seedSprint18, signInWorkflow, opsId, financeId, masterId, marketingId } from '../fixtures/sprint18-workflows.mjs';

async function options(db, role, module, agency='alislah') {
  const result=await db.query('select public.s18_workflow_read($1,$2,\'sources\',null,$3,0,100,null) response',[role,agency,module]);
  return result.rows[0].response;
}

test('Native workflow source choices and transaction proofs use current record ownership', async t=>{
  const db=new PGlite();
  try {
    await seedSprint18(db);
    await t.test('six processing kinds provide the same owned applicant and disclose only safe metadata',async()=>{
      await signInWorkflow(db,opsId);
      for(const kind of ['passport','medical','visa','bmet','flight','iqama','document']){
        const page=await options(db,'operations_staff',kind);
        assert.deepEqual(page.items.map(r=>r.id),['1501'],kind);
        assert.deepEqual(Object.keys(page.items[0]).sort(),['id','label','module','revision','state']);
        assert.match(page.items[0].revision,/^[0-9a-f]{64}$/);
        assert.doesNotMatch(JSON.stringify(page),/PRIVATE|\.pdf|\/storage\/|signedURL/);
      }
      assert.equal((await options(db,'operations_staff','document')).items[0].state,'access_authorized');
      await db.exec("reset role; create schema storage; create table storage.objects(id uuid primary key,bucket_id text,name text,unique(bucket_id,name));alter table storage.objects enable row level security");
      await signInWorkflow(db,opsId);assert.equal((await options(db,'operations_staff','document')).items[0].state,'missing');
      await db.exec("reset role;insert into storage.objects values(gen_random_uuid(),'tickets','s15-ops-scan.pdf')");
      await signInWorkflow(db,opsId);assert.equal((await options(db,'operations_staff','document')).items[0].state,'available');
      await assert.rejects(()=>options(db,'operations_staff','finance'),e=>e.code==='42501');
      await assert.rejects(()=>options(db,'operations_staff','passport','other-agency'),e=>e.code==='42501');
      await assert.rejects(()=>db.query("select app_private.s18_source('master_admin','alislah','medical','1501',$1,false)",[masterId]),e=>e.code==='42501');
    });
    await t.test('CRM and inquiry identity, selected agency, and source revisions survive independent checks',async()=>{
      await signInWorkflow(db,marketingId);
      const lead=(await options(db,'marketing_staff','lead')).items[0];
      const inquiry=(await options(db,'marketing_staff','inquiry')).items.find(r=>r.id==='1602');
      assert.deepEqual([lead.id,inquiry.state],['1601','new']);
      await signInWorkflow(db,masterId);
      const adminInquiry=(await options(db,'master_admin','inquiry')).items.find(r=>r.id===inquiry.id);
      assert.equal(adminInquiry.revision,inquiry.revision);
      const absent=await options(db,'master_admin','finance','test-100');
      assert.equal(absent.state,'unavailable');assert.equal(absent.total,null);
      await db.exec("reset role; update public.leads set next_followup_date=current_date+1 where id=1601");
      await signInWorkflow(db,marketingId);
      const updated=(await options(db,'marketing_staff','lead')).items[0];
      assert.notEqual(updated.revision,lead.revision);
      await db.exec("reset role;update public.app_record_ownership set verified_at=null where table_name='leads' and record_id='1601'");
      await signInWorkflow(db,marketingId);
      assert.equal((await options(db,'marketing_staff','lead')).total,0);
    });
    await t.test('payment preparation and posted receipt are separate bindings; absent interview date stays unavailable',async()=>{
      await signInWorkflow(db,financeId);
      const prep=await options(db,'finance_staff','finance');
      assert.deepEqual(prep.items.map(x=>[x.id,x.state]),[['1502','payment_due']]);
      assert.deepEqual((await options(db,'finance_staff','receipt')).items.map(x=>x.id),['1512','1511']);
      await db.exec("reset role;update public.passport_list set paid=100000 where id=1502");
      await signInWorkflow(db,financeId);assert.equal((await options(db,'finance_staff','finance')).total,0);
      await signInWorkflow(db,masterId);assert.equal((await options(db,'master_admin','interview')).state,'unavailable');
      await db.exec("reset role; alter table public.interview_list add column appointment_date text;update public.interview_list set appointment_date='2026-11-26',result='selected' where id=1505");
      await signInWorkflow(db,masterId);assert.deepEqual((await options(db,'master_admin','interview')).items.map(x=>[x.id,x.state]),[['1505','selected']]);
    });
    await t.test('removing the receipt parent binding or ambiguous document source fails closed',async()=>{
      await db.exec("reset role;update public.app_record_ownership set verified_at=null where table_name='passport_list' and record_id='1502'");
      await signInWorkflow(db,financeId);assert.equal((await options(db,'finance_staff','receipt')).total,0);
      await db.exec("reset role;update public.passport_list set passport_scan='https://example.invalid/secret.pdf' where id=1501");
      await signInWorkflow(db,opsId);assert.equal((await options(db,'operations_staff','document')).total,0);
      await db.exec("reset role;update public.passport_list set passport_scan=null where id=1501");
      await signInWorkflow(db,opsId);assert.equal((await options(db,'operations_staff','document')).items[0].state,'missing');
    });
  } finally {await db.close();}
});

test('original AL ledger revalidates an independent Finance Staff verifier and preserves history across the one-cent balance boundary',
 {skip:process.env.SPRINT15_RECEIPT_SOURCE?false:'Provide the reviewed native receipt migration directory'},async()=>{
 const {randomUUID}=await import('node:crypto');
 const {cashAccount,installReceiptWriter}=await import('../fixtures/sprint15-receipt-writer.mjs');
 const {setWorkflowGrant}=await import('../fixtures/sprint18-workflows.mjs');
 const db=new PGlite();const kind='finance_staff',agency='alislah';
 const scalar=async(sql,args=[])=>Object.values((await db.query(sql,args)).rows[0])[0];
 const sign=id=>signInWorkflow(db,id);
 const act=(role,action,data)=>scalar('select public.s18_workflow_action($1,$2,$3)',[role,agency,{action,confirmed:true,requestId:randomUUID(),...data}]);
 try{
  await seedSprint18(db);await installReceiptWriter(db,process.env.SPRINT15_RECEIPT_SOURCE,financeId);
  await db.exec("update public.staff_list set role='HR' where id=160");
  await sign(masterId);await setWorkflowGrant(db,marketingId,kind,['staff.task.view','workflow.approve','finance.payment.verify']);
  await sign(financeId);
  const native=(await scalar("select public.s15_staff_receipt_options('finance_staff','alislah','1502',0,1)")).passports[0];
  let row=await act(kind,'create',{module:'finance',recordId:native.id,sourceRevision:(await options(db,kind,'finance')).items[0].revision,
   priority:'normal',assigneeId:financeId,assigneeRole:kind,receipt:{accountId:cashAccount,amount:'999.99',revision:native.revision}});
  const move=async(role,action)=>{row=await act(role,action,{id:row.id,version:row.version});};
  await move(kind,'start');await move(kind,'submit');
  await sign(marketingId);await move(kind,'verify');
  await sign(masterId);await move('master_admin','approve');
  await db.exec("reset role;update public.staff_list set role='Staff' where id=160");
  await sign(financeId);await assert.rejects(()=>move(kind,'execute'),e=>e.code==='42501');
  await db.exec("reset role;update public.staff_list set role='HR' where id=160");
  await sign(financeId);const post={id:row.id,version:row.version,requestId:randomUUID()};
  row=await act(kind,'execute',post);assert.equal(row.status,'completed');
  assert.equal((await act(kind,'execute',post)).replayed,true);
  assert.equal((await options(db,kind,'finance')).total,0);
  await db.exec('reset role');assert.equal(Number(await scalar("select due from public.passport_list where id=1502")),.01);
  assert.equal(await scalar("select count(*)::int from receipt_accounts_private.receipt_posts where request_id=(select posting_request from app_private.s18_receipt_terms where task_id=$1)",[row.id]),1);
  await db.exec('update public.passport_list set paid=amount,due=0 where id=1502');
  await sign(financeId);
  assert.equal((await options(db,kind,'finance')).total,0);
  assert.ok((await scalar("select public.s18_workflow_read('finance_staff','alislah','history')")).items.some(x=>x.taskId===row.id&&x.action==='execute'));
  await db.exec("reset role; update public.passport_list set amount=paid+5,due=5 where id=1502");
  await sign(financeId);
  const fresh=(await scalar("select public.s15_staff_receipt_options('finance_staff','alislah','1502',0,1)")).passports[0];
  const other=await act(kind,'create',{module:'finance',recordId:fresh.id,sourceRevision:(await options(db,kind,'finance')).items[0].revision,
   priority:'normal',assigneeId:financeId,assigneeRole:kind,receipt:{accountId:cashAccount,amount:'1.00',revision:fresh.revision}});
  await sign(marketingId);const visible=await scalar("select public.s18_workflow_read('finance_staff','alislah','tasks')");
  assert.ok(visible.items.some(x=>x.id===row.id));assert.ok(!visible.items.some(x=>x.id===other.id));
 }finally{await db.close();}
});
