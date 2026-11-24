import { createHmac } from 'node:crypto';
import assert from 'node:assert/strict';
import test from 'node:test';

const official = '1316430438228100';
const business = '1388377416316756';
const other = '5550100320';
const timestamp = String(Math.floor(Date.now() / 1000));
const row = id => ({ id: 'wamid.' + id, status: 'delivered', timestamp, recipient_id: '5550100321' });
const rows = (prefix, count) => Array.from({ length: count }, (_, i) => row(prefix + i));
const change = (statuses, account = official) => ({
  field: 'messages', value: { messaging_product: 'whatsapp', metadata: { phone_number_id: account }, statuses },
});
const entry = (changes, id = business) => ({ id, changes });

test('signed official receipt batches are fully persisted before success', async t => {
  const origin = 'https://qxuxaymcsrjpzjserwzd.supabase.co';
  const secret = 'fixture_offline_batch_signature';
  const bindings = [official, other].map(account_id => ({
    channel: 'whatsapp', account_id, enabled: true, verified_at: 'yes', webhook_verified_at: 'yes',
  }));
  const evidence = [], legacy = [], background = [], unexpected = [];
  let failProvider, handler;
  t.mock.method(globalThis, 'fetch', async (address, init = {}) => {
    const url = new URL(address);
    assert.equal(url.origin, origin);
    const name = url.pathname.split('/').pop();
    const input = JSON.parse(init.body || '{}');
    if (url.pathname === '/functions/v1/marketplace-channel/drain') return Response.json({accepted:true});
    if (name === 'ai_settings') return Response.json([{key:'wa_app_secret',value:secret},{key:'wa_phone_id',value:official}]);
    if (name === 'ai_channel_delivery' && input.p_action === 'status') return Response.json({channels:bindings});
    if (name === 'alislah_ksa_notice_delivery') return Response.json(false);
    if (name === 'app_marketplace_accept_signed_event') return Response.json('central');
    if (name === 'app_wa_cloud_receipt') {
      evidence.push(input.p_provider);
      return Response.json(input.p_provider === failProvider ? null : true);
    }
    if (name === 'ai_whatsapp_reaction') return Response.json({handled:false});
    if (name === 'ai_channel_delivery' && input.p_action === 'receipt') {
      legacy.push(input.p_data.provider_id);
      return Response.json(true);
    }
    if (['ai_channel_delivery','ai_comment_delivery','app_rich_notifications','app_ultramsg_config',
      'app_operations_tick','app_whatsapp_notifications'].includes(name)) return Response.json([]);
    unexpected.push(name);
    throw Error('Unexpected offline RPC');
  });
  globalThis.Deno = {env:{get:k => k === 'SUPABASE_URL' ? origin : undefined},serve:fn => { handler = fn; }};
  globalThis.EdgeRuntime = {waitUntil:promise => background.push(promise)};
  t.after(() => { delete globalThis.Deno; delete globalThis.EdgeRuntime; });
  await import('../../supabase/functions/ai-channel/index.ts');
  const post = async entries => {
    evidence.length = 0;
    legacy.length = 0;
    const body = JSON.stringify({object:'whatsapp_business_account',entry:entries});
    const sig = createHmac('sha256', secret).update(body).digest('hex');
    const request = new Request('https://fixture.invalid/ai-channel/meta', {
      method: 'POST', body, headers: {'x-hub-signature-256':'sha256=' + sig},
    });
    const response = await handler(request);
    await Promise.all(background.splice(0));
    return response.status;
  };

  const officialRows = rows('official', 125);
  const sharedRows = rows('shared', 3);
  const mixed = [entry([change(officialRows)]), entry([change(sharedRows, other)], 'different-business')];
  assert.equal(await post(mixed), 200);
  assert.deepEqual(evidence, officialRows.map(r => r.id));
  assert.deepEqual(legacy, sharedRows.map(r => r.id));
  failProvider = officialRows.at(-1).id;
  assert.equal(await post(mixed), 503);
  assert.equal(evidence.at(-1), failProvider);
  failProvider = undefined;
  assert.equal(await post(mixed), 200);
  assert.deepEqual(evidence, officialRows.map(r => r.id));

  const entries = rows('entry', 52);
  assert.equal(await post(entries.map(r => entry([change([r])]))), 200);
  assert.deepEqual(evidence, entries.map(r => r.id));
  const changes = rows('change', 103);
  assert.equal(await post([entry(changes.map(r => change([r])))]), 200);
  assert.deepEqual(evidence, changes.map(r => r.id));

  assert.equal(await post([entry([change(officialRows)], 'different-business')]), 403);
  assert.equal(evidence.length, 0);
  // Other shared numbers retain their historical batch cap. Mixed envelopes must
  // retry if a legacy-only receiver could otherwise acknowledge a partial tail.
  const sharedOverflow = rows('shared', 105);
  assert.equal(await post([entry([change(sharedOverflow, other)], 'different-business')]), 200);
  assert.deepEqual(legacy, sharedOverflow.slice(0, 100).map(r => r.id));
  assert.equal(await post([entry([change([row('official')])]), entry([change(sharedOverflow, other)], 'different-business')]), 503);
  assert.equal(evidence.length, 0);
  const withMessages = change([]);
  withMessages.value.messages = Array.from({length:101}, () => ({type:'text'}));
  // Customer-message ingress retired; only historical delivery-receipt envelopes remain supported here.
  assert.equal(await post([entry([withMessages])]), 410);
  assert.equal(legacy.length, 0);
  assert.equal(evidence.length, 0);
  assert.deepEqual(unexpected, []);
});
