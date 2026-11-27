import {after, test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createRequire} from 'node:module';
import {promisify} from 'node:util';
import {execFile} from 'node:child_process';
import ts from 'typescript';

const temp = mkdtempSync(join(tmpdir(), 'pl-medical-order-test-'));
after(() => rmSync(temp, {recursive:true,force:true}));
mkdirSync(join(temp,'node_modules/server-only'), {recursive:true});
writeFileSync(join(temp,'node_modules/server-only/index.js'), '');
for (const name of ['customer-order','customer-order-store','customer-pricing','customer-order-directory','customer-events','integrations']) {
  const src = readFileSync(new URL('../../src/lib/medical/' + name + '.ts',import.meta.url), 'utf8');
  writeFileSync(join(temp,name+'.js'), ts.transpileModule(src,{compilerOptions:{
    target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,
  }}).outputText);
}
const require = createRequire(import.meta.url);
const domain = require(join(temp,'customer-order.js'));
const {customerOrderStore} = require(join(temp,'customer-order-store.js'));
const {DatabaseSync} = process.getBuiltinModule('node:sqlite');
const owner = {subject:'local-visitor', organization:'demo-org'};
const other = {subject:'second', organization:'demo-org'};
const wrongOrg = {...owner,organization:'demo-org-b'};
const key = 'create-0000001';
const input = {
  ...domain.customerDemoContact,...domain.customerDemoLocations[0],service:'center_visit',paymentChoice:'pay_later',
  priceVersion:domain.getCustomerOffer().version,termsAccepted:true,
};
const paidAt = {source:'verified_local_fixture',receiptRef:'FIXTURE-demo',organization:owner.organization,currency:'BDT'};
function fixture(name) { const path = join(temp,name+'.sqlite'); return {path, store:customerOrderStore(path)}; }
const hasCode = code => e => e instanceof domain.OrderError && e.code === code;
function counts(path) {
  const db = new DatabaseSync(path,{readOnly:true});
  try { return Object.fromEntries(['orders','audit','notices','support','verified_receipts'].map(table =>
    [table,db.prepare('SELECT count(*) AS n FROM ' + table).get().n])); }
  finally { db.close(); }
}

test('confirmed center request freezes backend pricing, terms and evidence-based initial states; exact retry survives config changes',() => {
  const {path,store} = fixture('snapshot');
  const order = store.createCustomerOrder(owner,input,key);
  const config = {version:'revised-price-v2',estimatedMedicalMinor:850_000,estimatedAppointmentMinor:125_000,serviceFeeMinor:{normal:400_000,premium:500_000}};
  const revised = customerOrderStore(path,config);
  assert.deepEqual(order.price, domain.priceForTier(domain.getCustomerOffer(),'normal'));
  assert.equal(order.price.totalMinor,1_275_000); assert.equal(order.price.grossServiceRevenueMinor,300_000);
  assert.equal(order.price.upfrontMinor,125_000); assert.equal(order.price.atCentreMinor,850_000); assert.equal(order.price.deferrableMinor,300_000);
  assert.equal(order.terms.version,order.price.termsVersion);
  assert.equal(order.terms.acceptedAt,order.createdAt);
  assert.equal(order.assignmentEligibility,'eligible_for_search');
  assert.equal(order.paymentStatus,'pending'); assert.equal(order.assignmentStatus,'awaiting_partner');
  assert.equal(order.documentStatus,'not_started'); assert.equal(order.appointmentStatus,'not_booked'); assert.equal(order.clinicalStatus,'not_started');
  assert.deepEqual(revised.createCustomerOrder(owner,Object.fromEntries(Object.entries(input).reverse()),key),order);
  assert.throws(() => revised.createCustomerOrder(owner,input,'create-new-key'),hasCode('price_changed'));
  assert.throws(() => store.createCustomerOrder(owner,{...input,paymentChoice:'pay_now'},key),hasCode('retry_conflict'));
  assert.deepEqual(counts(path),{orders:1,audit:1,notices:1,support:0,verified_receipts:0});
});

test('server rejects real contact details, unsupported locations/services, unaccepted terms, injected ownership, price and payment claims',() => {
  const {store} = fixture('validation');
  for (const patch of [{name:'Other'},{mobile:'01712345678'},{division:'unavailable'},{termsAccepted:false},
    {district:'গাজীপুর',locality:'সাভার'},{termsAccepted:'true'},{price:0},{paymentStatus:'verified'},{owner:'another'},
    {paymentChoice:['pay_now']},{service:'other'},{name:' '},{service:null}]) {
    assert.throws(() => store.createCustomerOrder(owner,{...input,...patch},key),hasCode('invalid_input'));
  }
  assert.throws(() => store.createCustomerOrder(owner,{...input,service:'home_request',paymentChoice:'pay_now'},key),hasCode('unavailable'));
  assert.throws(() => store.createCustomerOrder(owner,input,'!'),hasCode('invalid_input'));
  assert.equal(store.listCustomerOrders(owner).length,0);
});

test('order, draft, support and payment boundaries isolate both customer and organization', () => {
  const {store} = fixture('authorization');
  const own = store.createCustomerOrder(owner,input,key);
  const draft = {...input,idempotencyKey:'draft-next-001',step:2,termsAccepted:false};
  store.saveOrderDraft(owner,draft);
  for (const outsider of [other,wrongOrg]) {
    assert.deepEqual(store.listCustomerOrders(outsider),[]);
    assert.equal(store.readOrderDraft(outsider),null);
    assert.throws(() => store.getCustomerOrder(outsider,own.id),hasCode('not_found'));
    assert.throws(() => store.chooseOrderPayment(outsider,own.id,'pay_now','pay-now-other'),hasCode('not_found'));
    assert.throws(() => store.openCustomerSupport(outsider,own.id,'partner','support-other'),hasCode('not_found'));
  }
  assert.equal(store.createCustomerOrder(other,input,key).id === own.id,false);
});

test('payment choices preserve the order; only exact local Finance evidence verifies once', () => {
  const {store,path} = fixture('finance');
  const o = store.createCustomerOrder(owner,input,key);
  const now = store.chooseOrderPayment(owner,o.id,'pay_now','pay-change-01');
  assert.equal(now.id,o.id); assert.equal(now.paymentStatus,'pending');
  store.chooseOrderPayment(owner,o.id,'pay_later','pay-change-02');
  assert.equal(store.chooseOrderPayment(owner,o.id,'pay_now','pay-change-01').paymentChoice,'pay_later');
  const proof = {...paidAt,orderId:o.id,amountMinor:o.price.totalMinor};
  for (const patch of [{source:'client'},{currency:'USD'},{amountMinor:0},{orderId:'other'},{organization:'other'}]) {
    assert.throws(() => store.applySyntheticFinanceEvidence(owner,o.id,{...proof,...patch}),hasCode('invalid_input'));
  }
  assert.equal(store.applySyntheticFinanceEvidence(owner,o.id,proof).paymentStatus,'verified');
  store.applySyntheticFinanceEvidence(owner,o.id,proof);
  assert.throws(() => store.applySyntheticFinanceEvidence(owner,o.id,{...proof,receiptRef:'FIXTURE-other'}),hasCode('retry_conflict'));
  assert.deepEqual(counts(path),{orders:1,audit:4,notices:2,support:0,verified_receipts:1});
});

test('server drafts survive reload/failure; late operations cannot resurrect a submitted draft or clear a newer one',() => {
  const {store,path} = fixture('draft');
  const draft = {...input,tier:'normal',name:'',locality:'',service:null,termsAccepted:false,step:1,idempotencyKey:key};
  store.saveOrderDraft(owner,draft);
  assert.deepEqual(customerOrderStore(path).readOrderDraft(owner),draft);
  assert.throws(() => store.createCustomerOrder(owner,{...input,termsAccepted:false},key),hasCode('invalid_input'));
  assert.deepEqual(store.readOrderDraft(owner),draft);
  store.createCustomerOrder(owner,input,key);
  assert.equal(store.readOrderDraft(owner),null);
  const next = {...draft,idempotencyKey:'next-draft-123'};
  store.saveOrderDraft(owner,next);
  store.createCustomerOrder(owner,input,key);
  assert.deepEqual(store.readOrderDraft(owner),next);
  assert.throws(() => store.saveOrderDraft(owner,draft),hasCode('retry_conflict'));
  assert.deepEqual(store.readOrderDraft(owner),next);
});

test('order-linked support and null-order help remain open and retry safe; notices and audit contain references only', () => {
  const {store,path} = fixture('support');
  const o = store.createCustomerOrder(owner,input,key);
  const entry = store.openCustomerSupport(owner,o.id,'delay','help-request-01');
  assert.deepEqual(store.openCustomerSupport(owner,o.id,'delay','help-request-01'),entry);
  assert.equal(store.openCustomerSupport(owner,null,'general','help-general-01').orderId,null);
  assert.deepEqual(store.getCustomerOrder(owner,o.id).support,[entry]);
  assert.equal(entry.status,'open');
  assert.throws(() => store.openCustomerSupport(owner,o.id,'payment','help-request-01'),hasCode('retry_conflict'));
  const db = new DatabaseSync(path,{readOnly:true});
  try {
    const events = db.prepare('SELECT data FROM notices').all().map(row=>JSON.parse(row.data));
    assert.deepEqual(events.map(e=>e.kind),['order_confirmed','customer_support']);
    assert.ok(events.every(e=>e.status==='local_only' && e.orderId===o.id));
    assert.ok(!JSON.stringify(events).includes(input.mobile));
  } finally { db.close(); }
});

test('assignment prerequisites and all six tiers are separate from payment; only eligible feasible suppliers qualify', () => {
  const {store} = fixture('assignment');
  const order = store.createCustomerOrder(owner,input,key);
  const candidate = {verified:true,active:true,available:true,supportsCenterVisit:true,deliveryFeasible:true};
  assert.equal(order.paymentStatus,'pending');
  assert.deepEqual(domain.assignmentSearchPlan(order),{eligible:true,tiers:[
    'local_area_or_upazila','same_district','neighboring_districts','other_districts_same_division','neighboring_divisions','nationwide',
  ]});
  assert.equal(domain.eligibleAssignmentCandidate(order,candidate),true);
  for (const k of Object.keys(candidate)) assert.equal(domain.eligibleAssignmentCandidate(order,{...candidate,[k]:false}),false);
  for (const patch of [{service:'home_request'},{locality:'unknown'},{terms:{version:'',acceptedAt:''}}]) {
    assert.equal(domain.assignmentSearchPlan({...order,...patch}).eligible,false);
  }
});

test('independent simultaneous submissions on the same SQLite file create one order, audit record and notice',async () => {
  const {path} = fixture('concurrent');
  const program = "const store=require(process.argv[1]).customerOrderStore(process.argv[2]); "+
    "const input=JSON.parse(process.argv[3]);process.stdout.write(store.createCustomerOrder(input.owner,input.payload,input.key).id)";
  const run = () => promisify(execFile)(process.execPath,['--no-warnings','-e',program,join(temp,'customer-order-store.js'),path,
    JSON.stringify({owner,payload:input,key})]);
  const results = await Promise.all([run(),run(),run(),run()]);
  assert.equal(new Set(results.map(r=>r.stdout)).size,1);
  assert.deepEqual(counts(path),{orders:1,audit:1,notices:1,support:0,verified_receipts:0});
});
