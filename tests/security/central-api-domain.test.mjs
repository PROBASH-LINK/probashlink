import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import test from 'node:test';
import {browserSupabaseEndpoint, centralProjectOrigin, publicAuthConfiguration} from '../../src/lib/security/public-auth-config.ts';

const {createBrowserClient, createServerClient} = createRequire(import.meta.url)('@supabase/ssr');
const site = 'probashlink.com';
const customOrigin = 'https://api.probashlink.com';
const publicKey = 'sb_publishable_' + 'F'.repeat(32);

test('only the Central project on the public website selects the API alias', () => {
  for (const host of [site, 'www.' + site]) {
    assert.equal(browserSupabaseEndpoint(centralProjectOrigin, host).url, customOrigin);
  }
  for (const [origin, host] of [
    [centralProjectOrigin, 'probashlink.com.example.invalid'],
    [centralProjectOrigin, 'unreleased.vercel.app'],
    [centralProjectOrigin, 'localhost:3000'],
    ['https://fixtureproject.supabase.co', site],
    ['http://127.0.0.1:54328', site],
  ]) {
    assert.deepEqual(browserSupabaseEndpoint(origin, host), {url: origin, cookieName: undefined});
  }
  const claims = Buffer.from(JSON.stringify({role: 'anon', ref: 'differentproject'})).toString('base64url');
  assert.throws(() => publicAuthConfiguration({url: customOrigin, anonKey: 'aaa.' + claims + '.bbb'}));
});

test('existing Central cookies survive the browser URL change and Google PKCE uses the same cookie family', async () => {
  const jar = new Map();
  const cookies = {
    getAll: () => Array.from(jar, ([name, value]) => ({name, value})),
    setAll: items => { for (const {name, value} of items) value ? jar.set(name, value) : jar.delete(name); },
  };
  const fixtureId = '00000000-0000-4000-8000-000000000015';
  const fixture = {access_token: 'fixture-token', refresh_token: 'fixture-refresh', token_type: 'bearer', expires_in: 3600, user: {id: fixtureId}};
  const oldBrowser = createBrowserClient(centralProjectOrigin, publicKey, {
    cookies, isSingleton: false,
    global: {fetch: async input => {
      assert.equal(new URL(input).origin, centralProjectOrigin);
      return Response.json(fixture);
    }},
  });
  assert.equal((await oldBrowser.auth.signInWithPassword({email: 'fixture@example.invalid', password: 'fixture'})).error, null);
  const endpoint = browserSupabaseEndpoint(centralProjectOrigin, site);
  assert.ok(jar.has(endpoint.cookieName));
  const browser = createBrowserClient(endpoint.url, publicKey, {cookies, isSingleton: false, cookieOptions: {name: endpoint.cookieName}});
  assert.equal((await browser.auth.getSession()).data.session.access_token, fixture.access_token);
  const {data, error} = await browser.auth.signInWithOAuth({provider: 'google', options: {skipBrowserRedirect: true}});
  assert.equal(error, null);
  assert.equal(new URL(data.url).origin, customOrigin);
  assert.ok(jar.has(endpoint.cookieName + '-code-verifier'));
  const server = createServerClient(centralProjectOrigin, publicKey, {cookies, global: {fetch: async (input, init) => {
    assert.equal(new URL(input).origin, centralProjectOrigin);
    assert.equal(new Headers(init.headers).get('authorization'), 'Bearer ' + fixture.access_token);
    return Response.json(fixture.user);
  }}});
  assert.equal((await server.auth.getUser()).data.user.id, fixtureId);
});

test('stored document aliases become gateway links and only Central can issue the signed redirect', async () => {
  const {parseLegacyDocument, legacyGatewayUrl, validLegacySignedUrl} = await import('../../src/lib/documents/legacy-reference.ts');
  const object = '/tickets/fixture/itinerary.pdf';
  for (const origin of [centralProjectOrigin, customOrigin, 'https://api.alislahint.com']) {
    const ref = parseLegacyDocument(origin + '/storage/v1/object/public' + object);
    assert.equal(legacyGatewayUrl(ref), '/api/legacy-documents?bucket=tickets&name=fixture%2Fitinerary.pdf');
    const signed = origin + '/storage/v1/object/sign' + object + '?token=synthetic';
    assert.equal(validLegacySignedUrl(signed, ref), origin === centralProjectOrigin);
  }
});
