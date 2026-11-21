import assert from 'node:assert/strict';
import test from 'node:test';
import {createJiti} from 'jiti';

const load = createJiti(import.meta.url);
const {companyReplyResponse, createCompanyDeliveryFetch} = load('../../src/lib/companies/chat-delivery-fetch.ts');
const {textSendOutcome} = load('../../src/lib/live-chat/send-outcome.ts');
const companies = ['thawabet', 'srp', 'mahmuda', 'ayman'];

async function disposition(response, company, channel, previousUncertain = false) {
 const result = await companyReplyResponse(response, company, channel);
 return textSendOutcome(result.ok, await result.json(), previousUncertain);
}

test('each company accepts only its own confirmed receipt and the right channel states', async () => {
 for (const company of companies) {
  for (const channel of ['whatsapp', 'messenger', 'website']) {
   for (const state of ['accepted', 'sent', 'delivered', 'read']) {
    const receipt = Response.json({company, state});
    const expected = channel === 'website' && state !== 'sent' ? 'needs_review' : 'success';
    assert.equal(await disposition(receipt, company, channel), expected);
   }
  }
  for (const foreign of companies.filter(other => other !== company)) {
   assert.equal(await disposition(Response.json({company:foreign, state:'delivered'}), company, 'whatsapp'), 'needs_review');
  }
 }
});

test('uncertain or unbound sends retain their request and only explicit rejections fail', async () => {
 const company = 'srp';
 for (const receipt of [
  Response.json({company, state:'uncertain', error:'SIGN_IN_REQUIRED'}, {status:202}),
  Response.json({company, state:'delivered'}, {status:503}),
  Response.json({company, state:'failed'}, {status:503}),
  Response.json({error:'NATIVE_REPLY_NOT_PERMITTED'}, {status:503}),
  Response.json({company:'thawabet', error:'CHANNEL_NOT_READY'}, {status:409}),
  Response.json({company, error:'NATIVE_REPLY_UNAVAILABLE'}, {status:503}),
  Response.json({error:'CHANNEL_NOT_READY'}, {status:503}),
  Response.json({state:'read'}),
  Response.json({company:'thawabet', state:'failed', error:'NOT_AUTHORIZED'}, {status:403}),
  Response.json({error:'PROCESSING_NOT_CONFIRMED'}, {status:503}),
  new Response('bad gateway', {status:502}),
 ]) assert.equal(await disposition(receipt, company, 'whatsapp'), 'needs_review');

 for (const receipt of [
  Response.json({company, state:'failed'}, {status:502}),
  Response.json({company, state:'failed'}),
  Response.json({error:'NOT_AUTHORIZED'}, {status:403}),
  Response.json({error:'NATIVE_REPLY_NOT_PERMITTED'}, {status:403}),
  Response.json({error:'COMPANY_DATA_WRITES_DISABLED'}, {status:403}),
  Response.json({error:'NATIVE_REPLY_UNAVAILABLE'}, {status:503}),
  Response.json({company, error:'COMPANY_ACCESS_DENIED'}, {status:403}),
  Response.json({company, error:'CHANNEL_NOT_READY'}, {status:409}),
  Response.json({error:'TEMPLATE_REQUIRED'}, {status:409}),
 ]) {
  assert.equal(await disposition(receipt.clone(), company, 'whatsapp'), 'failed');
  assert.equal(await disposition(receipt, company, 'whatsapp', true), 'needs_review');
 }
});

test('company location replies use their original Messenger channel and request ID exactly once per user action', async () => {
 const conversationId = '00000000-0000-4000-8000-000000000001';
 const requestId = '00000000-0000-4000-8000-000000000002';
 for (const company of companies) {
  const calls = [];
  const fetcher = createCompanyDeliveryFetch(async (url, options) => {
   calls.push([url, JSON.parse(options.body)]);
   return Response.json({company, state:calls.length === 1 ? 'uncertain' : 'read'});
  }, company);
  const request = {method:'POST', body:JSON.stringify({conversation_id:conversationId, request_id:requestId, message_text:'fixture location'})};
  const first = await fetcher('/api/whatsapp-official/send', request);
  assert.equal(textSendOutcome(first.ok, await first.json()), 'needs_review');
  assert.equal(calls.length, 1);
  const recheck = await fetcher('/api/whatsapp-official/send', request);
  assert.equal(textSendOutcome(recheck.ok, await recheck.json(), true), 'success');
  assert.deepEqual(calls[0], [`/api/companies/${company}/send?channel=messenger`, {conversationId, body:'fixture location', requestId}]);
  assert.deepEqual(calls[1], calls[0]);
 }
});
