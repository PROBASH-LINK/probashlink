import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID, createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';
import { root, lib, owner, fakeNow, key, fixture } from './medical-document-store-fixtures.mjs';

for (const file of ['marketing-types', 'marketing-signals', 'marketing-store']) {
  const code = readFileSync(new URL('../../src/lib/medical/' + file + '.ts', import.meta.url), 'utf8');
  writeFileSync(
    join(root, 'medical', file + '.js'),
    ts.transpileModule(code, {
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
    }).outputText,
  );
}
const { createMedicalMarketingStore } = lib('marketing-store');
const { createMedicalFinanceStore } = lib('finance-store');
const marketing = {
  organization: owner.organization,
  sector: 'medical',
  role: 'marketing',
  subject: 'synthetic-marketer',
};
const manager = { ...marketing, role: 'manager', subject: 'synthetic-manager' },
  master = { ...marketing, role: 'master', subject: 'synthetic-master' };
const foreign = { ...manager, organization: 'other-fixture-medical-org' };
const asCustomer = { ...owner, sector: 'medical', role: 'customer' };
const dbHash = (path, file) =>
  createHash('sha256')
    .update(readFileSync(join(path, file)))
    .digest('hex');
const deny = (code) => (e) => e.code === code;
function setup(name, options = {}, clock = () => Date.now()) {
  const f = fixture(name, options),
    store = createMedicalMarketingStore(f.path, clock);
  const command = (a, action, fields = {}, k = key()) => store.command(a, { action, key: k, ...fields }).id;
  const campaign = (stream = 'customer') => {
    const id = command(marketing, 'campaign.create', {
      stream,
      channel: 'facebook',
      asset: stream === 'customer' ? 'service_promo' : 'partner_recruitment',
    });
    command(manager, 'campaign.review', { id, decision: 'approve' });
    return id;
  };
  const lead = (fields = {}) =>
    command(marketing, 'lead.create', {
      source: 'website',
      category: 'medical_service',
      consent: 'unknown',
      ...fields,
    });
  return {
    ...f,
    marketing: store,
    command,
    campaign,
    lead,
    view: (section, actor = marketing) => store.view(actor, section),
  };
}

test('both streams use vetted copy, two-person draft decisions, correct landing route and independent organization', () => {
  const f = setup('marketing-scopes');
  const customer = f.campaign(),
    partner = f.campaign('partner');
  assert.deepEqual(
    f.view('customer_campaigns').campaigns.map((c) => c.id),
    [customer],
  );
  const p = f.view('partner_campaigns').campaigns[0];
  assert.deepEqual([p.id, p.landingPath, p.publication], [partner, '/medical/partners/apply', 'draft_only']);
  assert.deepEqual(f.view('campaigns', foreign).campaigns, []);
  assert.throws(
    () => f.command(foreign, 'campaign.review', { id: customer, decision: 'reject' }),
    deny('not_found'),
  );
  const id = f.command(manager, 'content.create', { asset: 'celebrity_video' });
  assert.throws(() => f.command(manager, 'content.review', { id, decision: 'approve' }), deny('forbidden'));
  assert.throws(() => f.command(marketing, 'content.review', { id, decision: 'approve' }), deny('forbidden'));
  const reviewKey = key();
  f.command(master, 'content.review', { id, decision: 'approve' }, reviewKey);
  assert.throws(
    () => f.command({ ...master, role: 'marketing' }, 'content.review', { id, decision: 'approve' }, reviewKey),
    deny('forbidden'),
  );
  assert.equal(f.view('content').history[0].action, 'content.review.approve');
  assert.equal(f.view('content').content[0].publication, 'unpublished');
  assert.match(f.view('content').content[0].copy, /সম্মতি/);
  assert.throws(
    () =>
      f.command(marketing, 'campaign.create', {
        stream: 'customer',
        asset: 'partner_recruitment',
        channel: 'facebook',
      }),
    deny('invalid_input'),
  );
  assert.throws(
    () =>
      f.command(marketing, 'campaign.create', {
        stream: 'customer',
        asset: 'service_promo',
        channel: 'facebook',
        contentId: id,
      }),
    deny('conflict'),
  );
  assert.throws(() => f.command(manager, 'campaign.publish', { id: customer }), deny('invalid_input'));
  for (const actor of [
    { ...manager, sector: 'recruiting' },
    { ...manager, role: 'customer' },
  ]) {
    assert.throws(() => f.view('leads', actor), deny('forbidden'));
  }
});

test('budget recommendation has no expenditure, version approvals apply in decision order and preserve minor units', () => {
  const f = setup('marketing-budget');
  assert.deepEqual(
    [
      f.view('budget').budget.customerPercent,
      f.view('budget').budget.partnerPercent,
      f.view('budget').budget.totalMinor,
    ],
    [90, 10, null],
  );
  const one = f.command(marketing, 'budget.propose', { totalMinor: 10001, customerPercent: 90 });
  const later = f.command(marketing, 'budget.propose', { totalMinor: 20001, customerPercent: 81 });
  const k = key();
  f.command(manager, 'budget.review', { id: later, decision: 'approve' }, k);
  assert.equal(f.command(manager, 'budget.review', { id: later, decision: 'approve' }, k), later);
  assert.throws(() => f.command(manager, 'budget.review', { id: later, decision: 'reject' }, k), deny('conflict'));
  f.command(master, 'budget.review', { id: one, decision: 'approve' });
  const budget = f.view('budget').budget;
  assert.deepEqual([budget.customerMinor, budget.partnerMinor, budget.totalMinor], [9000, 1001, 10001]);
  assert.equal(f.view('analytics').analytics.spendMinor, null);
  assert.throws(
    () => f.command(marketing, 'budget.propose', { totalMinor: 0.01, customerPercent: 90 }),
    deny('invalid_input'),
  );
});

test('explicit consent and opt-out apply across inquiry categories; distinct anonymous inquiries and same-contact attribution', () => {
  const f = setup('marketing-leads'),
    c = f.campaign(),
    p = f.campaign('partner');
  const args = {
    source: 'facebook',
    category: 'medical_service',
    contactRef: 'DEMO-CONTACT-A',
    consent: 'granted',
    campaignId: c,
  };
  const k = key(),
    first = f.command(marketing, 'lead.create', args, k);
  assert.equal(f.command(marketing, 'lead.create', args, k), first);
  assert.equal(f.lead({ ...args, source: 'instagram' }), first);
  const support = f.lead({ contactRef: 'DEMO-CONTACT-A', category: 'general_support', consent: 'unknown' });
  assert.notEqual(support, first);
  assert.notEqual(f.lead(), f.lead());
  assert.equal(f.view('leads').analytics.inquiries, 5);
  assert.equal(f.view('leads').leads.find((l) => l.id === first).source, 'facebook');
  f.command(manager, 'lead.consent', { id: support, consent: 'denied' });
  f.lead({ ...args, consent: 'granted' });
  assert.equal(
    f
      .view('leads')
      .leads.filter((l) => l.contactRef === 'DEMO-CONTACT-A')
      .every((l) => !l.followUpEligible),
    true,
  );
  f.command(manager, 'lead.consent', { id: first, consent: 'granted' });
  assert.equal(f.view('leads').leads.find((l) => l.id === first).followUpEligible, true);
  assert.throws(() => f.command(foreign, 'lead.consent', { id: first, consent: 'granted' }), deny('not_found'));
  assert.throws(() => f.lead({ campaignId: p }), deny('conflict'));
  const part = f.lead({ category: 'partner_application', campaignId: p, contactRef: 'DEMO-CONTACT-B' });
  assert.equal(f.view('analytics').analytics.partnerLeads, 1);
  assert.throws(() => f.command(marketing, 'lead.link', { id: part, orderId: 'unrelated' }), deny('forbidden'));
  assert.throws(() => f.lead({ phone: '00000000000' }), deny('invalid_input'));
  assert.deepEqual(f.view('analytics').leads, []);
  assert.ok(f.view('leads').history.some((event) => event.action === 'lead.consent.denied'));
});

test('confirmed order, genuine receipt and refund drive campaign conversions; foreign and unverified sources stay excluded', () => {
  const f = setup('marketing-conversion', {}, () => Date.now() - 5000),
    c = f.campaign();
  const first = f.create(),
    other = f.create({ subject: 'someone-else', organization: owner.organization });
  const dst = f.create({ subject: owner.subject, organization: foreign.organization });
  const choices = f.view('leads').linkChoices;
  const contactRef = choices.find((c) => c.orderId === first.id).contactRef;
  assert.equal(
    choices.some((c) => c.orderId === dst.id),
    false,
  );
  const id = f.lead({
    source: 'facebook',
    category: 'medical_service',
    contactRef,
    campaignId: c,
    consent: 'granted',
  });
  assert.throws(() => f.command(marketing, 'lead.link', { id, orderId: other.id }), deny('not_found'));
  assert.throws(() => f.command(marketing, 'lead.link', { id, orderId: dst.id }), deny('not_found'));
  const confirmed = f.create();
  f.command(marketing, 'lead.link', { id, orderId: confirmed.id });
  let a = f.view('analytics').analytics;
  assert.deepEqual(
    [a.applications, a.confirmedOrders, a.verifiedPayments, a.attributedOrders, a.attributedPaid],
    [3, 3, 0, 1, 0],
  );
  assert.equal(a.returnOnAdSpend, null);
  const finance = createMedicalFinanceStore(f.path);
  const {
    id: intentId,
    orderId,
    organization,
    amountMinor,
    currency,
  } = finance.openPayment(asCustomer, confirmed.id, key());
  finance.capturePayment({
    intentId,
    orderId,
    organization,
    amountMinor,
    currency,
    eventId: 'SBE-' + randomUUID(),
    transactionId: 'SBT-' + randomUUID(),
  });
  const pre = [dbHash(f.path, 'partners.sqlite'), dbHash(f.path, 'orders.sqlite')];
  const report = {
    campaignId: c,
    reportId: 'DEMO-REPORT-week1',
    impressions: 500,
    visits: 25,
    spendMinor: 100000,
  };
  assert.throws(() => f.marketing.recordSyntheticReport(marketing, report), deny('forbidden'));
  assert.throws(() => f.marketing.recordSyntheticReport(foreign, report), deny('not_found'));
  f.marketing.recordSyntheticReport(manager, report);
  f.marketing.recordSyntheticReport(manager, report);
  assert.throws(() => f.marketing.recordSyntheticReport(manager, { ...report, visits: 99 }), deny('conflict'));
  a = f.view('analytics').analytics;
  assert.deepEqual(
    [
      a.impressions,
      a.visits,
      a.spendMinor,
      a.costPerLeadMinor,
      a.customerAcquisitionCostMinor,
      a.returnOnAdSpend,
      a.verifiedPayments,
      a.attributedPaid,
    ],
    [500, 25, 100000, 100000, 100000, amountMinor / 100000, 1, 1],
  );
  assert.deepEqual([dbHash(f.path, 'partners.sqlite'), dbHash(f.path, 'orders.sqlite')], pre);
  const receipt = finance.view(asCustomer).orders.find((o) => o.orderId === confirmed.id).receipt;
  const signer = (role) => ({ ...manager, subject: 'finance-' + role, role });
  const refund = finance.propose(
    signer('maker'),
    {
      orderId: confirmed.id,
      kind: 'refund',
      amountMinor: 10000,
      reference: receipt.receiptRef,
      reason: 'verified_fixture',
    },
    key(),
  );
  finance.decide(signer('checker'), refund.id, 'approve', key(), () => true);
  finance.decide(signer('poster'), refund.id, 'post', key(), () => true);
  assert.equal(f.view('analytics').analytics.returnOnAdSpend, (amountMinor - 10000) / 100000);
  assert.equal(f.view('leads').leads[0].conversion, 'verified_payment');
  assert.equal(JSON.stringify(f.view('overview')).includes('passport'), false);
});

test('geographic recruitment consumes authoritative coverage, active capacity and district demand; unknown coverage is retained', () => {
  const f = setup('marketing-geo', {}, () => fakeNow);
  const gapOrder = f.create();
  f.store.syncOrder(owner, gapOrder.id);
  let dhaka = f.view('geography').geography.find((g) => g.district === 'Dhaka');
  assert.equal(dhaka.recommendation, 'recruit');
  assert.equal(dhaka.coverageGaps, 1);
  const other = f.view('geography', foreign).geography.find((g) => g.district === 'Dhaka');
  assert.deepEqual([other.orders, other.recommendation, other.availableSlots], [0, 'insufficient_evidence', null]);
  const ample = setup('marketing-capacity', {}, () => fakeNow);
  ample.enroll('demand-fixture', 'Dhaka', undefined, 4);
  const ord = ample.create();
  ample.store.syncOrder(owner, ord.id);
  dhaka = ample.view('geography').geography.find((g) => g.district === 'Dhaka');
  assert.equal(dhaka.recommendation, 'pause');
  assert.equal(dhaka.availableSlots, 3);
  const tight = setup('marketing-capacity-gap', {}, () => fakeNow);
  tight.enroll('capacity-fixture', 'Dhaka', undefined, 1);
  tight.store.syncOrder(owner, tight.create().id);
  tight.store.syncOrder(owner, tight.create().id);
  const saturated = tight.view('geography').geography.find((g) => g.district === 'Dhaka');
  assert.deepEqual([saturated.recommendation, saturated.capacityGaps], ['recruit', 1]);
  assert.equal(tight.view('geography').geography.length, 64);
});

test('recruitment recommendations distinguish observed demand growth and a real exhausted assignment', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: fakeNow });
  const f = setup('marketing-demand');
  f.create();
  t.mock.timers.tick(7 * 86400000 + 1000);
  f.create();
  f.create();
  const geo = f.view('geography').geography.find((g) => g.district === 'Dhaka');
  assert.deepEqual([geo.recentOrders, geo.previousOrders, geo.recommendation], [2, 1, 'recruit']);
  assert.ok(geo.reasons.includes('demand_growth'));
  const g = setup('marketing-failures', { maxAttempts: 1 }, () => fakeNow);
  const supply = g.enroll('offer-recipient');
  const order = g.create();
  g.store.syncOrder(owner, order.id);
  const offer = g.store.partnerView(supply.actor)[0];
  g.store.respond(supply.actor, offer.offerId, 'decline', 'unavailable', key());
  const failed = g.view('geography').geography.find((r) => r.district === 'Dhaka');
  assert.equal(failed.repeatedFailures, 1);
  assert.ok(failed.reasons.includes('repeated_failures'));
});

test('a later inquiry can link to an earlier customer order without rewriting acquisition history', () => {
  const f = setup('marketing-history', {}, () => Date.now() + 60000);
  const order = f.create(),
    c = f.campaign();
  const contactRef = f.view('leads').linkChoices[0].contactRef;
  const id = f.lead({ contactRef, campaignId: c });
  f.command(marketing, 'lead.link', { id, orderId: order.id });
  assert.equal(f.view('leads').leads[0].conversion, 'confirmed_order');
  const stats = f.view('analytics').analytics;
  assert.deepEqual(
    [stats.attributedOrders, stats.attributedPaid, stats.customerAcquisitionCostMinor],
    [0, 0, null],
  );
});
