import assert from 'node:assert/strict';
import test from 'node:test';
import {openAiProviderDiagnostic, responsesRequest} from '../../supabase/functions/ai-channel/openai-wire.ts';

const key = 'sk-' + 'fixture'.repeat(4);
const prompt = {
  systemInstruction: {parts: [{text: 'Fixture'}]},
  contents: [{role: 'user', parts: [{text: 'Fixture'}]}],
};

async function checkError(response, message, diagnostic) {
  await assert.rejects(responsesRequest(key, prompt, async () => response), error => {
    assert.equal(error.message, message);
    assert.equal(openAiProviderDiagnostic(error), diagnostic);
    assert.ok(!JSON.stringify(error).includes('PRIVATE_FIXTURE'));
    return true;
  });
}

test('only the selected text model and its dated snapshot can satisfy a request', async () => {
  for (const model of ['gpt-6-luna', 'gpt-6.1-sol']) {
    const request = reported => responsesRequest(key, prompt, async (_url, init) => {
      assert.equal(JSON.parse(init.body).model, model);
      return Response.json({status:'completed',model:reported,output:[{type:'message',role:'assistant',status:'completed',
        content:[{type:'output_text',text:'fixture'}]}]});
    }, model);
    for (const reported of [model, model+'-2026-11-20']) await request(reported);
    for (const reported of [model+'-latest', model==='gpt-6-luna'?'gpt-6.1-sol':'gpt-6-luna'])
      await assert.rejects(request(reported), /AI_REPLY_REVIEW_REQUIRED/);
  }
  await assert.rejects(responsesRequest(key,prompt,()=>assert.fail('unapproved model invoked provider'),'gpt-6.1-terra'),/AI_MODEL_REQUIRED/);
});

test('classifies only known quota and throttling codes while preserving the caller error message', async () => {
  for (const [detail, diagnostic] of [
    [{code: 'credit_balance_exhausted'}, 'AI_CREDIT_BALANCE_EXHAUSTED'],
    [{code: 'insufficient_quota'}, 'AI_INSUFFICIENT_QUOTA'],
    [{code: 'rate_limit_exceeded'}, 'AI_RATE_LIMITED'],
    [{code: null, type: 'rate_limit_error'}, 'AI_RATE_LIMITED'],
    [{code: 'PRIVATE_FIXTURE', type: 'rate_limit_error'}, 'AI_HTTP_429'],
    [{message: 'credit_balance_exhausted'}, 'AI_HTTP_429'],
  ]) {
    const response = Response.json({error: {message: 'PRIVATE_FIXTURE', ...detail}}, {status: 429});
    await checkError(response, 'AI_RATE_LIMITED', diagnostic);
  }
});

test('an untrusted, oversized or malformed error body yields a safe diagnostic', async () => {
  const body = JSON.stringify({error: {code: 'insufficient_quota', message: 'PRIVATE_FIXTURE'.repeat(500)}});
  for (const response of [
    new Response(body, {status: 429}),
    new Response(body, {status: 429, headers: {'Content-Length': String(body.length)}}),
    new Response('PRIVATE_FIXTURE', {status: 429}),
    new Response(null, {status: 429}),
  ]) await checkError(response, 'AI_RATE_LIMITED', 'AI_HTTP_429');
  let cancelled = false;
  const stalled = new ReadableStream({cancel() { cancelled = true; }});
  await checkError(new Response(stalled, {status: 429}), 'AI_RATE_LIMITED', 'AI_HTTP_429');
  assert.ok(cancelled);
});

test('other HTTP statuses retain existing codes and arbitrary exceptions cannot supply diagnostics', async () => {
  await checkError(new Response('PRIVATE_FIXTURE', {status: 403}), 'AI_CREDENTIAL_OR_MODEL_REJECTED', 'AI_CREDENTIAL_OR_MODEL_REJECTED');
  await checkError(new Response('PRIVATE_FIXTURE', {status: 503}), 'AI_PROVIDER_UNAVAILABLE', 'AI_PROVIDER_UNAVAILABLE');
  assert.equal(openAiProviderDiagnostic(new Error('AI_CREDIT_BALANCE_EXHAUSTED')), null);
  assert.equal(openAiProviderDiagnostic({diagnostic: 'PRIVATE_FIXTURE'}), null);
});
