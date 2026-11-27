import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { chmodSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';
import {
  root,
  lib,
  owner,
  reviewer,
  fakeNow,
  key,
  fixture,
  files,
  uploadSlot,
  approveSlot,
} from './medical-document-store-fixtures.mjs';

for (const name of [
  'marketing-signals',
  'marketing-types',
  'marketing-store',
  'operations-sources',
  'operations-report-types',
  'operations-reports',
]) {
  const source = readFileSync(new URL('../../src/lib/medical/' + name + '.ts', import.meta.url), 'utf8');
  writeFileSync(
    join(root, 'medical', name + '.js'),
    ts.transpileModule(source, {
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
    }).outputText,
  );
}
const { readMedicalOperationsReport } = lib('operations-reports');
const { operationsSourceEvents } = lib('operations-sources');
const { createMedicalFinanceStore } = lib('finance-store');
const { createMedicalMarketingStore } = lib('marketing-store');
const { DatabaseSync } = process.getBuiltinModule('node:sqlite');
const manager = {
  sector: 'medical',
  role: 'manager',
  organization: owner.organization,
  subject: 'local-operations-manager',
};
const master = { ...manager, role: 'master', subject: 'local-executive' };
const other = { ...master, organization: 'foreign-synthetic-organization' };
const get = (report, key) =>
  [...report.metrics, ...report.finance, ...report.marketing].find((m) => m.key === key);
const read = (f, a = manager, n = fakeNow) => readMedicalOperationsReport(f.path, a, n);
const checksums = (dir) =>
  Object.fromEntries(
    readdirSync(dir)
      .filter((f) => f.endsWith('.sqlite'))
      .map((f) => [
        f,
        createHash('sha256')
          .update(readFileSync(join(dir, f)))
          .digest('hex'),
      ]),
  );

test('empty read-only report keeps unknown metrics and denominators absent, reports actual 64-district catalogue and blocks unauthorized roles', () => {
  const f = fixture('s29-unavailable');
  const before = checksums(f.path);
  const r = read(f);
  assert.equal(r.synthetic, true);
  assert.deepEqual(r.targets, { routineAutomation: 0.9, customerSatisfaction: 0.95 });
  for (const key of [
    'ordersTotal',
    'assignmentSuccessRate',
    'conversionRate',
    'customerSatisfaction',
    'outstandingBalances',
    'gatewayCharges',
    'criticalExceptions',
  ]) {
    assert.equal(get(r, key).value, null, key);
    assert.ok(get(r, key).source);
    assert.ok(get(r, key).definition);
    assert.ok(get(r, key).period);
  }
  assert.equal(r.geography.length, 64);
  assert.ok(r.geography.every((g) => g.availableSlots === null));
  assert.deepEqual(checksums(f.path), before);
  for (const invalid of [
    { ...manager, role: 'marketing' },
    { ...master, sector: 'recruiting' },
  ]) {
    assert.throws(
      () => read(f, invalid),
      (e) => e.code === 'forbidden',
    );
    assert.throws(
      () => operationsSourceEvents(f.path, invalid),
      (e) => e.code === 'forbidden',
    );
  }
});

test('scoped cross-module report verifies denominator, provenance, payables, actual financial posting and read-only source parity', () => {
  const f = fixture('s29-journey', { feeMinor: 42500 }),
    partner = f.enroll('s29-qualified', 'Dhaka', undefined, 3);
  const order = f.create();
  f.store.syncOrder(owner, order.id);
  const offer = f.store.partnerView(partner.actor)[0];
  f.store.respond(partner.actor, offer.offerId, 'confirm', 'partner_confirmed', key());
  f.create({ organization: other.organization, subject: 'no-sharing-owner' });
  for (const k of ['passport_scan', 'passport_size_photo', 'guided_camera_photo']) {
    uploadSlot(f, partner.actor, offer.offerId, k);
    approveSlot(f, offer.offerId, k);
  }
  const fin = createMedicalFinanceStore(f.path, () => fakeNow);
  const customer = { ...owner, role: 'customer', sector: 'medical' };
  const intent = fin.openPayment(customer, order.id, key());
  fin.capturePayment({
    intentId: intent.id,
    orderId: order.id,
    organization: owner.organization,
    amountMinor: intent.amountMinor,
    currency: 'BDT',
    eventId: 'SBE-' + randomUUID(),
    transactionId: 'SBT-' + randomUUID(),
  });
  const as = (role) => ({ ...manager, role, subject: 'fin-' + role });
  const payable = fin.view(manager).payables[0];
  const post = (kind, amountMinor, reference) => {
    const op = fin.propose(
      as('maker'),
      { kind, orderId: order.id, amountMinor, reference, reason: 'verified_fixture' },
      key(),
    );
    fin.decide(as('checker'), op.id, 'approve', key(), () => true);
    fin.decide(as('poster'), op.id, 'post', key(), () => true);
  };
  post('medical_expense', 20000, 'DEMO-expense-0001');
  post('appointment_expense', 10000, 'DEMO-expense-0002');
  post('refund', 15000, fin.view(customer).orders[0].receipt.receiptRef);
  let r = read(f);
  assert.deepEqual(
    [
      get(r, 'ordersTotal').value,
      get(r, 'activePartners').value,
      get(r, 'verifiedDocumentTasks').value,
      get(r, 'deadlineCompliance').value,
    ],
    [1, 1, 1, 1],
  );
  assert.deepEqual(
    [get(r, 'assignmentSuccessRate').numerator, get(r, 'assignmentSuccessRate').denominator],
    [1, 1],
  );
  assert.deepEqual(
    [get(r, 'documentRejectionRate').numerator, get(r, 'documentRejectionRate').denominator],
    [0, 3],
  );
  assert.equal(get(r, 'partnerPayables').value, 42500);
  post('settlement', 42500, payable.reference);
  const before = checksums(f.path);
  r = read(f, master);
  assert.deepEqual(
    [
      get(r, 'confirmedOrderValue').value,
      get(r, 'grossCollections').value,
      get(r, 'verifiedCollections').value,
      get(r, 'outstandingBalances').value,
    ],
    [1275000, 1275000, 1260000, 0],
  );
  assert.deepEqual(
    [
      get(r, 'medicalExpenses').value,
      get(r, 'appointmentExpenses').value,
      get(r, 'refunds').value,
      get(r, 'settledAmount').value,
      get(r, 'partnerPayables').value,
    ],
    [20000, 10000, 15000, 42500, 0],
  );
  assert.equal(get(r, 'gatewayCharges').value, null);
  assert.equal(get(r, 'verifiedCollections').drilldown, '/medical/finance/master');
  assert.equal(r.partners[0].completed, 1);
  assert.equal(r.partners[0].complaints, null);
  assert.deepEqual(r.signals, operationsSourceEvents(f.path, master, fakeNow));
  assert.ok(
    r.signals.some((s) => s.kind === 'document_collection_completed' && s.level === 1 && s.status === 'resolved'),
  );
  const text = JSON.stringify(r);
  for (const field of [
    order.id,
    partner.profile.partnerId,
    owner.subject,
    'DEMO-MR-',
    'capture_session',
    'phone',
    'application.sqlite',
  ]) {
    assert.equal(text.includes(field), false, field);
  }
  const foreign = read(f, other);
  assert.deepEqual(
    [
      get(foreign, 'ordersTotal').value,
      get(foreign, 'activePartners').value,
      get(foreign, 'verifiedPayments').value,
      foreign.signals.length,
      foreign.partners.length,
    ],
    [1, 0, 0, 0, 0],
  );
  assert.deepEqual(checksums(f.path), before);
});

test('assignment and document correction evidence has stable thread keys; positive replacement resolves its own failure only', () => {
  const f = fixture('s29-failures');
  const supplier = f.enroll('s29-review');
  const order = f.create();
  f.store.syncOrder(owner, order.id);
  const offered = f.store.partnerView(supplier.actor)[0];
  f.store.respond(supplier.actor, offered.offerId, 'confirm', 'partner_confirmed', key());
  uploadSlot(f, supplier.actor, offered.offerId, 'passport_scan');
  f.documents.review(reviewer, offered.offerId, 'passport_scan', 1, 'reject', 'unreadable', key());
  const failure = read(f).signals.find((s) => s.kind === 'document_review_exception');
  assert.ok(failure);
  assert.equal(failure.status, 'open');
  assert.equal(failure.category, 'documents');
  uploadSlot(f, supplier.actor, offered.offerId, 'passport_scan', 1, files.replacement);
  approveSlot(f, offered.offerId, 'passport_scan', 2);
  const fixed = read(f).signals.find((s) => s.kind === 'document_review_exception');
  assert.equal(fixed.sourceRef, failure.sourceRef);
  assert.equal(fixed.recordRef, failure.recordRef);
  assert.equal(fixed.status, 'resolved');
});

test('marketing and finance remain oversight-only; plan is distinct from spending and negative space is not a synthetic KPI', () => {
  const f = fixture('s29-marketing'),
    m = createMedicalMarketingStore(f.path, () => fakeNow);
  const maker = { ...manager, subject: 'campaign-preparer', role: 'marketing' };
  function run(actor, action, input) {
    return m.command(actor, { action, key: key(), ...input }).id;
  }
  const campaign = run(maker, 'campaign.create', {
    stream: 'customer',
    channel: 'facebook',
    asset: 'service_promo',
  });
  run(manager, 'campaign.review', { id: campaign, decision: 'approve' });
  const budget = run(maker, 'budget.propose', { totalMinor: 50000, customerPercent: 90 });
  run(manager, 'budget.review', { id: budget, decision: 'approve' });
  let r = read(f);
  assert.equal(get(r, 'proposedBudget').value, 50000);
  assert.equal(get(r, 'marketingSpend').value, null);
  m.recordSyntheticReport(manager, {
    campaignId: campaign,
    reportId: 'DEMO-REPORT-TEST1',
    impressions: 50,
    visits: 12,
    spendMinor: 2500,
  });
  const before = checksums(f.path);
  r = read(f);
  assert.equal(get(r, 'marketingSpend').value, 2500);
  assert.equal(get(r, 'acquisitionCost').value, null);
  assert.deepEqual(checksums(f.path), before);
  assert.equal(get(read(f, other), 'marketingSpend').value, null);
});

test('complaint KPIs and critical incidents respect actual customer closure, organization, and synthetic-fixture exclusion', () => {
  const f = fixture('s29-comms');
  chmodSync(f.path, 0o700);
  const c = new DatabaseSync(join(f.path, 'communication.sqlite'));
  c.exec(`create table comm_cases(id text,org text,state text,priority text,order_ref text,created integer,due integer);
  create table comm_audit(id integer,org text,target text,action text,at integer);
  create table comm_events(id text,org text,kind text,status text,order_ref text,created integer,sent integer,attempts integer);`);
  const add = c.prepare('insert into comm_cases values(?,?,?,?,?,?,?)');
  add.run('C-1', manager.organization, 'closed', 'standard', null, fakeNow - 120000, null);
  add.run('C-2', manager.organization, 'open', 'critical', null, fakeNow - 60000, null);
  add.run('C-no', 'elsewhere', 'open', 'critical', null, fakeNow, null);
  c.prepare('insert into comm_audit values(1,?,?,?,?)').run(
    manager.organization,
    'C-1',
    'customer_confirmed',
    fakeNow,
  );
  c.prepare('insert into comm_events values(?,?,?,?,?,?,?,?)').run(
    'M-1',
    manager.organization,
    'order_confirmed',
    'failed',
    null,
    fakeNow,
    null,
    3,
  );
  c.prepare('insert into comm_audit values(2,?,?,?,?)').run(manager.organization, 'M-1', 'worker.failed', fakeNow);
  c.close();
  const e = new DatabaseSync(join(f.path, 'operations.sqlite'));
  e.exec(
    'create table ops_cases(id text,org text,source text,level int,state text);create table ops_sources(ref text,org text,fixture int);create table ops_audit(org text,target text,action text);',
  );
  const pair = (id, level, state, fixture) => {
    e.prepare('insert into ops_cases values(?,?,?,?,?)').run(id, manager.organization, id, level, state);
    e.prepare('insert into ops_sources values(?,?,?)').run(id, manager.organization, fixture);
  };
  pair('source1', 1, 'auto_resolved', 0);
  pair('source2', 3, 'open', 0);
  pair('fiction', 3, 'open', 1);
  e.prepare('insert into ops_audit values(?,?,?)').run(manager.organization, 'source2', 'exception.claimed');
  e.close();
  const r = read(f);
  assert.deepEqual(
    [
      get(r, 'openComplaints').value,
      get(r, 'complaintResolutionMinutes').value,
      get(r, 'customerSatisfaction').value,
      get(r, 'criticalExceptions').value,
    ],
    [1, 2, null, 1],
  );
  assert.deepEqual(
    [get(r, 'automationResolutionRate').value, get(r, 'managerInterventionRate').value],
    [0.5, 0.5],
  );
  assert.ok(r.signals.some((v) => v.level === 3 && v.status === 'open' && v.category === 'complaint'));
  assert.ok(r.signals.some((v) => v.category === 'communication' && v.status === 'open'));
  assert.equal(r.automation.find((a) => a.key === 'communication').failed, 1);
});
