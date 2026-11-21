import assert from 'node:assert/strict';
import test from 'node:test';
import { holdUnresolvedWhatsAppIdentities, validateBoundEnvelope } from '../../supabase/functions/ai-channel/inbound-dispatch.ts';
import { parseMeta } from '../../supabase/functions/ai-channel/protocol.ts';

const account = '1316430438228100';
const business = '1388377416316756';
const phone = '12025550123';
const scopedId = 'US.Test01234';
const at = 1780000000;
const message = { id: 'wamid.fixture', type: 'text', text: { body: 'fixture' }, from: phone, from_user_id: scopedId, timestamp: String(at) };
const contact = { wa_id: phone, user_id: scopedId };
const binding = { channel: 'whatsapp', account_id: account, enabled: true, verified_at: 'ok', webhook_verified_at: 'ok' };

function envelope(messages, contacts, statuses = []) {
  return { object: 'whatsapp_business_account', entry: [{ id: business, changes: [{ field: 'messages', value: {
    messaging_product: 'whatsapp', metadata: { phone_number_id: account }, messages, contacts, statuses,
  } }] }] };
}

test('a signed-message sender with two exactly paired provider identifiers routes by the original phone', async () => {
  const body = envelope([message], [contact]);
  assert.equal(validateBoundEnvelope(body, 'broker-v1'), true);
  const filtered = await holdUnresolvedWhatsAppIdentities(body, () => assert.fail('unexpected identity hold'));
  const events = parseMeta(filtered, [binding], at * 1000);
  assert.equal(events.length, 1);
  assert.equal(events[0].peer, phone);
  assert.equal(events[0].event_id, message.id);
  assert.equal(events[0].text, message.text.body);
  const wrongBusiness = structuredClone(body);
  wrongBusiness.entry[0].id = 'wrong-business';
  assert.throws(() => validateBoundEnvelope(wrongBusiness, 'broker-v1'), /UNVERIFIED_ROUTING_ENVELOPE/);
  const wrongAccount = structuredClone(body);
  wrongAccount.entry[0].changes[0].value.metadata.phone_number_id = 'wrong-account';
  assert.equal(validateBoundEnvelope(wrongAccount, 'broker-v1'), false);
});

test('unproven dual identifiers and dual-identifier receipts stay held', async () => {
  const cases = [
    [{ ...message, from: undefined }, [contact]],
    [{ ...message, from: '@fixture' }, [contact]],
    [{ ...message, from: '' }, [{ ...contact, wa_id: '' }]],
    [message, []],
    [message, [{ ...contact, wa_id: '12025550124' }]],
    [message, [contact, { ...contact, wa_id: '12025550124' }]],
    [message, [{ ...contact, user_id: 'US.Other' }]],
    [message, [{ wa_id: phone }]],
    [{ ...message, from_user_id: null }, [{ ...contact, user_id: null }]],
    [{ ...message, from_user_id: 'BAD ID' }, [{ ...contact, user_id: 'BAD ID' }]],
    [{ ...message, from_user_id: 'US.' + 'X'.repeat(129) }, [{ ...contact, user_id: 'US.' + 'X'.repeat(129) }]],
    [{ ...message, type: 'audio' }, [contact]],
    [{ ...message, parent_user_id: scopedId }, [contact]],
    [message, [{ ...contact, bsuid: scopedId }]],
    [{ ...message, to_user_id: scopedId }, [contact]],
  ];
  for (const [row, contacts] of cases) {
    const held = [];
    const filtered = await holdUnresolvedWhatsAppIdentities(envelope([row], contacts), async data => { held.push(data); return true; });
    assert.equal(held.length, 1);
    assert.equal(held[0].p_event, message.id);
    assert.deepEqual(filtered.entry[0].changes[0].value.messages, []);
  }
  const status = { id: 'wamid.sent', recipient_id: phone, recipient_user_id: scopedId, status: 'delivered', timestamp: String(at) };
  const held = [];
  const mixed = await holdUnresolvedWhatsAppIdentities(envelope([message], [contact], [status]), async data => { held.push(data); return true; });
  assert.deepEqual(held.map(row => row.p_kind), ['receipt']);
  assert.deepEqual(mixed.entry[0].changes[0].value.statuses, []);
  assert.deepEqual(mixed.entry[0].changes[0].value.messages, [message]);
});
