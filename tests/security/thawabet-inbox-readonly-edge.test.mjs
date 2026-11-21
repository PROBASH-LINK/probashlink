import assert from 'node:assert/strict';
import test from 'node:test';
import {handleThawabetInboxRead} from '../../supabase/functions/company-inbox-readonly/handler.ts';

const central = 'https://qxuxaymcsrjpzjserwzd.supabase.co';
const target = 'https://yuiwevtkskpnadgxshoz.supabase.co';
const subject = '00000000-0000-4000-8000-000000000001';
const conversation = '00000000-0000-4000-8000-000000000002';
const message = '00000000-0000-4000-8000-000000000003';
const env = {
  SUPABASE_URL:target, THAWABET_CENTRAL_PUBLIC_KEY:'central-public-test',
  SUPABASE_PUBLISHABLE_KEYS:JSON.stringify({default:'sb_publishable_destination'}),
  SUPABASE_SECRET_KEYS:JSON.stringify({default:'sb_secret_destination'}),
  COMPANY_WORKSPACE_WRITES_ENABLED:'true', COMPANY_CHAT_INTERNAL_REACTIONS_ENABLED:'true',
};
const member = {company:'thawabet', role:'staff', id:'23', name:'Fixture', username:'test'};
const binding = {company:'thawabet', project_ref:'yuiwevtkskpnadgxshoz', subject, identity_scope:'company',
  company_role:'staff', central_staff:'23', target_staff:'23'};
const request = (query, opts = {}) => new Request(target + '/functions/v1/company-inbox-readonly?' + query,
  {headers:{authorization:'Bearer test-user-session'}, ...opts});

function fixture(overrides = {}) {
  const calls = [];
  const transport = async (input, init) => {
    const url = new URL(input);
    const headers = new Headers(init?.headers);
    const body = init?.body ? JSON.parse(init.body) : undefined;
    assert.equal(url.search, '');
    calls.push({url, body, headers});
    if (url.pathname.endsWith('/thawabet_inbox_readonly')) {
      assert.equal(url.origin, target);
      assert.equal(headers.get('authorization'), null);
      assert.equal(headers.get('apikey'), 'sb_secret_destination');
      assert.equal(init.redirect, 'error');
      assert.equal(init.method, 'POST');
      assert.equal(body.p_arguments.p_auth_user_id, subject);
      assert.deepEqual(Object.keys(body).sort(), ['p_arguments','p_operation']);
      if (body.p_operation === 'company_workspace_overview') return Response.json({company:'thawabet',role:'staff',leads:2,newLeads:1});
      if (overrides.readFailure) return Response.json(overrides.readFailure, {status:403});
      if (body.p_operation === 'company_lead_conversation') {
        assert.deepEqual(body.p_arguments,{p_auth_user_id:subject,p_lead_id:9,p_create:false});
        return Response.json({company:overrides.company ?? 'thawabet',conversationId:null});
      }
      return Response.json({company:'thawabet',conversationId:conversation});
    }
    assert.equal(headers.get('authorization'), 'Bearer test-user-session');
    assert.equal(headers.get('apikey'),url.origin === central ? env.THAWABET_CENTRAL_PUBLIC_KEY : 'sb_publishable_destination');
    if (url.pathname === '/auth/v1/user') return Response.json({id:subject,email_confirmed_at:'verified'});
    if (url.pathname.endsWith('/app_my_thawabet_access')) return Response.json(url.origin === target ? overrides.member ?? member : member);
    if (url.pathname.endsWith('/company_business_binding')) return Response.json(overrides.missingBinding ? null : binding);
    throw Error('Unexpected transport ' + url.pathname);
  };
  return {calls, invoke:req => handleThawabetInboxRead(req, key => env[key], transport)};
}

for (const [query,operation] of [
  ['view=chat-inbox&inbox=all&limit=5','company_chat_inbox_page'],
  ['view=chat&conversation='+conversation, 'company_chat_snapshot'],
  ['view=chat','company_chat_snapshot'],
  ['view=chat-receipts&conversation='+conversation+'&ids='+message, 'company_chat_receipts'],
  ['view=chat-context&conversation='+conversation, 'company_chat_context_extras'],
  ['view=lead-inbox&status=all&page=0', 'company_lead_inbox'],
  ['view=lead-inbox&history=1&id=9', 'company_lead_inbox'],
  ['view=lead-chat&id=9', 'company_lead_conversation'],
]) {
  test(query + ' uses the service-only read-only wrapper after both matching grants', async () => {
    const {invoke,calls} = fixture();
    const response = await invoke(request(query));
    assert.equal(response.status,200);
    assert.equal(calls.filter(call=>call.url.pathname==='/auth/v1/user').length,1);
    assert.equal(calls.filter(call=>call.url.origin===central && call.url.pathname.endsWith('/app_my_thawabet_access')).length,1);
    assert.equal(response.headers.get('cache-control'),'private, no-store');
    const procedures = calls.filter(call => call.url.pathname.endsWith('/thawabet_inbox_readonly')).map(call => call.body.p_operation);
    assert.deepEqual(procedures,['company_workspace_overview',operation]);
    assert.ok(calls.findIndex(call => call.url.pathname.endsWith('/company_business_binding')) <
      calls.findIndex(call => call.url.pathname.endsWith('/thawabet_inbox_readonly')));
    if (query.startsWith('view=lead-chat')) assert.deepEqual(await response.json(),{company:'thawabet',conversationId:null});
  });
}

test('unrelated views, mixed requests, caller-controlled identity and writes stop before transport', async () => {
  for (const [query,method,expected] of [
    ['view=lead-inbox','POST',405],['view=chat','PATCH',405],['view=chat','DELETE',405],
    ['view=chat','OPTIONS',405],['view=chat_read','GET',403],['view=group','GET',403],['action=read','GET',403],
    ['view=chat&action=chat_read','GET',400],['view=chat&module=leads','GET',400],
    ['view=chat&view=chat','GET',400],['view=lead-chat&id=9&p_create=true','GET',400],
    ['view=lead-chat&id=9007199254740992','GET',400],['view=lead-chat','GET',400],['view=chat&id=9','GET',400],
    ['view=lead-inbox&p_auth_user_id='+subject,'GET',400],['view=chat&before_id='+message,'GET',400],
  ]) {
    const {invoke,calls} = fixture();
    const result = await invoke(request(query,{method}));
    assert.equal(result.status,expected,query);
    assert.equal(calls.length,0,query);
  }
});

test('missing binding, another destination or a mismatched native grant prevents all service reads', async () => {
  for (const options of [{missingBinding:true},{member:{...member,id:'24'}},{member:{...member,role:'admin'}}]) {
    const {invoke,calls} = fixture(options);
    assert.equal((await invoke(request('view=lead-inbox'))).status,403);
    assert.ok(calls.every(c=>c.headers.get('apikey')!=='sb_secret_destination'));
  }
  for (const other of [undefined,central,'https://other.supabase.co']) {
    const result = await handleThawabetInboxRead(request('view=chat'), key => key==='SUPABASE_URL'?other:env[key],
      async () => {assert.fail('unexpected transport');});
    assert.equal(result.status,503);
  }
});

test('wrong company on the existing lead link, denial and storage detail errors are withheld', async () => {
  const {invoke} = fixture({company:'srp'});
  assert.equal((await invoke(request('view=lead-chat&id=9'))).status,503);
  const blocked = fixture({readFailure:{code:'42501',message:'private SQL error detail'}});
  const response = await blocked.invoke(request('view=lead-chat&id=9'));
  assert.equal(response.status,403);
  assert.deepEqual(await response.json(),{error:'COMPANY_ACCESS_DENIED'});
});

test('the actual Edge entry rejects the mark-read POST even when workspace writes are enabled', async () => {
  const existing = globalThis.Deno;
  let handler;
  try {
    globalThis.Deno = {serve:callback => {handler = callback;}, env:{get:key=>env[key]}};
    await import('../../supabase/functions/company-inbox-readonly/index.ts');
    assert.equal(typeof handler, 'function');
    const result = await handler(request('view=chat_read', {method:'POST'}));
    assert.equal(result.status,405);
  } finally {
    if (existing === undefined) delete globalThis.Deno;
    else globalThis.Deno = existing;
  }
});
