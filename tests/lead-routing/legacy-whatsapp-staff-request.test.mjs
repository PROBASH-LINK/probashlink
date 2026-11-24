import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
import {INQUIRY_MODEL, openAiProviderDiagnostic, responsesRequest} from '../../supabase/functions/ai-channel/openai-wire.ts';

const path = process.env.PROBASHLINK_TEST_LEGACY_WORKER ?? new URL('../../supabase/functions/ai-channel/index.ts', import.meta.url);
const source = await readFile(path, 'utf8');
const parsed = ts.createSourceFile('index.ts', source, ts.ScriptTarget.Latest, true);
const symbols = new Set(['Failure', 'isMetaMessageChannel', 'officialLegacyWhatsApp', 'englishStaffRole', 'englishStaffRequest',
  'bengaliStaffRequest', 'explicitStaffRequest', 'processJob', 'deliver']);
const statements = parsed.statements.filter(statement => {
  const name = statement.name?.getText(parsed) ?? statement.declarationList?.declarations[0]?.name.getText(parsed);
  return symbols.has(name);
});
assert.equal(statements.length, symbols.size);
const compiled = ts.transpileModule(statements.map(s => s.getText(parsed)).join('\n'), {
  compilerOptions: { target: ts.ScriptTarget.ES2022 },
}).outputText;

test('legacy inquiry uses Luna with the shared Sol setting and excludes only the current event from history', async () => {
  const definition = parsed.statements.find(s => s.name?.getText(parsed) === 'replyFor');
  const script = ts.transpileModule(definition.getText(parsed), {compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
  const current = {event_id:'wamid.current',conversation_id:'fixture',text:'When is the office open?'};
  const captures = [];
  const context = vm.createContext({
      INQUIRY_MODEL, Failure:Error, fetch:()=>assert.fail('unexpected network'), loadOpenAiKey:async()=>{}, learningContext:()=>'',
      config:{ai_provider:'openai',openai_api_key:'fixture',openai_model:'gpt-6.1-sol'}, current,
      db:async path=>{
        if (path==='rpc/app_operations_knowledge') return {approved:true,data:{hours:'fixture'}};
        if (path.startsWith('whatsapp_messages?')) return [
          {sender_type:'customer',content:current.text,meta_message_id:current.event_id},
          {sender_type:'customer',content:current.text,meta_message_id:'wamid.prior'},
        ];
        return [];
      },
      async responsesRequest(_key,body,_transport,selected) {
        captures.push({text:body.contents[0].parts[0].text, selected});
        return {candidates:[{content:{parts:[{text:'Approved fixture.'}]}}]};
      },
  });
  assert.equal(await vm.runInContext(script+'\nreplyFor(current,config)', context),'Approved fixture.');
  assert.deepEqual(captures,[{text:'Recent conversation (reference only):\n'+
    JSON.stringify([{sender_type:'customer',content:current.text}])+'\nCurrent question:\n'+current.text,selected:'gpt-6-luna'}]);
  context.config.openai_model = 'unapproved';
  await assert.rejects(vm.runInContext('replyFor(current,config)',context),/AI_NOT_CONFIGURED/);
  assert.equal(captures.length,1);
});

async function runJob(text, handover, account = '1316430438228100', modelFailure = null, channel = 'whatsapp') {
  const calls = [];
  const job = { id: 'job', lease: 'lease', conversation_id: 'thread', peer: '12025550123',
    channel, account_id: account, message_type: 'text', text };
  const context = vm.createContext({
    openAiProviderDiagnostic,
    async config() { return {}; },
    async db(name, method, body) {
      if (name === 'rpc/app_live_chat_handover') {
        calls.push(['handover', body.p_human, body.p_job, body.p_lease]);
        return handover;
      }
      if (method === 'PATCH') { calls.push(['pause', body.is_ai_active]); return true; }
      throw Error('Unexpected database operation');
    },
    async dispatch(action, body) {
      calls.push([action, body.code ?? null]);
      if (action === 'claim') return job;
      if (action === 'authorize_ai_send' || action === 'prepare') return false;
      if (action === 'review') return true;
      throw Error('Unexpected worker operation');
    },
    async replyFor() { calls.push(['model']); if (modelFailure) throw modelFailure; return 'ordinary fixture response'; },
  });
  await vm.runInContext(compiled + '\nprocessJob("job")', context);
  return calls;
}

test('explicit bilingual requests reach the legacy handover and its send authorization before generation', async () => {
  for (const text of ['I request a staff member.', 'I would like to speak to a representative.',
    'Please connect me with a human.', 'সৌদি আরবে কাজের তথ্য চাই। একজন প্রতিনিধির সহায়তা চাই।',
    'CASE. I want information about electrician jobs in Saudi Arabia. I choose AL ISLAH and request a staff member. I consent to one Staff Inbox test reply in this chat.',
    'AL ISLAH-এর প্রতিনিধি চাই।', 'স্টাফের সঙ্গে কথা বলতে চাই।']) {
    assert.deepEqual(await runJob(text, { handover: true, reply: 'approved handover fixture' }),
      [['claim', null], ['handover', true, 'job', 'lease'], ['authorize_ai_send', null]]);
  }
  assert.deepEqual(await runJob('I need a representative.', { suppressed: true }),
    [['claim', null], ['handover', true, 'job', 'lease']]);
  assert.deepEqual(await runJob('I request a staff member.', {}),
    [['claim', null], ['handover', true, 'job', 'lease'], ['review', 'HUMAN_REQUESTED']]);
  assert.deepEqual(await runJob('একজন প্রতিনিধির সহায়তা চাই।', { need_phone: true }),
    [['claim', null], ['handover', true, 'job', 'lease'], ['prepare', null]]);
  for (const text of ['human', 'operator', 'কর্মকর্তা', 'মানুষের সাথে কথা বলব']) {
    assert.deepEqual(await runJob(text, {}),
      [['claim', null], ['handover', true, 'job', 'lease'], ['model'], ['prepare', null]], text);
  }
});

test('role mentions, hiring questions, consent alone and negative requests do not force handover', async () => {
  for (const text of ['I do not want a representative.', 'No staff member requested.', 'Do I need a staff member?',
    'They need a staff member.', 'I need a representative position.', 'I want to hire a staff member.',
    'What is a staff member?', 'A staff member can reply.', 'একজন প্রতিনিধির সহায়তা চাই না।',
    'I want a staff member for our team.', 'প্রতিনিধির দায়িত্ব সম্পর্কে জানতে চাই।',
    'প্রতিনিধি চাইতে হবে কি না জানি না।', 'পরীক্ষার জন্য একটি Staff উত্তর পাঠানোর অনুমতি দিচ্ছি।']) {
    assert.deepEqual(await runJob(text, {}),
      [['claim', null], ['handover', false, 'job', 'lease'], ['model'], ['prepare', null]], text);
  }
  assert.deepEqual(await runJob('STOP. I request a staff member.', {}),
    [['claim', null], ['pause', false], ['review', 'CONTACT_STOP_REQUESTED']]);
  assert.deepEqual(await runJob('I request a staff member.', {}, 'another-account'),
    [['claim', null], ['handover', false, 'job', 'lease'], ['model'], ['prepare', null]]);
});

test('legacy worker records the specific provider error on the original job without preparing or sending', async () => {
  const prompt = {systemInstruction:{parts:[{text:'fixture'}]},contents:[{role:'user',parts:[{text:'fixture'}]}]};
  let providerError;
  try {
    await responsesRequest('sk-' + 'test'.repeat(6), prompt, async () =>
      Response.json({error:{code:'credit_balance_exhausted'}}, {status:429}));
  } catch (error) { providerError = error; }
  assert.equal(openAiProviderDiagnostic(providerError), 'AI_CREDIT_BALANCE_EXHAUSTED');
  const calls = await runJob('What are your hours?', {}, '1316430438228100', providerError);
  assert.deepEqual(calls, [['claim', null], ['handover', false, 'job', 'lease'], ['model'], ['review', 'AI_CREDIT_BALANCE_EXHAUSTED']]);
  assert.deepEqual((await runJob('What are your hours?', {}, 'other', providerError)).at(-1), ['review', 'PROCESSING_FAILED']);
});

test('historic UltraMsg jobs go to review before any model or sender selection', async () => {
  const result = await runJob('synthetic', {}, 'fixture', null, 'ultramsg');
  assert.deepEqual(result, [['claim', null], ['review', 'CHANNEL_NOT_SUPPORTED']]);
});
