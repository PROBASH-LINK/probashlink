import assert from 'node:assert/strict';
import test from 'node:test';
import {createRequire} from 'node:module';
import {request} from 'node:http';
import {mkdtemp, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {
  appOrigin,
  hostedOrigin,
  localOrigin,
  relayOrigin,
  connection,
  childEnvironment,
} from '../../scripts/development/config.mjs';
import {createRelay} from '../../scripts/development/relay.mjs';

const {createClient} = createRequire(import.meta.url)('@supabase/supabase-js');
const key = 'sb_publishable_' + 'F'.repeat(32);
const callback = appOrigin + '/auth/callback';
const google = new URL('https://accounts.google.com/o/oauth2/v2/auth');
google.search = new URLSearchParams({
  client_id: 'synthetic.apps.googleusercontent.com',
  state: 'synthetic-state',
  scope: 'email profile',
  redirect_uri: hostedOrigin + '/auth/v1/callback',
  response_type: 'code',
  prompt: 'select_account',
}).toString();
const browserHeaders = {'sec-fetch-mode': 'navigate', 'sec-fetch-dest': 'document', 'sec-fetch-user': '?1'};
const settings = {
  external: {google: true, github: true},
  disable_signup: true,
  private_canary: 'never forward',
};
const token = {
  access_token: 'fixture-session',
  refresh_token: 'fixture-refresh',
  expires_in: 3600,
  token_type: 'bearer',
  user: {id: '00000000-0000-4000-8000-000000000015', identities: []},
  provider_token: 'not-for-local-app',
  provider_refresh_token: 'not-for-local-app',
};

async function fixture(t, config = {}) {
  const state = {location: google.href, settings: {...settings}, calls: []};
  const relay = createRelay(
    {upstream: hostedOrigin, key, googleEnabled: true, ...config},
    async (url, init) => {
      assert.equal(url.origin, config.upstream ?? hostedOrigin);
      assert.equal(init.redirect, 'manual');
      assert.equal(init.headers.get('apikey'), key);
      assert.equal(init.headers.get('cookie'), null);
      assert.equal(init.headers.get('authorization'), null);
      state.calls.push({path: url.pathname, method: init.method, body: init.body});
      if (url.pathname === '/auth/v1/settings') return Response.json(state.settings);
      if (url.pathname === '/auth/v1/authorize')
        return new Response(null, {
          status: 302,
          headers: {location: state.location, 'set-cookie': 'skip=this'},
        });
      if (url.pathname === '/auth/v1/token') return Response.json(token);
      throw Error('Unrecognized fixture request');
    }
  );
  await new Promise((resolve) => relay.listen(0, '127.0.0.1', resolve));
  t.after(async () => {
    relay.closeAllConnections();
    await new Promise((resolve) => relay.close(resolve));
  });
  const send = (path, {headers = {}, method = 'GET', body} = {}) =>
    new Promise((resolve, reject) => {
      const req = request(
        {
          hostname: '127.0.0.1',
          port: relay.address().port,
          path,
          method,
          headers: {host: new URL(relayOrigin).host, ...headers},
        },
        (res) => {
          const chunks = [];
          res.on('data', (c) => chunks.push(c));
          res.on('end', () =>
            resolve(new Response(Buffer.concat(chunks), {status: res.statusCode, headers: res.headers}))
          );
        }
      );
      req.on('error', reject);
      req.end(body);
    });
  return {state, send};
}

function sdk(send, storage) {
  return createClient(relayOrigin, key, {
    auth: {
      storage,
      flowType: 'pkce',
      persistSession: true,
      detectSessionInUrl: false,
      autoRefreshToken: false,
    },
    global: {
      fetch: async (input, init) => {
        const url = new URL(input);
        assert.equal(url.origin, relayOrigin);
        return send(url.pathname + url.search, {
          ...init,
          headers: Object.fromEntries(new Headers(init.headers)),
        });
      },
    },
  });
}
async function initiate(send) {
  const entries = new Map();
  const client = sdk(send, {
    getItem: (k) => entries.get(k) ?? null,
    setItem: (k, v) => entries.set(k, v),
    removeItem: (k) => entries.delete(k),
  });
  const {data, error} = await client.auth.signInWithOAuth({
    provider: 'google',
    options: {redirectTo: callback, queryParams: {prompt: 'select_account'}},
  });
  assert.equal(error, null);
  const url = new URL(data.url);
  assert.equal(url.origin, relayOrigin);
  assert.equal(url.pathname, '/auth/v1/authorize');
  assert.equal(url.searchParams.get('redirect_to'), callback);
  assert.equal(url.searchParams.get('code_challenge_method'), 's256');
  assert.match(url.searchParams.get('code_challenge'), /^[\w-]{43}$/);
  return {client, url};
}
const pathOf = (url) => url.pathname + url.search;
const sdkPost = (body) => ({
  method: 'POST',
  headers: {apikey: key, origin: appOrigin, 'content-type': 'application/json'},
  body: JSON.stringify(body),
});

test('Google rollout and optional precreation policy are read from the normal local configuration and only booleans reach Next', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'local-google-config-'));
  t.after(() => rm(dir, {recursive: true, force: true}));
  await writeFile(
    join(dir, '.env.development.local'),
    `NEXT_PUBLIC_SUPABASE_URL=${hostedOrigin}\nNEXT_PUBLIC_SUPABASE_ANON_KEY=${key}\nGOOGLE_AUTH_ENABLED=true\nGOOGLE_AUTH_REQUIRE_PRECREATED_ACCOUNT=true\nGOOGLE_CLIENT_SECRET=synthetic-never-forward\n`
  );
  const config = connection(dir, {}),
    env = childEnvironment(config.key, dir, {}, config);
  assert.equal(env.GOOGLE_AUTH_ENABLED, 'true');
  assert.equal(env.GOOGLE_AUTH_REQUIRE_PRECREATED_ACCOUNT, 'true');
  assert.equal(env.GOOGLE_CLIENT_SECRET, undefined);
  assert.equal(connection(dir, {GOOGLE_AUTH_ENABLED: 'false'}).googleEnabled, false);
  assert.equal(connection(dir, {UPGRADE_PREVIEW: 'true'}).googleEnabled, false);
});

test('installed SDK starts Google S256, exchanges the matching verifier once, and receives only the Supabase session', async (t) => {
  const {state, send} = await fixture(t, {requirePrecreatedAccount: true});
  const publicSettings = await send('/auth/v1/settings', {headers: {apikey: key}});
  assert.deepEqual(await publicSettings.json(), {external: {google: true}, disable_signup: true});
  const {client, url} = await initiate(send);
  assert.equal(state.calls.length, 1);
  const response = await send(pathOf(url), {
    headers: {...browserHeaders, referer: appOrigin + '/login', cookie: 'do-not-forward=1'},
  });
  assert.equal(response.status, 302);
  assert.equal(response.headers.get('location'), google.href);
  assert.equal(response.headers.get('set-cookie'), null);
  assert.equal(response.headers.get('referrer-policy'), 'no-referrer');
  const result = await client.auth.exchangeCodeForSession('synthetic-auth-code');
  assert.equal(result.error, null);
  assert.equal(result.data.session.access_token, token.access_token);
  assert.equal(result.data.session.provider_token, undefined);
  assert.equal(result.data.session.provider_refresh_token, undefined);
  assert.equal(result.data.user.id, token.user.id);
  const exchange = state.calls.find((c) => c.path === '/auth/v1/token');
  assert.ok(exchange);
  const retry = await send('/auth/v1/token?grant_type=pkce', sdkPost(JSON.parse(exchange.body)));
  assert.equal(retry.status, 403);
  assert.deepEqual(
    state.calls.map((x) => [x.method, x.path]),
    [
      ['GET', '/auth/v1/settings'],
      ['GET', '/auth/v1/settings'],
      ['GET', '/auth/v1/authorize'],
      ['GET', '/auth/v1/settings'],
      ['POST', '/auth/v1/token'],
    ]
  );
});

test('Google policy applies on navigation and exchange, while cross-origin, callbacks, providers, and extra permissions fail closed', async (t) => {
  const {state, send} = await fixture(t, {requirePrecreatedAccount: true});
  const {url} = await initiate(send);
  for (const [key, value] of [
    ['redirect_to', 'https://example.invalid/callback'],
    ['provider', 'github'],
    ['code_challenge_method', 'plain'],
    ['code_challenge', 'too-short'],
    ['prompt', 'consent'],
    ['scopes', 'drive'],
    ['access_type', 'offline'],
  ]) {
    const changed = new URL(url);
    changed.searchParams.set(key, value);
    assert.equal((await send(pathOf(changed), {headers: browserHeaders})).status, 403);
  }
  assert.equal(
    (await send(pathOf(url), {headers: {...browserHeaders, referer: 'https://wrong.invalid/'}})).status,
    403
  );
  assert.equal(
    (await send(pathOf(url), {headers: {...browserHeaders, origin: 'https://wrong.invalid'}})).status,
    403
  );
  assert.equal((await send(pathOf(url))).status, 403);
  assert.equal((await send(pathOf(url) + '&provider=google', {headers: browserHeaders})).status, 403);
  assert.equal(
    (
      await send(
        '/auth/v1/token?grant_type=pkce',
        sdkPost({auth_code: 'code', code_verifier: 'a'.repeat(64)})
      )
    ).status,
    403
  );
  assert.deepEqual(state.calls, []);
  for (const setting of [
    {external: {google: true}, disable_signup: false},
    {external: {google: false}, disable_signup: true},
  ]) {
    state.settings = setting;
    assert.equal((await send(pathOf(url), {headers: browserHeaders})).status, 403);
  }
  state.settings = {external: {google: true}};
  assert.equal((await send(pathOf(url), {headers: browserHeaders})).status, 503);
  state.settings = settings;
  for (const bad of [
    'https://other.invalid/oauth',
    google.href.replace('accounts.google.com', 'accounts.google.com.evil.invalid'),
    google.href.replace('/o/oauth2/v2/auth', '/ServiceLogin'),
    google.href.replace('email+profile', 'email+drive'),
    google.href.replace('qxuxaymcsrjpzjserwzd', 'other'),
  ]) {
    state.location = bad;
    const res = await send(pathOf(url), {headers: browserHeaders});
    assert.equal(res.status, 502);
    assert.equal(res.headers.get('location'), null);
  }
  state.location = google.href;
  const {client, url: valid} = await initiate(send);
  assert.equal((await send(pathOf(valid), {headers: browserHeaders})).status, 302);
  state.settings = {external: {google: true}, disable_signup: false};
  const {error} = await client.auth.exchangeCodeForSession('synthetic-auth-code');
  assert.ok(error);
  assert.equal(state.calls.filter((x) => x.path === '/auth/v1/token').length, 0);
});

test('Google may return to the verified central Auth custom domain only on the central project', async (t) => {
  const {send, state} = await fixture(t);
  const {url} = await initiate(send);
  const location = new URL(google);
  for (const [target, expected] of [
    ['https://api.alislahint.com/auth/v1/callback', 302],
    ['https://api.probashlink.com/auth/v1/callback', 302],
    ['https://api.probashlink.com.example.invalid/auth/v1/callback', 502],
    ['https://api.probashlink.com/auth/v1/callback?next=other', 502],
    ['https://api.alislahint.com/auth/callback', 502],
    ['https://api.alislahint.com.example.invalid/auth/v1/callback', 502],
    ['https://api.alislahint.com/auth/v1/callback?redirect=elsewhere', 502],
  ]) {
    location.searchParams.set('redirect_uri', target);
    state.location = location.href;
    assert.equal((await send(pathOf(url), {headers: browserHeaders})).status, expected);
  }
  const local = await fixture(t, {upstream: localOrigin});
  const start = await initiate(local.send);
  location.searchParams.set('redirect_uri', 'https://api.alislahint.com/auth/v1/callback');
  local.state.location = location.href;
  assert.equal((await local.send(pathOf(start.url), {headers: browserHeaders})).status, 502);
});
