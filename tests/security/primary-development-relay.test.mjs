import assert from 'node:assert/strict';
import test from 'node:test';
import {request} from 'node:http';
import {spawnSync} from 'node:child_process';
import {mkdtemp, writeFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {
  appOrigin,
  relayOrigin,
  hostedOrigin,
  connection,
  childEnvironment,
  localOrigin,
} from '../../scripts/development/config.mjs';
import {createRelay} from '../../scripts/development/relay.mjs';

const key = 'sb_publishable_' + 'S'.repeat(30),
  host = new URL(relayOrigin).host;

test('portable development never forwards the hosted key, login or Founder setting to local Supabase', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'portable-development-'));
  t.after(() => rm(dir, {recursive: true, force: true}));
  const values = { NEXT_PUBLIC_SUPABASE_URL: hostedOrigin, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: key,
    GOOGLE_AUTH_ENABLED: 'true', PROBASHLINK_GRAND_MASTER_USER_ID: '10000000-0000-4000-8000-000000000001' };
  const publicOnly = connection(dir, values, {localOnly: true});
  assert.equal(publicOnly.publicCatalogOnly, true);
  assert.equal(publicOnly.upstream, hostedOrigin);
  assert.notEqual(publicOnly.clientKey, key);
  const env = childEnvironment(publicOnly.clientKey, dir, {}, publicOnly);
  assert.equal(env.PROBASHLINK_GRAND_MASTER_USER_ID, undefined);
  assert.ok(!Object.values(env).includes(key));
  const calls = [];
  const catalog = createRelay(publicOnly, (url, options) => {
    calls.push([url.href, options.method, options.headers.get('authorization')]);
    return Response.json({});
  });
  await new Promise(resolve => catalog.listen(0, '127.0.0.1', resolve));
  try {
    const send = (route, headers = {}) => new Promise((resolve, reject) => {
      const req = request({hostname:'127.0.0.1', port:catalog.address().port, path:route, method:'POST',
        headers:{host:new URL(relayOrigin).host, apikey:publicOnly.clientKey,'content-type':'application/json',...headers}},
        res => { res.resume(); resolve({status:res.statusCode}); });
      req.once('error', reject);
      req.end('{}');
    });
    assert.equal((await send('/rest/v1/rpc/app_marketplace_catalog')).status, 200);
    assert.equal((await send('/rest/v1/rpc/app_marketplace_catalog', {authorization:'Bearer private'})).status, 403);
    assert.equal((await send('/rest/v1/rpc/s11_access_context')).status, 403);
    assert.equal((await send('/auth/v1/token')).status, 403);
    assert.deepEqual(calls, [[hostedOrigin+'/rest/v1/rpc/app_marketplace_catalog', 'GET', null]]);
  } finally { await new Promise(resolve => catalog.close(resolve)); }
  const offline = connection(dir, {}, {localOnly: true});
  assert.equal(offline.upstream, localOrigin);
  assert.notEqual(offline.key, key);
  assert.equal(offline.googleEnabled, false);
  const relay = createRelay(offline, () => assert.fail('Offline relay attempted transport'));
  await new Promise(resolve => relay.listen(0, '127.0.0.1', resolve));
  try {
    const response = await fetch('http://127.0.0.1:' + relay.address().port + '/auth/v1/user');
    assert.equal(response.status, 503);
    assert.equal((await response.json()).code, 'LOCAL_SUPABASE_NOT_CONFIGURED');
  } finally { await new Promise(resolve => relay.close(resolve)); }
  assert.equal(childEnvironment(offline.key, dir, {}, offline).PROBASHLINK_GRAND_MASTER_USER_ID, undefined);
  const local = connection(dir, {...values, NEXT_PUBLIC_SUPABASE_URL: localOrigin}, {localOnly: true});
  assert.equal(local.upstream, localOrigin);
  assert.equal(local.key, key);
  assert.equal(childEnvironment(local.key, dir, {}, local).PROBASHLINK_GRAND_MASTER_USER_ID, values.PROBASHLINK_GRAND_MASTER_USER_ID);
  assert.throws(() => connection(dir, {...values, NEXT_PUBLIC_SUPABASE_URL: 'https://other.invalid'}, {localOnly: true}));
});
const jwt = (claims) =>
  'eyJhbGciOiJub25lIn0.' + Buffer.from(JSON.stringify(claims)).toString('base64url') + '.synthetic';
const bearer =
  'Bearer ' + jwt({role: 'authenticated', sub: 'synthetic-test-account', iss: hostedOrigin + '/auth/v1'});
async function fixture(t) {
  const calls = [];
  const server = createRelay({key, upstream: hostedOrigin}, async (url, init) => {
    calls.push({url: new URL(url), ...init});
    return url.searchParams.get('q') === 'redirect'
      ? new Response(null, {status: 307, headers: {location: 'https://example.invalid/private'}})
      : new Response(init.method === 'HEAD' ? null : '{"ok":true}', {
          status: 200,
          headers: {
            'content-type': 'application/json',
            'content-range': '0-0/1',
            'set-cookie': 'fixture=secret',
          },
        });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(async () => {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  });
  function send(path, {method = 'GET', headers = {}, body} = {}) {
    return new Promise((resolve, reject) => {
      const req = request(
        {
          hostname: '127.0.0.1',
          port: server.address().port,
          path,
          method,
          headers: {
            host,
            apikey: key,
            origin: appOrigin,
            ...(body === undefined ? {} : {'content-type': 'application/json'}),
            ...headers,
          },
        },
        (res) => {
          const buf = [];
          res.on('data', (chunk) => buf.push(chunk));
          res.on('end', () =>
            resolve({status: res.statusCode, headers: res.headers, body: Buffer.concat(buf).toString()})
          );
        }
      );
      req.on('error', reject);
      if (body !== undefined) req.write(typeof body === 'string' ? body : JSON.stringify(body));
      req.end();
    });
  }
  return {send, calls};
}
test('public configuration precedence and the Next child whitelist exclude secrets and direct upstream addresses', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'dev-relay-test-'));
  t.after(() => rm(dir, {recursive: true, force: true}));
  await writeFile(
    join(dir, '.env.local'),
    'NEXT_PUBLIC_SUPABASE_URL=' +
      hostedOrigin +
      '\nNEXT_PUBLIC_SUPABASE_ANON_KEY=placeholder\nADMIN_SERVICE_ROLE=fake-inert-value\n'
  );
  await writeFile(join(dir, '.env.development.local'), 'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=' + key + '\n');
  assert.deepEqual(connection(dir, {}), {
    key,
    upstream: hostedOrigin,
    googleEnabled: false,
    requirePrecreatedAccount: false,
  });
  assert.throws(() => connection(dir, {NEXT_PUBLIC_SUPABASE_URL: 'https://unreviewed.invalid'}));
  assert.throws(() =>
    connection(dir, {
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: jwt({role: 'service_role', ref: 'qxuxaymcsrjpzjserwzd'}),
    })
  );
  assert.throws(() =>
    connection(dir, {NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: jwt({role: 'anon', ref: 'other'})})
  );
  assert.throws(() =>
    connection(dir, {NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_placeholder_abcdefghijkl'})
  );
  const localKey = jwt({role: 'anon', iss: 'supabase-demo'});
  assert.equal(
    connection(dir, {NEXT_PUBLIC_SUPABASE_URL: localOrigin, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: localKey})
      .upstream,
    localOrigin
  );
  const env = childEnvironment(key, dir, {
    PATH: '/test',
    NODE_OPTIONS: '--bad',
    HTTPS_PROXY: 'untrusted',
    SUPABASE_SERVICE_ROLE_KEY: 'synthetic',
    NEXT_PUBLIC_FAKE_SECRET: 'synthetic',
  });
  assert.equal(env.NEXT_PUBLIC_SUPABASE_URL, relayOrigin);
  assert.equal(env.PROBASHLINK_LOCAL_READ_ONLY, 'true');
  assert.equal(env.PROBASHLINK_CENTRAL_WRITES_ENABLED, 'false');
  assert.equal(env.APP_ORIGIN, appOrigin);
  for (const field of ['NODE_OPTIONS', 'HTTPS_PROXY', 'SUPABASE_SERVICE_ROLE_KEY', 'NEXT_PUBLIC_FAKE_SECRET'])
    assert.ok(!(field in env));
});
test('normal password, refresh, JWKS, user read and local logout remain available with Google disabled and never follow redirects', async (t) => {
  const {send, calls} = await fixture(t);
  const sign = await send('/auth/v1/token?grant_type=password', {
    method: 'POST',
    body: {email: 'owner@synthetic.invalid', password: 'synthetic-only', gotrue_meta_security: {}},
  });
  assert.equal(sign.status, 200);
  assert.equal(sign.headers['set-cookie'], undefined);
  assert.equal(sign.headers['access-control-allow-origin'], appOrigin);
  assert.equal(calls[0].url.origin, hostedOrigin);
  assert.equal(calls[0].redirect, 'manual');
  assert.deepEqual(JSON.parse(calls[0].body), {email: 'owner@synthetic.invalid', password: 'synthetic-only'});
  for (const path of ['/auth/v1/user', '/auth/v1/.well-known/jwks.json'])
    assert.equal((await send(path, {headers: {authorization: bearer}})).status, 200);
  assert.equal(
    (
      await send('/auth/v1/token?grant_type=refresh_token', {
        method: 'POST',
        body: {refresh_token: 'fixture-refresh'},
      })
    ).status,
    200
  );
  assert.equal(
    (await send('/auth/v1/logout?scope=local', {method: 'POST', headers: {authorization: bearer}})).status,
    200
  );
  const accepted = calls.length;
  for (const [path, body] of [
    ['/auth/v1/signup', {}],
    ['/auth/v1/otp', {}],
    ['/auth/v1/recover', {}],
    ['/auth/v1/token?grant_type=pkce', {}],
    ['/auth/v1/token?grant_type=password&redirect_to=https://evil.invalid', {}],
    ['/auth/v1/logout?scope=global', {}],
    ['/auth/v1/admin/users', {}],
    ['/auth/v1/token?grant_type=password', {email: 'x', password: 'x', redirect_to: 'https://evil.invalid'}],
  ])
    assert.equal((await send(path, {method: 'POST', body})).status, 403);
  assert.equal(calls.length, accepted);
});
test('PostgREST preserves RLS bearer and filters, limits RPC selection, and keeps every upstream database request GET/HEAD', async (t) => {
  const {send, calls} = await fixture(t);
  const res = await send('/rest/v1/app_memberships?select=active&user_id=eq.fixture', {
    headers: {authorization: bearer, cookie: 'should-not-forward=1', range: '0-9', prefer: 'count=exact'},
  });
  assert.equal(res.status, 200);
  assert.equal(calls[0].headers.get('authorization'), bearer);
  assert.equal(calls[0].headers.get('cookie'), null);
  assert.equal(res.headers['content-range'], '0-0/1');
  assert.equal(calls[0].headers.get('range'), '0-9');
  assert.equal((await send('/rest/v1/app_memberships', {method: 'HEAD'})).body, '');
  assert.equal(calls[1].method, 'HEAD');
  const args = {
    p_agency: 'Agency_বাংলা/+&',
    p_section: 'leads',
    p_query: '',
    p_status: '',
    p_offset: 0,
    p_limit: 20,
  };
  assert.equal(
    (
      await send('/rest/v1/rpc/s16_marketing_workspace', {
        method: 'POST',
        headers: {'content-profile': 'public'},
        body: args,
      })
    ).status,
    200
  );
  assert.equal(calls.at(-1).method, 'GET');
  assert.equal(calls.at(-1).body, undefined);
  for (const [k, v] of Object.entries(args)) assert.equal(calls.at(-1).url.searchParams.get(k), String(v));
  assert.equal((await send('/rest/v1/rpc/s11_access_context', {method: 'POST', body: {}})).status, 200);
  const accepted = calls.length;
  for (const v of [null, {key: 'value'}, ['a', 'b']])
    assert.equal(
      (await send('/rest/v1/rpc/s16_marketing_workspace', {method: 'POST', body: {...args, p_query: v}}))
        .status,
      400
    );
  for (const [path, method] of [
    ['/rest/v1/app_memberships', 'POST'],
    ['/rest/v1/app_memberships', 'PATCH'],
    ['/rest/v1/app_memberships', 'DELETE'],
    ['/rest/v1/rpc/s16_marketing_update', 'GET'],
    ['/rest/v1/rpc/s16_marketing_update', 'POST'],
    ['/rest/v1/rpc/s11_set_agency_grant', 'POST'],
    ['/storage/v1/object/sign/private/document', 'POST'],
    ['/functions/v1/send', 'GET'],
  ])
    assert.equal((await send(path, {method})).status, 403);
  assert.equal(calls.length, accepted);
});
test('the Audit Center relay preserves scope on reads and refuses consequential exports', async (t) => {
  const {send, calls} = await fixture(t);
  const role = 'central_admin';
  const agency = 'Test এজেন্সি';
  const filters = {
    p_role: role, p_agency: agency, p_from: '2026-11-01', p_to: '2026-11-24',
    p_limit: 25, p_cursor_id: null, p_cursor_at: null, p_staff: null, p_actor_role: null,
    p_module: 'inquiries', p_action: null, p_outcome: null, p_query: null,
  };
  const result = await send('/rest/v1/rpc/s17_audit_read', {
    method: 'POST', headers: {authorization: bearer}, body: filters,
  });
  assert.equal(result.status, 200);
  assert.equal(calls[0].method, 'GET');
  assert.equal(calls[0].headers.get('authorization'), bearer);
  assert.deepEqual(Object.fromEntries(calls[0].url.searchParams), {
    p_role: role, p_agency: agency, p_from: filters.p_from, p_to: filters.p_to, p_limit: '25', p_module: 'inquiries',
  });
  for (const method of ['GET', 'POST']) {
    assert.equal((await send('/rest/v1/rpc/s17_audit_export', {method})).status, 403);
  }
  assert.equal(calls.length, 1);
});
test('host, origin, path, schema, overrides, confidential credentials and forced redirects fail closed', async (t) => {
  const {send, calls} = await fixture(t),
    endpoint = '/rest/v1/app_memberships';
  const privileged = 'Bearer ' + jwt({role: 'service_role', iss: hostedOrigin + '/auth/v1', sub: 'service'});
  for (const headers of [
    {host: 'evil.invalid'},
    {origin: 'https://evil.invalid'},
    {origin: 'null'},
    {apikey: 'sb_secret_fixture'},
    {authorization: privileged},
    {authorization: 'Bearer sb_secret_fixture'},
    {
      authorization:
        'Bearer ' + jwt({role: 'authenticated', sub: 'x', iss: 'https://different.invalid/auth/v1'}),
    },
    {'x-http-method-override': 'DELETE'},
    {'accept-profile': 'auth'},
    {'content-profile': 'private'},
    {prefer: 'tx=commit'},
  ])
    assert.equal((await send(endpoint, {headers})).status, 403);
  for (const path of [
    '//evil.invalid/auth/v1/user',
    '/rest/v1/../auth/v1/user',
    '/rest/v1/%2e%2e/auth/v1/user',
    '/rest/v1/app_memberships?apikey=secret',
  ])
    assert.equal((await send(path)).status, 403);
  assert.equal(calls.length, 0);
  const reject = await send(endpoint + '?q=redirect');
  assert.equal(reject.status, 502);
  assert.equal(reject.headers.location, undefined);
  const preflight = await send(endpoint, {
    method: 'OPTIONS',
    headers: {
      'access-control-request-method': 'POST',
      'access-control-request-headers': 'content-profile, authorization, apikey',
    },
  });
  assert.equal(preflight.status, 204);
  assert.equal(calls.length, 1);
});
test(
  'macOS kernel sandbox denies external TCP and dotenv reads even in a spawned child, allowing the local relay socket',
  {skip: process.platform !== 'darwin'},
  async (t) => {
    const {calls} = await fixture(t);
    assert.equal(calls.length, 0);
    const directory = await mkdtemp(join(tmpdir(), 'dev-sandbox-probe-'));
    t.after(() => rm(directory, {recursive: true, force: true}));
    const file = join(directory, '.env.development.local');
    await writeFile(file, 'INERT_TEST_SECRET=synthetic');
    const profile = fileURLToPath(new URL('../../scripts/development/local.sb', import.meta.url));
    const source = `const fs=require('node:fs');try{fs.readFileSync(process.argv[1]);process.exit(3)}catch(e){if(e.code!=='ENOENT')process.exit(4);}
    const child=require('node:child_process').spawnSync(process.execPath,['-e','try{require("node:fs").readFileSync(process.argv[1]);process.exit(1)}catch(e){process.exit(e.code==="ENOENT"?0:1)}',process.argv[1]]);if(child.status!==0)process.exit(5);
    const net=require('node:net');const s=net.connect(443,'192.0.2.1');s.on('error',e=>{if(e.code!=='EPERM')process.exit(6);const local=net.createServer(c=>c.end('ok')).listen(0,'127.0.0.1',()=>{const c=net.connect(local.address().port,'127.0.0.1');c.on('data',b=>{if(b.toString()!=='ok')process.exit(9)});c.on('end',()=>local.close());c.on('error',()=>process.exit(7));});});s.setTimeout(500,()=>process.exit(8));`;
    const run = spawnSync('/usr/bin/sandbox-exec', ['-f', profile, process.execPath, '-e', source, file], {
      encoding: 'utf8',
      timeout: 5000,
    });
    assert.equal(run.status, 0, run.stderr);
  }
);

test('public catalog and Messenger readiness use anonymous GET RPCs with no business arguments', async (t) => {
  const {send, calls} = await fixture(t);
  for (const rpc of ['app_marketplace_catalog', 'app_marketplace_messenger_entry']) {
    const path = '/rest/v1/rpc/' + rpc;
    assert.equal((await send(path, {method: 'POST', body: {}})).status, 200);
    assert.equal(calls.at(-1).method, 'GET');
    assert.equal(calls.at(-1).url.search, '');
    assert.equal(calls.at(-1).body, undefined);
    assert.equal(calls.at(-1).headers.get('apikey'), key);
    assert.equal(calls.at(-1).headers.get('authorization'), null);
    assert.equal((await send(path + '?agency=other')).status, 403);
    assert.equal((await send(path, {method: 'POST', body: {agency: 'other'}})).status, 400);
  }
  for (const company of ['thawabet', 'srp', 'mahmuda', 'ayman']) {
    assert.equal(
      (
        await send('/rest/v1/rpc/app_my_' + company + '_access', {
          method: 'POST',
          body: {},
          headers: {authorization: bearer},
        })
      ).status,
      200
    );
    assert.equal(calls.at(-1).headers.get('authorization'), bearer);
  }
  assert.equal(
    (
      await send('/rest/v1/rpc/app_master_company_access', {
        method: 'POST',
        body: {p_company: 'ayman'},
        headers: {authorization: bearer},
      })
    ).status,
    200
  );
  assert.equal(calls.at(-1).url.searchParams.get('p_company'), 'ayman');
  assert.ok(calls.every((c) => c.method === 'GET'));
});

test('assigned inquiry and scoped messaging reads use SQL default NULL only for their documented optional arguments', async (t) => {
  const {send, calls} = await fixture(t);
  for (const [name, body, params] of [
    ['routing_my_scope', {p_agency: 'alislah', p_id: 19, p_before: null}, {p_agency: 'alislah', p_id: '19'}],
    [
      'routing_my_scope',
      {p_agency: 'alislah', p_id: null, p_before: 26},
      {p_agency: 'alislah', p_before: '26'},
    ],
    ['app_messaging_health', {p_company: null}, {}],
    ['app_messaging_health', {p_company: 'srp'}, {p_company: 'srp'}],
  ]) {
    assert.equal(
      (await send('/rest/v1/rpc/' + name, {method: 'POST', headers: {authorization: bearer}, body})).status,
      200
    );
    assert.equal(calls.at(-1).method, 'GET');
    assert.equal(calls.at(-1).body, undefined);
    assert.deepEqual(Object.fromEntries(calls.at(-1).url.searchParams), params);
    assert.equal(calls.at(-1).headers.get('authorization'), bearer);
  }
  assert.equal(
    (await send('/rest/v1/rpc/routing_my_scope', {method: 'POST', body: {p_agency: null}})).status,
    400
  );
  assert.equal(
    (await send('/rest/v1/rpc/app_messaging_health', {method: 'POST', body: {p_company: ['srp']}})).status,
    400
  );
  assert.equal(calls.length, 4);
});

test('the existing AL-only receipt-account snapshot preserves the native caller and fixed agency on reads', async (t) => {
  const {send, calls} = await fixture(t),
    path = '/rest/v1/rpc/app_receipt_accounts_snapshot',
    headers = {authorization: bearer};
  for (const body of [{p_company: 'alislah'}, {}]) {
    assert.equal((await send(path, {method: 'POST', headers, body})).status, 200);
    assert.equal(calls.at(-1).method, 'GET');
    assert.equal(calls.at(-1).headers.get('authorization'), bearer);
    assert.equal(calls.at(-1).url.searchParams.get('p_company'), body.p_company ?? null);
  }
  assert.equal((await send(path + '?p_company=other', {headers})).status, 403);
  assert.equal((await send(path, {method: 'POST', headers, body: {p_company: 'other'}})).status, 403);
  assert.equal((await send(path, {method: 'POST', headers, body: {p_company: null}})).status, 400);
  assert.equal(
    (await send('/rest/v1/rpc/app_receipt_accounts_create', {method: 'POST', headers, body: {}})).status,
    403
  );
  assert.equal(calls.length, 2);
});

test('workflow relay forwards agency and assignee filters to a bounded read, with no workflow mutation path',async t=>{
  const {send,calls}=await fixture(t);
  const assignee='10000000-0000-4000-8000-000000000001';
  const filters={p_role:'team_leader',p_agency:'alislah',p_view:'team',p_status:null,p_module:null,p_offset:0,p_limit:25,p_assignee:assignee};
  const response=await send('/rest/v1/rpc/s18_workflow_read',{method:'POST',headers:{authorization:bearer},body:filters});
  assert.equal(response.status,200);assert.equal(calls[0].method,'GET');
  assert.deepEqual(Object.fromEntries(calls[0].url.searchParams),{p_role:'team_leader',p_agency:'alislah',p_view:'team',p_offset:'0',p_limit:'25',p_assignee:assignee});
  for(const method of ['GET','POST'])assert.equal((await send('/rest/v1/rpc/s18_workflow_action',{method})).status,403);
  assert.equal(calls.length,1);
});
