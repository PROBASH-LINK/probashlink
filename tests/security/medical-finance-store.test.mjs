import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {join} from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {root,lib,owner,reviewer,fakeNow,key,fixture,uploadSlot,approveSlot} from './medical-document-store-fixtures.mjs';

const {createMedicalFinanceStore} = lib('finance-store');
const {DatabaseSync} = process.getBuiltinModule('node:sqlite');
const customer = {...owner,sector:'medical',role:'customer'};
const actor = role => ({subject:'fixture-'+role,sector:'medical',role,organization:owner.organization});
const maker = actor('maker'), checker = actor('checker'), poster = actor('poster'), master = actor('master');
const validSigners = (subject,role,organization) => subject===actor(role).subject && organization===owner.organization;
const errorCode = expected => error => error?.code===expected;
const operation = (orderId,kind,amountMinor,reference='DEMO-expense-0001') => ({orderId,kind,amountMinor,reference,reason:'verified_fixture'});

function payment(store, order, patch = {}) {
  const intent = store.openPayment(customer,order.id,key());
  const {id:intentId,orderId,organization,amountMinor,currency} = intent;
  return {intent,event:{intentId,orderId,organization,amountMinor,currency,eventId:'SBE-'+randomUUID(),transactionId:'SBT-'+randomUUID(),...patch}};
}
function setup(name,options = {}) {
  const f=fixture(name,options);
  return {...f,finance:createMedicalFinanceStore(f.path,()=>fakeNow)};
}
function sources(f,query) {
  const db=new DatabaseSync(join(f.path,'orders.sqlite'),{readOnly:true});
  try {return db.prepare(query).all();} finally {db.close();}
}
function verifyDocuments(f) {
  const supplier=f.enroll('finance-fixture-partner'), outsider=f.enroll('finance-fixture-outsider','Gazipur');
  const order=f.create();
  f.store.syncOrder(owner,order.id);
  const [{offerId}]=f.store.partnerView(supplier.actor);
  f.store.respond(supplier.actor,offerId,'confirm','partner_confirmed',key());
  for(const doc of ['passport_scan','passport_size_photo','guided_camera_photo']){
    uploadSlot(f,supplier.actor,offerId,doc);
    approveSlot(f,offerId,doc);
  }
  return {supplier,outsider,order,offerId};
}

test('price versions preserve accepted BDT snapshot and reject configuration changes under the same version',()=>{
  const f=setup('finance-versions'), order=f.create();
  const {customerOrderStore}=lib('customer-order-store'), catalogue=lib('customer-order');
  const base=catalogue.getCustomerOffer();
  const configuration={version:base.version,estimatedMedicalMinor:base.estimatedMedicalMinor,estimatedAppointmentMinor:base.estimatedAppointmentMinor,serviceFeeMinor:{normal:350_005,premium:500_000}};
  const input={...catalogue.customerDemoContact,...catalogue.customerDemoLocations[0],service:'center_visit',termsAccepted:true,
    paymentChoice:'pay_later',priceVersion:configuration.version};
  const file=join(f.path,'orders.sqlite');
  assert.throws(()=>customerOrderStore(file,configuration).createCustomerOrder(owner,input,key()),errorCode('price_changed'));
  const revision='medical-local-finance-v2';
  const revised=customerOrderStore(file,{...configuration,version:revision}).createCustomerOrder(owner,{...input,priceVersion:revision},key());
  assert.equal(f.finance.view(customer).orders.find(o=>o.orderId===order.id).packageMinor,1_275_000);
  assert.equal(f.finance.view(customer).orders.find(o=>o.orderId===order.id).estimatedServiceRevenueMinor,300_000);
  assert.equal(f.finance.view(customer).orders.find(o=>o.orderId===revised.id).packageMinor,1_325_005);
  assert.equal(sources(f,'SELECT count(*) AS n FROM medical_price_versions')[0].n,2);
});

test('same order from Pay Later to a verified Central fixture receipt, wrong amount and scope rejected',()=>{
  const f=setup('finance-receipt'), order=f.create(), foreign=f.create({subject:owner.subject,organization:'other-scope'});
  const {finance}=f;
  assert.equal(finance.view(customer).orders[0].outstandingMinor,1_275_000);
  assert.equal(finance.view(customer).orders[0].paymentChoice,'pay_later');
  assert.equal(finance.view(customer).orders[0].receipt,null);
  assert.throws(()=>finance.openPayment(customer,foreign.id,key()),errorCode('not_found'));
  assert.throws(()=>finance.openPayment({...customer,subject:'other-customer'},order.id,key()),errorCode('not_found'));
  assert.throws(()=>finance.view({...master,sector:'agency'}),errorCode('forbidden'));
  const {intent,event}=payment(finance,order);
  assert.equal(finance.view(customer).orders[0].paymentChoice,'pay_now');
  assert.deepEqual(finance.openPayment(customer,order.id,key()),intent);
  assert.equal(finance.view(customer).orders[0].paymentStatus,'pending');
  for(const patch of [{currency:'USD'},{orderId:foreign.id},{organization:'other-scope'},{amountMinor:19_99_999}]){
    assert.throws(()=>finance.capturePayment({...event,...patch}),errorCode('payment_evidence_mismatch'));
  }
  assert.equal(sources(f,'SELECT count(*) AS n FROM verified_receipts')[0].n,0);
  const receipt=finance.capturePayment(event);
  assert.deepEqual(finance.capturePayment(event),receipt);
  const alternate={...event,eventId:'SBE-'+randomUUID()};
  assert.deepEqual(finance.capturePayment(alternate),receipt);
  assert.throws(()=>finance.capturePayment({...alternate,transactionId:'SBT-'+randomUUID()}),errorCode('retry_conflict'));
  assert.equal(finance.view(customer).orders[0].orderId,order.id);
  assert.equal(finance.view(customer).orders[0].outstandingMinor,0);
  assert.equal(finance.view(customer).orders[0].receivedMinor,1_275_000);
  assert.equal(finance.view(customer).orders[0].paymentStatus,'verified');
  assert.equal(finance.view(master).orders.length,1);
  assert.equal(sources(f,'SELECT count(*) AS n FROM verified_receipts')[0].n,1);
  assert.equal(sources(f,"SELECT count(*) AS n FROM audit WHERE action='finance.payment_verified'")[0].n,1);
  assert.equal(JSON.parse(sources(f,"SELECT data FROM notices WHERE json_extract(data,'$.kind')='payment_verified'")[0].data).channel,
    'official_meta_whatsapp');
});

test('a signed event alias cannot be repurposed for another order, even with a different transaction',()=>{
  const f=setup('finance-alias'), a=payment(f.finance,f.create()), b=payment(f.finance,f.create());
  f.finance.capturePayment(a.event);
  f.finance.capturePayment({...a.event,eventId:'SBE-duplicate-delivery'});
  assert.throws(()=>f.finance.capturePayment({...b.event,eventId:a.event.eventId}),errorCode('retry_conflict'));
  assert.throws(()=>f.finance.capturePayment({...b.event,eventId:'SBE-duplicate-delivery'}),errorCode('payment_unavailable'));
  assert.throws(()=>f.finance.capturePayment({...b.event,transactionId:a.event.transactionId}),errorCode('retry_conflict'));
  assert.equal(f.sql('SELECT count(*) AS n FROM mf_captures')[0].n,1);
});

test('three distinct, current actors post approved expenses once and preserve estimate versus actual',()=>{
  const {finance,create,sql}=setup('finance-expenses'), order=create();
  const amount=812_552;
  const input=operation(order.id,'medical_expense',amount), proposalKey=key();
  assert.throws(()=>finance.propose(master,input,key()),errorCode('forbidden'));
  assert.throws(()=>finance.propose({...maker,organization:'foreign'},input,key()),errorCode('not_found'));
  assert.throws(()=>finance.propose(maker,{...input,amountMinor:amount+0.1},key()),errorCode('invalid_input'));
  const pending=finance.propose(maker,input,proposalKey);
  assert.deepEqual(finance.propose(maker,input,proposalKey),pending);
  assert.throws(()=>finance.propose(maker,{...input,amountMinor:amount+1},proposalKey),errorCode('retry_conflict'));
  assert.throws(()=>finance.propose(maker,input,key()),errorCode('duplicate_operation'));
  assert.throws(()=>finance.decide(poster,pending.id,'post',key(),validSigners),errorCode('operation_state_conflict'));
  assert.throws(()=>finance.decide({...checker,subject:maker.subject},pending.id,'approve',key(),()=>true),errorCode('forbidden'));
  finance.decide(checker,pending.id,'approve',key(),validSigners);
  assert.equal(finance.view(master).orders[0].medicalExpenseMinor,0);
  assert.throws(()=>finance.decide({...poster,subject:checker.subject},pending.id,'post',key(),()=>true),errorCode('forbidden'));
  assert.throws(()=>finance.decide(poster,pending.id,'post',key(),(s,r,o)=>r!=='checker'&&validSigners(s,r,o)),errorCode('signer_unavailable'));
  const postKey=key(), posted=finance.decide(poster,pending.id,'post',postKey,validSigners);
  assert.deepEqual(finance.decide(poster,pending.id,'post',postKey,validSigners),posted);
  assert.throws(()=>finance.decide(poster,pending.id,'post',key(),validSigners),errorCode('operation_state_conflict'));
  const view=finance.view(master);
  assert.equal(view.orders[0].medicalExpenseMinor,amount);
  assert.equal(view.orders[0].estimatedMedicalMinor,850_000);
  assert.equal(finance.view(customer).orders[0].medicalExpenseMinor,0);
  assert.equal(finance.view(customer).requests.length,0);
  assert.equal(view.audit.find(e=>e.reference===posted.postingRef).actor,poster.subject);
  assert.throws(()=>sql('DELETE FROM mf_audit'),/immutable audit/);
  const appointment=finance.propose(maker,operation(order.id,'appointment_expense',150_125,'DEMO-appointment-1'),key());
  finance.decide(checker,appointment.id,'approve',key(),validSigners);
  finance.decide(poster,appointment.id,'post',key(),validSigners);
  assert.equal(finance.view(master).orders[0].appointmentExpenseMinor,150_125);
});

test('credit invalidates stale intents, refund retains original Money Receipt and never drives balance below zero',()=>{
  const f=setup('finance-credit'), order=f.create(), {finance}=f;
  const stale=payment(finance,order);
  const credit=finance.propose(maker,operation(order.id,'adjustment',100_001,'DEMO-credit-0001'),key());
  const otherCredit=finance.propose(maker,operation(order.id,'adjustment',1_275_000,'DEMO-credit-0002'),key());
  for(const c of [credit,otherCredit])finance.decide(checker,c.id,'approve',key(),validSigners);
  assert.equal(finance.view(customer).orders[0].outstandingMinor,1_275_000);
  finance.decide(poster,credit.id,'post',key(),validSigners);
  assert.throws(()=>finance.decide(poster,otherCredit.id,'post',key(),validSigners),errorCode('adjustment_unavailable'));
  assert.throws(()=>finance.capturePayment(stale.event),errorCode('payment_evidence_mismatch'));
  const current=payment(finance,order);
  assert.equal(current.intent.amountMinor,1_174_999);
  const receipt=finance.capturePayment(current.event);
  assert.throws(()=>finance.propose(maker,operation(order.id,'refund',1_900_000,receipt.receiptRef),key()),errorCode('refund_unavailable'));
  const refund=finance.propose(maker,operation(order.id,'refund',100_005,receipt.receiptRef),key());
  finance.decide(checker,refund.id,'approve',key(),validSigners);
  assert.equal(finance.view(customer).orders[0].refundedMinor,0);
  finance.decide(poster,refund.id,'post',key(),validSigners);
  const result=finance.view(customer).orders[0];
  assert.equal(result.creditedMinor,100_001);
  assert.equal(result.refundedMinor,100_005);
  assert.equal(result.receivedMinor,1_074_994);
  assert.equal(result.billedMinor,1_074_994);
  assert.equal(result.outstandingMinor,0);
  assert.deepEqual(result.receipt,receipt);
  assert.throws(()=>finance.propose(maker,operation(order.id,'refund',100_005,receipt.receiptRef),key()),errorCode('duplicate_operation'));
});

test('payable comes from the actual verified document task and is settled once; correction blocks approved pending payout',()=>{
  const f=setup('finance-payable',{feeMinor:50_000});
  const {supplier,outsider,order}=verifyDocuments(f);
  const {finance}=f;
  const p=finance.view(master).payables[0];
  assert.equal(p.amountMinor,50_000);
  assert.equal(p.state,'payable');
  assert.deepEqual(finance.view(supplier.actor).payables,[p]);
  assert.equal(finance.view(outsider.actor).payables.length,0);
  assert.equal(finance.view(supplier.actor).orders.length,0);
  assert.throws(()=>finance.propose(maker,operation(order.id,'settlement',50_001,p.reference),key()),errorCode('payable_unavailable'));
  const settlement=finance.propose(maker,operation(order.id,'settlement',50_000,p.reference),key());
  finance.decide(checker,settlement.id,'approve',key(),validSigners);
  assert.equal(finance.view(supplier.actor).payables[0].state,'payable');
  finance.decide(poster,settlement.id,'post',key(),validSigners);
  assert.equal(finance.view(supplier.actor).payables[0].state,'settled');
  assert.equal(f.sql('SELECT count(*) AS n FROM ma_payables')[0].n,1);
  assert.equal(f.sql("SELECT count(*) AS n FROM ma_outbox WHERE kind='partner_settlement_posted'")[0].n,1);
  assert.throws(()=>finance.propose(maker,operation(order.id,'settlement',50_000,p.reference),key()),errorCode('payable_unavailable'));
  supplier.review('suspend');
  assert.equal(finance.view(supplier.actor).payables.length,0);

  const g=setup('finance-payable-hold',{feeMinor:42_500}), docs=verifyDocuments(g);
  const held=g.finance.view(master).payables[0];
  const item=g.finance.propose(maker,operation(docs.order.id,'settlement',held.amountMinor,held.reference),key());
  g.finance.decide(checker,item.id,'approve',key(),validSigners);
  g.documents.review(reviewer,docs.offerId,'passport_size_photo',1,'replace','face_not_visible',key());
  assert.throws(()=>g.finance.decide(poster,item.id,'post',key(),validSigners),errorCode('payable_unavailable'));
  assert.equal(g.finance.view(master).payables[0].state,'on_hold');
});

test('independent processes capturing and posting exact retries create one receipt, posting and notification',async()=>{
  const f=setup('finance-processes'), order=f.create(), {finance}=f;
  const {event}=payment(finance,order);
  const storePath=join(root,'medical/finance-store.js'), run=promisify(execFile);
  const capture="const s=require(process.argv[1]).createMedicalFinanceStore(process.argv[2],()=>Number(process.argv[3]));console.log(JSON.stringify(s.capturePayment(JSON.parse(process.argv[4]))));";
  const outputs=await Promise.all(Array.from({length:4},()=>run(process.execPath,['--no-warnings','-e',capture,storePath,f.path,String(fakeNow),JSON.stringify(event)])));
  assert.equal(new Set(outputs.map(x=>x.stdout)).size,1);
  assert.equal(f.sql('SELECT count(*) AS n FROM mf_captures')[0].n,1);
  assert.equal(sources(f,"SELECT count(*) AS n FROM audit WHERE action='finance.payment_verified'")[0].n,1);
  const receipt=JSON.parse(outputs[0].stdout);
  const refund=finance.propose(maker,operation(order.id,'refund',100_000,receipt.receiptRef),key());
  finance.decide(checker,refund.id,'approve',key(),validSigners);
  const postKey=key();
  const post="const s=require(process.argv[1]).createMedicalFinanceStore(process.argv[2],()=>Number(process.argv[3]));console.log(JSON.stringify(s.decide(JSON.parse(process.argv[4]),process.argv[5],'post',process.argv[6],()=>true)));";
  const posted=await Promise.all(Array.from({length:4},()=>run(process.execPath,['--no-warnings','-e',post,storePath,f.path,String(fakeNow),
    JSON.stringify(poster),refund.id,postKey])));
  assert.equal(new Set(posted.map(x=>x.stdout)).size,1);
  assert.equal(f.sql("SELECT count(*) AS n FROM mf_audit WHERE action='refund_posted'")[0].n,1);
  assert.equal(sources(f,"SELECT count(*) AS n FROM audit WHERE action='finance.payment_refunded'")[0].n,1);
});

test('a notice failure rolls back capture, Central receipt, order update and audit across both SQLite files',()=>{
  const f=setup('finance-rollback'), order=f.create(), {finance}=f;
  const {event}=payment(finance,order);
  const source=new DatabaseSync(join(f.path,'orders.sqlite'));
  try {
    source.exec(`CREATE TRIGGER test_notice_failure BEFORE INSERT ON notices WHEN json_extract(NEW.data,'$.kind')='payment_verified'
      BEGIN SELECT RAISE(ABORT,'test notice write failed'); END`);
    assert.throws(()=>finance.capturePayment(event),/test notice write failed/);
    assert.equal(f.sql('SELECT count(*) AS n FROM mf_captures')[0].n,0);
    assert.equal(sources(f,'SELECT count(*) AS n FROM verified_receipts')[0].n,0);
    assert.equal(finance.view(customer).orders[0].paymentStatus,'pending');
    assert.equal(finance.view(master).audit.filter(x=>x.action==='payment_verified').length,0);
    source.exec('DROP TRIGGER test_notice_failure');
    assert.equal(finance.capturePayment(event).orderId,order.id);
    assert.equal(sources(f,'SELECT count(*) AS n FROM verified_receipts')[0].n,1);
  } finally {source.close();}
});
