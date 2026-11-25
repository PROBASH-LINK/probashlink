import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {withMedicalPostgres,medicalPostgresConfigured} from './medical-postgres-fixture.mjs';

const file = name => readFile(new URL('../../'+name,import.meta.url),'utf8');
test('Gate B native Medical receipt, canonical order and independent Central journal', {
  skip: !medicalPostgresConfigured && 'Requires local PostgreSQL binaries and pg client',
}, async () => withMedicalPostgres(9, async ([db,customer,maker,checker,poster,worker,otherWorker,manager,reviewer]) => {
  for (const f of ['tests/fixtures/medical-gate-b-authority.sql','tests/fixtures/medical-gate-b-finance.sql',
    'tests/fixtures/medical-gate-b-legacy-receipt-readers.sql','docs/medical/gate-b-authority.sql',
    'docs/medical/document-revision-proposal.sql','docs/medical/gate-b-storage.sql','docs/medical/gate-b-finance-source.sql',
    'docs/medical/payment-settlement-proposal.sql','docs/medical/gate-b-finance-writer.sql']) await db.query(await file(f));
  const value=async (c,q,p=[])=>Object.values((await c.query(q,p)).rows[0])[0];
  const org=randomUUID(),account=randomUUID(),order=randomUUID(),rate=randomUUID(),display='MED-'+order;
  const customerId=randomUUID(),system=randomUUID(),makerId=randomUUID(),checkerId=randomUUID(),posterId=randomUUID();
  const grant=async (c,id,kind) => {
    const session=randomUUID();
    await db.query('INSERT INTO auth.users VALUES($1,now(),null,false,null)',[id]);
    await db.query('INSERT INTO auth.sessions VALUES($1,$2,null)',[session,id]);
    if(kind){
      const base=['manager','reviewer'].includes(kind)?'operations_staff':'finance_staff';
      await db.query('INSERT INTO app_private.fixture_staff VALUES($1,false)',[id]);
      await db.query("INSERT INTO app_private.s11_agency_grants VALUES($1,'alislah',$2,'active',null)",[id,base]);
      await db.query("INSERT INTO app_private.s11_role_grants VALUES($1,$2,'active',null)",[id,base]);
      await db.query("INSERT INTO medical_authority.staff_grant VALUES('alislah',$1,$2,gen_random_uuid(),now()+interval '1 hour',null)",[id,kind]);
    }
    await c.query('SET ROLE authenticated');
    await c.query("SELECT set_config('request.jwt.claims',$1,false)",[JSON.stringify({sub:id,session_id:session,role:'authenticated',aal:'aal1',exp:Math.floor(Date.now()/1000)+3600})]);
    return session;
  };
  const session=await grant(customer,customerId);
  await grant(maker,makerId,'maker'); await grant(checker,checkerId,'checker'); await grant(poster,posterId,'poster');
  await db.query('INSERT INTO auth.users VALUES($1,now(),null,false,null)',[system]);
  await db.query("INSERT INTO receipt_accounts_private.config VALUES('alislah',$1,true)",[org]);
  await db.query("INSERT INTO receipt_accounts_private.accounts VALUES($1,$2,'alislah',true,'MFS')",[account,org]);
  await db.query("INSERT INTO medical_finance_source.merchant VALUES('alislah','medical-demo',$1,$2,$3,true)",[org,account,system]);
  await db.query("INSERT INTO customer_private.accounts VALUES($1,'alislah',true)",[customerId]);
  await db.query("INSERT INTO central_services_private.orders(id,company,service,cycle,is_current,rate_id,amount_minor) VALUES($1,'alislah','medical',1,true,$2,190035)",[order,rate]);
  await db.query("INSERT INTO medical_authority.order_binding(company,order_id,customer,cycle,evidence_id) VALUES('alislah',$1,$2,1,gen_random_uuid())",[order,customerId]);
  const tenant=await value(db,"SELECT tenant_key FROM medical_authority.tenant WHERE company='alislah'");
  await db.query("INSERT INTO medical_finance_review.price_version VALUES($1,$2,'BDT',190035,0,0)",[tenant,'central-'+rate]);
  const intent=randomUUID(), intentCall= (c,company,id) => value(c,'SELECT medical_finance_source.open_intent($1,$2,$3)',[company,order,id]);
  await assert.rejects(intentCall(customer,'srp',intent));
  assert.equal(await intentCall(customer,'alislah',intent),'190035');
  assert.equal(await intentCall(customer,'alislah',intent),'190035');
  await assert.rejects(intentCall(customer,'alislah',randomUUID()));
  assert.equal(await value(db,'SELECT payment_state FROM central_services_private.orders WHERE id=$1',[order]),'not_submitted');
  await Promise.all([worker,otherWorker].map(c=>c.query('SET ROLE medical_finance_evidence')));
  const capture=(c,currency='BDT',minor=190035,transaction='test-trx')=>value(c,
    "SELECT medical_finance_source.capture($1,'medical-demo','test-invoice',$2,$3,$4)",[intent,transaction,currency,minor]);
  await assert.rejects(capture(customer));
  await assert.rejects(capture(worker,'USD')); await assert.rejects(capture(worker,'BDT',19999));
  const receipts=await Promise.all([capture(worker),capture(otherWorker)]);
  assert.equal(receipts[0],receipts[1]);
  await assert.rejects(capture(worker,'BDT',190035,'different-trx'));
  assert.deepEqual((await db.query('SELECT status,amount*100 AS minor,passport_id FROM public.money_receipts WHERE medical_payment_intent=$1',[intent])).rows.map(r=>[r.status,Number(r.minor),r.passport_id]),[['Approved',190035,null]]);
  assert.equal(await value(db,'SELECT count(*) FROM receipt_accounts_private.journal'),'1');
  assert.equal(await value(db,'SELECT payment_state FROM central_services_private.orders WHERE id=$1',[order]),'approved');
  assert.equal(await value(db,'SELECT count(*) FROM central_services_private.payment_evidence'),'1');
  assert.equal(await value(customer,'SELECT count(*) FROM public.money_receipts'),'1');
  assert.equal(await value(customer,'SELECT count(central_id) FROM medical_finance_review.receipt_link'),'1');
  await assert.rejects(worker.query('SELECT * FROM medical_finance_source.intent'));
  const request=randomUUID();
  const submit = (c,q=request) => value(c,"SELECT medical_finance_review.submit($1,$2,$3,'refund',$4,190035,'refund_payment')",[q,tenant,display,receipts[0]]);
  assert.equal(await submit(maker),request);
  await assert.rejects(value(maker,'SELECT medical_finance_review.decide($1,true)',[request]));
  assert.equal(await value(checker,'SELECT medical_finance_review.decide($1,true)',[request]),'approved');
  assert.equal(await value(db,'SELECT count(*) FROM receipt_accounts_private.journal'),'1');
  const post=c=>value(c,'SELECT medical_finance_review.post($1)',[request]);
  await assert.rejects(post(checker)); await assert.rejects(post(poster));
  await worker.query("SELECT medical_finance_source.confirm_disbursement($1,'medical-demo','provider-refund','BDT',190035)",[request]);
  await db.query("UPDATE medical_authority.staff_grant SET revoked_at=now() WHERE subject=$1",[checkerId]);
  await assert.rejects(post(poster));
  await db.query("UPDATE medical_authority.staff_grant SET revoked_at=null WHERE subject=$1",[checkerId]);
  const posted=await post(poster);
  assert.match(posted,/^central\.journal\.\d+$/); assert.equal(await post(poster),posted);
  assert.equal(await value(db,'SELECT payment_state FROM central_services_private.orders WHERE id=$1',[order]),'refunded');
  assert.equal(await value(db,'SELECT sum(amount_minor) FROM receipt_accounts_private.journal'),'0');
  assert.equal(await value(db,'SELECT count(*) FROM receipt_accounts_private.journal'),'2');
  const managerId=randomUUID(),reviewerId=randomUUID(),partnerId=randomUUID(),institution=randomUUID(),assignment=randomUUID();
  await grant(manager,managerId,'manager'); await grant(reviewer,reviewerId,'reviewer');
  await db.query('INSERT INTO medical_authority.manager VALUES(true,$1)',[managerId]);
  await db.query("INSERT INTO medical_authority.institution VALUES('alislah',$1,gen_random_uuid(),null)",[institution]);
  await db.query("INSERT INTO medical_authority.assignment VALUES('alislah',$1,$2,$3,now()+interval '1 hour',null)",[order,assignment,institution]);
  const openCollection=fee=>value(manager,"SELECT medical_finance_source.open_collection('alislah',$1,$2)",[order,fee]);
  await assert.rejects(openCollection(50001)); assert.equal(await openCollection(50000),assignment);
  const confirm=id=>reviewer.query('SELECT medical_finance_source.review_document($1)',[id]);
  const ids=[];
  for(const slot of ['passport_scan','passport_size_photo','guided_camera_photo']){
    const id=await value(db,"INSERT INTO medical_storage.document(company,order_id,actor,session_id,assignment,request_key,slot,source,mime,bytes,digest,base,verdict,current_revision,finalized) VALUES('alislah',$1,$2,gen_random_uuid(),$3,gen_random_uuid(),$4,$5,'image/jpeg',100,repeat('a',64),0,'clean',true,true) RETURNING id",
      [order,partnerId,assignment,slot,slot==='guided_camera_photo'?'gallery':'upload']);
    await assert.rejects(confirm(id));
    await db.query("INSERT INTO medical_storage.audit(document,actor,action) VALUES($1,$2,'read')",[id,reviewerId]);
    await confirm(id);ids.push(id);
  }
  assert.equal(await value(db,'SELECT amount_minor FROM medical_documents_review.payable'),50000);
  const settlement=randomUUID();
  await maker.query("SELECT medical_finance_review.submit($1,$2,$3,'settlement',$4,50000,'settle_task')",[settlement,tenant,display,'PAY-'+assignment]);
  await checker.query('SELECT medical_finance_review.decide($1,true)',[settlement]);
  await worker.query("SELECT medical_finance_source.confirm_disbursement($1,'medical-demo','settled-task','BDT',50000)",[settlement]);
  await db.query("INSERT INTO receipt_accounts_private.journal(organization_id,account_id,amount_minor,kind,event_key,actor_id) VALUES($1,$2,50000,'opening','synthetic-opening',$3)",[org,account,system]);
  await db.query("UPDATE medical_storage.document SET current_revision=false WHERE id=$1",[ids[0]]);
  await assert.rejects(poster.query('SELECT medical_finance_review.post($1)',[settlement]));
  assert.equal(await value(db,"SELECT count(*) FROM receipt_accounts_private.journal WHERE kind='medical_settlement'"),'0');
  await db.query("UPDATE medical_storage.document SET current_revision=true WHERE id=$1",[ids[0]]);
  await poster.query('SELECT medical_finance_review.post($1)',[settlement]);
  assert.equal(await value(db,"SELECT count(*) FROM receipt_accounts_private.journal WHERE kind='medical_settlement'"),'1');
  // Confirm that both native expense categories debit the existing account.
  await db.query("INSERT INTO receipt_accounts_private.journal(organization_id,account_id,amount_minor,kind,event_key,actor_id) VALUES($1,$2,3000,'opening','synthetic-expense-funding',$3)",[org,account,system]);
  for(const kind of ['medical_expense','appointment_expense']){
    const id=randomUUID();
    await maker.query("SELECT medical_finance_review.submit($1,$2,$3,$4,$5,1500,'pay_expense')",[id,tenant,display,kind,'source-'+id]);
    await checker.query('SELECT medical_finance_review.decide($1,true)',[id]);
    await worker.query("SELECT medical_finance_source.confirm_disbursement($1,'medical-demo',$2,'BDT',1500)",[id,'paid-'+id]);
    assert.match(await value(poster,'SELECT medical_finance_review.post($1)',[id]),/^central\.journal\./);
  }
  assert.equal(await value(db,'SELECT sum(amount_minor) FROM receipt_accounts_private.journal'),'0');
  const creditOrder=randomUUID(),creditRequest=randomUUID();
  await db.query("INSERT INTO central_services_private.orders(id,company,service,cycle,is_current,rate_id,amount_minor) VALUES($1,'alislah','medical',1,true,$2,190035)",[creditOrder,rate]);
  await db.query("INSERT INTO medical_authority.order_binding(company,order_id,customer,cycle,evidence_id) VALUES('alislah',$1,$2,1,gen_random_uuid())",[creditOrder,customerId]);
  await customer.query("SELECT medical_finance_source.open_intent('alislah',$1,$2)",[creditOrder,randomUUID()]);
  await maker.query("SELECT medical_finance_review.submit($1,$2,$3,'adjustment','credit-source',1500,'reduce_due')",[creditRequest,tenant,'MED-'+creditOrder]);
  await checker.query('SELECT medical_finance_review.decide($1,true)',[creditRequest]);
  assert.match(await value(poster,'SELECT medical_finance_review.post($1)',[creditRequest]),/^central\.audit\./);
  assert.equal(await value(db,'SELECT sum(amount_minor) FROM receipt_accounts_private.journal'),'0');
  await db.query('DELETE FROM auth.sessions WHERE id=$1',[session]);
  assert.equal(await value(customer,'SELECT count(central_id) FROM medical_finance_review.receipt_link'),'0');
  assert.equal(await value(db,"SELECT amount FROM public.money_receipts WHERE voucher_no='MR-1030'"),'1700.35');
  assert.equal(await value(db,'SELECT medical_finance_source.readers_ready()'),true);
  // Exercise the exact updated AL receipt aggregation clause on mixed native rows.
  const daily=await value(db,"SELECT prosrc FROM pg_proc WHERE oid='public.app_alislah_daily_operations(uuid,date,date,text)'::regprocedure");
  const aggregate=daily.match(/receipt_totals as\(\s*([\s\S]*?)\n \),/i)[1];
  const totals=await db.query(aggregate.replaceAll('p_from','DATE \'2000-01-01\'').replaceAll('p_to','DATE \'2100-01-01\'').replaceAll('p_country','NULL::text'));
  assert.equal(Number(totals.rows[0].amount),170035);
  // Review fixture and real report drift disables the worker before any new posting.
  await db.query("ALTER FUNCTION public.app_alislah_daily_operations(uuid,date,date,text) SET statement_timeout='29s'");
  assert.equal(await value(db,'SELECT medical_finance_source.readers_ready()'),false);
  await assert.rejects(capture(worker));
}));
