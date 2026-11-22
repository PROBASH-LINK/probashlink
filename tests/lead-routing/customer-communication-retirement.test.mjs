import assert from 'node:assert/strict';
import test from 'node:test';
import {
  isHistoricalWhatsAppReceipt, retiredCustomerAction, retiredCustomerNotification,
  retiredCustomerResponse, retiredCustomerRoute,
} from '../../supabase/functions/_shared/customer-communication-retirement.ts';

const edgeUrl = name => new URL('https://local.invalid/functions/v1/ai-channel/' + name);
const packet = (value, field = 'messages') => ({
  object: 'whatsapp_business_account', entry: [{changes: [{field, value}]}],
});

test('old customer ingress and sensitive admin actions are retired', () => {
  for (const route of ['apply', 'website', 'chat', 'chat-reaction', 'chat-attachment', 'routed-reply']) {
    assert.equal(retiredCustomerRoute(edgeUrl(route)), true, route);
  }
  for (const action of ['manual-send', 'send-whatsapp-message', 'takeover', 'whatsapp-setup-apply']) {
    assert.equal(retiredCustomerAction(action), true, action);
  }
  assert.equal(retiredCustomerResponse().status, 410);
  assert.equal(retiredCustomerResponse().headers.get('cache-control'), 'no-store');
});

test('auth, operations, and independent operational notifications retain their routes', () => {
  for (const route of ['staff-otp', 'worker', 'admin', 'meta']) {
    assert.equal(retiredCustomerRoute(edgeUrl(route)), false, route);
  }
  for (const kind of ['lead_alert', 'followup']) assert.equal(retiredCustomerNotification(kind), true);
  for (const kind of ['receipt', 'workflow', 'report']) assert.equal(retiredCustomerNotification(kind), false);
  assert.equal(retiredCustomerAction('operations'), false);
});

test('message, mixed and malformed packets cannot pass the receipt-only gate', () => {
  assert.equal(isHistoricalWhatsAppReceipt(packet({statuses:[{id:'mock'}]})), true);
  for (const payload of [
    null, packet({messages:[{}]}), packet({statuses:[{}],messages:[{}]}),
    packet({statuses:[]}), packet({statuses:[{}],contacts:[{}]}),
    packet({},'calls'), {object:'page',entry:[{}]},
    {object:'whatsapp_business_account',entry:[{changes:[null]}]},
  ]) assert.equal(isHistoricalWhatsAppReceipt(payload), false);
});
