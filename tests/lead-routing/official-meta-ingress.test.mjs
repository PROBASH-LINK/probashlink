import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import test from 'node:test';
import { officialMetaAssets as assets, officialMetaWebhook } from '../../supabase/functions/_shared/official-meta/ingress.ts';

const url = 'http://localhost/webhook';
const appSecret = 'fixture-app-secret';
const verifyToken = 'fixture-verify-token';
const config = { appSecret, verifyToken };
const signature = body => 'sha256=' + createHmac('sha256', appSecret).update(body).digest('hex');
function post(body, signed = signature(body)) {
  return new Request(url, { method: 'POST', body, headers: { 'x-hub-signature-256': signed } });
}

test('Meta verification requires the exact token and subscribe mode', async () => {
  const handler = officialMetaWebhook({ ...config, accept: async () => assert.fail() });
  const query = token => new Request(url + '?hub.mode=subscribe&hub.challenge=0123&hub.verify_token=' + token);
  const response = await handler(query(verifyToken));
  assert.equal(response.status, 200);
  assert.equal(await response.text(), '0123');
  assert.equal((await handler(query('bad'))).status, 403);
  assert.equal((await officialMetaWebhook({ ...config, appSecret: '', accept: async () => {} })(query(verifyToken))).status, 503);
});

test('signed WhatsApp traffic requires both the official WABA and phone', async () => {
  const change = phone => ({
    field: 'messages',
    value: { messaging_product: 'whatsapp', metadata: { phone_number_id: phone }, messages: [{ id: 'wamid.fixture' }] },
  });
  const correct = change(assets.phone);
  const payload = JSON.stringify({
    object: 'whatsapp_business_account',
    entry: [
      { id: '999', changes: [correct] },
      { id: assets.waba, changes: [change('1316430438228100'), correct] },
    ],
  });
  const batches = [];
  const handler = officialMetaWebhook({ ...config, accept: async entries => batches.push(entries) });
  assert.equal((await handler(post(payload))).status, 200);
  assert.deepEqual(batches, [[{ channel: 'whatsapp', accountId: assets.phone, events: [correct.value] }]]);
  assert.equal((await handler(post(payload + ' ', signature(payload)))).status, 401);
  assert.equal(batches.length, 1);
});

test('Messenger retains official Page messages and echoes and retries store failures', async () => {
  const incoming = { sender: { id: '111' }, recipient: { id: assets.page }, message: { mid: 'incoming', text: 'পরীক্ষা' } };
  const echo = { sender: { id: assets.page }, recipient: { id: '111' }, message: { mid: 'echo', is_echo: true } };
  const foreign = { ...incoming, recipient: { id: '222' } };
  const payload = JSON.stringify({
    object: 'page',
    entry: [{ id: '222', messaging: [incoming] }, { id: assets.page, messaging: [foreign, incoming, echo] }],
  });
  const handler = officialMetaWebhook({ ...config, accept: async entries => {
    assert.deepEqual(entries, [{ channel: 'messenger', accountId: assets.page, events: [incoming, echo] }]);
    throw new Error('fixture storage failure');
  } });
  assert.equal((await handler(post(payload))).status, 503);
  assert.equal((await handler(post('{'))).status, 400);
  assert.equal((await handler(post(' '.repeat(2_000_001)))).status, 413);
});
