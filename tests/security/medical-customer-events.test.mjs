import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
const code = readFileSync(new URL('../../src/lib/medical/customer-events.ts', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(code, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
});
const { createCustomerNotice, customerNoticeKinds, applyDeliveryReceipt, eligiblePaymentReminder } =
  await import('data:text/javascript;base64,' + Buffer.from(outputText).toString('base64'));

test('official-channel contracts are unique per order, type and committed source event', () => {
  const events = customerNoticeKinds.map((kind) => createCustomerNotice('order-1', kind, 'change-1'));
  assert.equal(new Set(events.map((event) => event.key)).size, events.length);
  for (const kind of ['payment_verified', 'payment_refunded', 'balance_adjusted']) {
    assert.ok(customerNoticeKinds.includes(kind));
  }
  for (const event of events) {
    assert.deepEqual(event, createCustomerNotice('order-1', event.kind, 'change-1'));
    assert.notEqual(event.key, createCustomerNotice('order-2', event.kind, 'change-1').key);
    assert.equal(event.status, 'local_only');
    assert.equal(event.channel, 'official_meta_whatsapp');
    assert.equal(event.portalPath, '/medical/customer');
  }
  assert.throws(() => createCustomerNotice('order-1', 'unknown', 'change-1'));
});

test('unverified, unrelated and delayed delivery receipts cannot advance or regress a notice', () => {
  const submitted = { providerMessageId: 'notice-1', state: 'submitted' };
  const delivered = { ...submitted, verified: true, state: 'delivered' };
  assert.equal(applyDeliveryReceipt(submitted, delivered), 'delivered');
  assert.equal(applyDeliveryReceipt(submitted, { ...delivered, verified: false }), 'submitted');
  assert.equal(applyDeliveryReceipt(submitted, { ...delivered, providerMessageId: 'notice-2' }), 'submitted');
  assert.equal(applyDeliveryReceipt({ ...submitted, state: 'read' }, delivered), 'read');
  assert.equal(applyDeliveryReceipt(delivered, { ...delivered, state: 'failed' }), 'delivered');
});

test('a reminder needs an outstanding payment, consent, an approved template and a bounded cadence', () => {
  const input = {
    paymentStatus: 'pending',
    consent: true,
    approvedTemplate: true,
    now: 100,
    firstEligibleAt: 20,
    lastReminderAt: 80,
    minimumIntervalMs: 20,
    sentCount: 1,
    maximumCount: 2,
  };
  assert.equal(eligiblePaymentReminder(input), true);
  for (const patch of [
    { consent: false },
    { paymentStatus: 'verified' },
    { approvedTemplate: false },
    { now: 99 },
    { firstEligibleAt: 101 },
    { sentCount: 2 },
    { sentCount: -1 },
    { minimumIntervalMs: 0 },
    { lastReminderAt: null },
  ])
    assert.equal(eligiblePaymentReminder({ ...input, ...patch }), false);
});
