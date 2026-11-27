import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import {publicAuthConfiguration} from '../../src/lib/security/public-auth-config.ts';
import {googleLoginRollout, googleProviderReady, passwordSignInError, oauthCallbackCode} from '../../src/lib/security/google-login.ts';
import {ownerPilotOrigin, ownerPilotEmail, validPilotConfig} from '../../src/lib/security/owner-pilot.ts';

const url = 'https://fixtureproject.supabase.co';
const publishableKey = 'sb_publishable_0123456789abcdefghijklmnopqrstuv';
const anon = claims => `${Buffer.from('{"alg":"HS256","typ":"JWT"}').toString('base64url')}.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.fixture_signature`;

function serverModule(relativePath, dependencies, globals = {}) {
  const source = readFileSync(new URL(relativePath, import.meta.url), 'utf8');
  const compiled = ts.transpileModule(source, {compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022}}).outputText;
  const sandboxModule = {exports: {}};
  vm.runInNewContext(compiled, {
    exports: sandboxModule.exports, module: sandboxModule,
    require(name) {
      assert.ok(Object.hasOwn(dependencies, name), `Unexpected dependency: ${name}`);
      return dependencies[name];
    },
    ...globals,
  }, {filename: relativePath});
  return sandboxModule.exports;
}

function whatsappFixture(env, config = {url, key: publishableKey, preview: false}) {
  const outbound = [];
  const globals = {process: {env}, Response, URL, AbortSignal, fetch: async (target, options) => {
    outbound.push({target, options});
    return Response.json({success: true});
  }};
  const gate = serverModule('../../src/lib/security/whatsapp-login.ts', {'server-only': {}}, globals);
  const dependencies = {
    '@/lib/security/whatsapp-login': gate,
    '@/lib/security/auth-config': {authConfiguration: async () => config},
    '@/lib/security/http': {privateHeaders: {}, readJson: request => request.json()},
    '@/lib/security/public-auth-config': {browserSupabaseEndpoint: () => ({})},
    '@/lib/security/google-provider': {googleSignInAvailable: async () => true},
    '@/lib/security/workspace-origin': {workspaceSameOrigin: request => request.headers.get('origin') === new URL(request.url).origin},
    '@/lib/phone': {normalizePhone: phone => phone.replace(/\D/g, '')},
    '@/lib/operations/meta-login': {},
    '@/lib/security/auth-hook-signature': {},
    '@/lib/security/otp-diagnostics': {},
    '@/lib/security/preview-reader': {},
    '@/lib/security/access': {
      requirePermission: async permission => { assert.equal(permission, 'portal.management'); return {}; },
      AccessError: class extends Error {constructor(status, code) {super(code); this.status = status;}},
      accessFailure: error => Response.json({error: error.message}, {status: error.status || 500}),
    },
  };
  const route = name => serverModule(`../../src/app/api/auth/${name}/route.ts`, dependencies, globals);
  const provider = serverModule('../../src/lib/operations/meta-login.ts', {'server-only': {}, '../security/whatsapp-login': gate,
    '@supabase/supabase-js': {}, '@/lib/phone': dependencies['@/lib/phone'], './joining-templates': {}}, globals);
  return {route, provider, gate, outbound};
}

const metaOtpEnv = {
  WHATSAPP_AUTH_ENABLED: 'true', WHATSAPP_AUTH_PROVIDER: 'meta', WHATSAPP_BUSINESS_ACCOUNT_ID: '123456',
  WHATSAPP_PHONE_NUMBER_ID: '654321', WHATSAPP_ACCESS_TOKEN: 'fixture', SUPABASE_SEND_SMS_HOOK_SECRET: 'fixture',
  SUPABASE_SERVICE_ROLE_KEY: 'fixture',
};

function otpRequest(path, origin = 'https://fixture.invalid') {
  return new Request('https://fixture.invalid/api/auth/' + path, {method: 'POST', headers: {origin, 'Content-Type': 'application/json'},
    body: JSON.stringify({phone: '+8801700000000'})});
}

test('disabled, incomplete and legacy configurations stop every web OTP dispatch before external work', async () => {
  for (const override of [
    {WHATSAPP_AUTH_ENABLED: 'false'}, {WHATSAPP_AUTH_ENABLED: undefined}, {WHATSAPP_AUTH_PROVIDER: 'ultramsg'},
    {WHATSAPP_AUTH_PROVIDER: 'ultramsg-postgres'}, {WHATSAPP_AUTH_PROVIDER: 'unexpected'},
    {SUPABASE_SEND_SMS_HOOK_SECRET: ''}, {WHATSAPP_BUSINESS_ACCOUNT_ID: ''},
  ]) {
    const {route, provider, outbound} = whatsappFixture({...metaOtpEnv, ...override});
    const configuration = await (await route('config').GET(new Request('https://fixture.invalid/api/auth/config'))).json();
    assert.equal(configuration.whatsappLogin, false);
    assert.equal(configuration.googleLogin, true);
    assert.equal((await route('staff-otp').POST(otpRequest('staff-otp'))).status, 503);
    assert.equal((await route('whatsapp-hook').POST(otpRequest('whatsapp-hook'))).status, 503);
    const enrollment = await route('whatsapp-enrollment').POST(otpRequest('whatsapp-enrollment'));
    assert.equal(enrollment.status, 503);
    assert.equal((await enrollment.json()).error, 'WHATSAPP_AUTH_NOT_READY');
    await assert.rejects(provider.deliverLoginCode('8801700000000','123456'), /META_AUTH_NOT_CONFIGURED/);
    assert.deepEqual(outbound, []);
  }
});

test('eligible web OTP requests keep their existing origin and request-only transport', async () => {
  const {route, outbound} = whatsappFixture(metaOtpEnv);
  const {POST} = route('staff-otp');
  assert.equal((await POST(otpRequest('staff-otp', 'https://different.invalid'))).status, 403);
  assert.deepEqual(outbound, []);
  assert.equal((await POST(otpRequest('staff-otp'))).status, 200);
  assert.equal(outbound.length, 1);
  assert.equal(outbound[0].target, url + '/functions/v1/ai-channel/staff-otp');
  assert.deepEqual(JSON.parse(outbound[0].options.body), {phone: '8801700000000'});
  for (const retired of ['request-code', 'verify-code']) assert.equal((await route(retired).POST(otpRequest(retired))).status, 410);
});

test('isolated development requires the validated owner preview opt-in and honors a disabled channel', () => {
  const config = {preview: true, whatsappLoginReady: true};
  const env = {NODE_ENV: 'development', APP_ENV: 'isolated'};
  const {gate} = whatsappFixture(env, config);
  assert.equal(gate.whatsappLoginAvailable(config), true);
  assert.equal(gate.whatsappLoginAvailable({...config, whatsappLoginReady: false}), false);
  assert.equal(gate.whatsappLoginAvailable({preview: false}), false);
  assert.equal(whatsappFixture({...env, WHATSAPP_AUTH_ENABLED: 'false'}).gate.whatsappLoginAvailable(config), false);
  assert.equal(whatsappFixture({...env, WHATSAPP_AUTH_PROVIDER: 'ultramsg'}).gate.whatsappLoginAvailable(config), false);
});

test('public configuration accepts a publishable key and prefers it to a legacy key', () => {
  assert.deepEqual(publicAuthConfiguration({url: `${url}/`, publishableKey, anonKey: 'obsolete'}), {url, key: publishableKey});
});

test('legacy anon key must belong to the configured hosted project', () => {
  const key = anon({role: 'anon', ref: 'fixtureproject'});
  assert.deepEqual(publicAuthConfiguration({url, anonKey: key}), {url, key});
  assert.throws(() => publicAuthConfiguration({url, anonKey: anon({role: 'anon', ref: 'anotherproject'})}), /AUTH_NOT_CONFIGURED/);
  assert.throws(() => publicAuthConfiguration({url, anonKey: anon({role: 'anon'})}), /AUTH_NOT_CONFIGURED/);
});

test('public configuration rejects missing, placeholder, malformed and privileged keys', () => {
  for (const key of [undefined, '', 'YOUR_SUPABASE_ANON_KEY_HERE', 'sb_publishable_YOUR_PUBLIC_KEY_HERE',
    'sb_publishable_short', 'sb_secret_0123456789abcdefghijklmnopqrstuv',
    anon({role: 'service_role', ref: 'fixtureproject'}), anon({role: 'authenticated', ref: 'fixtureproject'}),
    'invalid.jwt.value', 'a.b.c.d']) {
    assert.throws(() => publicAuthConfiguration({url, anonKey: key}), /AUTH_NOT_CONFIGURED/);
  }
});

test('public configuration rejects unsafe URLs and normalizes only an origin', () => {
  for (const invalid of ['', 'not-a-url', 'http://fixtureproject.supabase.co', `${url}/auth/v1`, `${url}?x=1`, `${url}#fragment`, 'https://user:pass@example.com']) {
    assert.throws(() => publicAuthConfiguration({url: invalid, publishableKey}), /AUTH_NOT_CONFIGURED/);
  }
  assert.equal(publicAuthConfiguration({url: 'http://localhost:54321', anonKey: anon({role: 'anon'})}).url, 'http://localhost:54321');
});

test('server auth configuration preserves the separate isolated owner Auth transport', async () => {
  let reads = 0;
  const env = {NODE_ENV: 'development', APP_ENV: 'isolated', OWNER_AUTH_CONFIG: '/fixture/owner.json',
    NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:54329', NEXT_PUBLIC_SUPABASE_ANON_KEY: 'isolated-data-placeholder'};
  const {authConfiguration, configuredIdentityAllowed} = serverModule('../../src/lib/security/auth-config.ts', {
    'server-only': {},
    'node:fs/promises': {readFile: async path => {assert.equal(path, '/fixture/owner.json'); reads++; return JSON.stringify({publishableKey});}},
    'next/headers': {headers: async () => ({get: () => '127.0.0.1:3385'})},
    './owner-pilot': {ownerPilotOrigin, ownerPilotEmail, validPilotConfig},
    './public-auth-config': {publicAuthConfiguration},
  }, {process: {env}});
  const config = await authConfiguration();
  assert.equal(config.preview, true);
  assert.equal(config.url, ownerPilotOrigin);
  assert.equal(config.key, publishableKey);
  assert.equal(config.cookieName, 'alislah-preview-3385-auth');
  assert.equal(await configuredIdentityAllowed({email: 'unapproved@example.invalid', email_confirmed_at: 'fixture'}), false);
  assert.equal(await configuredIdentityAllowed({email: ownerPilotEmail, email_confirmed_at: 'fixture'}), true);
  assert.equal(reads, 3);
});

test('normal localhost auth rejects the original placeholder instead of returning it to a browser', async () => {
  const env = {NODE_ENV: 'development', NEXT_PUBLIC_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_ANON_KEY: 'YOUR_SUPABASE_ANON_KEY_HERE'};
  const {authConfiguration} = serverModule('../../src/lib/security/auth-config.ts', {
    'server-only': {}, 'node:fs/promises': {},
    'next/headers': {headers: async () => ({get: () => 'localhost:3000'})},
    './owner-pilot': {ownerPilotOrigin, ownerPilotEmail, validPilotConfig},
    './public-auth-config': {publicAuthConfiguration},
  }, {process: {env}});
  await assert.rejects(authConfiguration(), /AUTH_NOT_CONFIGURED/);
  env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = publishableKey;
  const config = await authConfiguration();
  assert.equal(config.preview, false);
  assert.equal(config.key, publishableKey);
  assert.equal(config.organizationCookie, 'organization_id');
});

test('only explicit provider credential errors are shown as an incorrect password', () => {
  assert.equal(passwordSignInError({status: 400, code: 'invalid_credentials'}), 'INVALID_LOGIN');
  assert.equal(passwordSignInError({status: 401, code: 'invalid_credentials'}), 'INVALID_LOGIN');
  for (const error of [{status: 401}, {status: 401, code: 'invalid_api_key'}, {status: 400, code: 'email_not_confirmed'},
    {name: 'AuthRetryableFetchError', status: 0}, {name: 'TypeError'}, {status: 429}, {status: 503},
    {status: 503, code: 'invalid_credentials'}]) {
    assert.equal(passwordSignInError(error), 'AUTH_UNAVAILABLE');
  }
});

test('Google can require precreated provider identities separately from workspace approval', () => {
  assert.equal(googleProviderReady({external: {google: true}, disable_signup: true}, true), true);
  for (const settings of [null, {}, {external: {google: true}}, {external: {google: true}, disable_signup: false},
    {external: {google: false}, disable_signup: true}]) {
    assert.equal(googleProviderReady(settings, true), false);
  }
  assert.equal(googleProviderReady({external: {google: true}, disable_signup: false}, false), true);
});

test('open provider signup does not disable Google when application invitations are required', async () => {
  const env = {NODE_ENV: 'development', GOOGLE_AUTH_ENABLED: 'true', GOOGLE_AUTH_REQUIRE_INVITATION: 'true'};
  const {googleSignInAvailable} = serverModule('../../src/lib/security/google-provider.ts', {
    'server-only': {}, './google-login': {googleLoginRollout, googleProviderReady},
  }, {process: {env}, AbortSignal, fetch: async () => ({ok: true, json: async () => ({external: {google: true}, disable_signup: false})})});
  const config = {url, key: publishableKey, preview: false};
  assert.equal(await googleSignInAvailable(config), true);
  env.GOOGLE_AUTH_REQUIRE_PRECREATED_ACCOUNT = 'true';
  assert.equal(await googleSignInAvailable(config), false);
  env.GOOGLE_AUTH_ENABLED = 'false';
  assert.equal(await googleSignInAvailable(config), false);
});

test('Google rollout does not enable isolated previews or bypass the existing opt-in', () => {
  assert.equal(googleLoginRollout({GOOGLE_AUTH_ENABLED: 'true'}, false), true);
  assert.equal(googleLoginRollout({}, false), false);
  assert.equal(googleLoginRollout({GOOGLE_AUTH_ENABLED: 'true'}, true), false);
  assert.equal(googleLoginRollout({GOOGLE_AUTH_ENABLED: 'true', APP_ENV: 'isolated'}, false), false);
  assert.equal(googleLoginRollout({GOOGLE_AUTH_ENABLED: 'true', UPGRADE_PREVIEW: 'true'}, false), false);
});

test('OAuth callback rejects provider errors, duplicate codes and malformed codes', () => {
  assert.equal(oauthCallbackCode('http://localhost:3000/auth/callback?code=valid-code'), 'valid-code');
  for (const query of ['', '?error=access_denied&code=one', '?code=one&code=two', '?code=', '?code=a%20b', '?code=%00', `?code=${'a'.repeat(2049)}`]) {
    assert.equal(oauthCallbackCode(`http://localhost:3000/auth/callback${query}`), null);
  }
});

function googleCallbackFixture(options = {}) {
  const {authenticationFailureStatus}=serverModule('../../src/lib/security/access.ts', {
    'server-only':{},'next/headers':{},'@/utils/supabase/server':{},'./policy':{},'./auth-config':{},'./workspace-origin':{},'./onboarding':{},
  });
  const email = 'approved@example.invalid';
  const user = options.user ?? {id: 'fixture-user', email, email_confirmed_at: 'fixture-confirmed',
    identities: [{provider: 'google', identity_data: {email, email_verified: true}}],
    user_metadata: {role: 'Admin', master: true}};
  const approved = {organization_id: 'fixture-organization', portal: 'management', permissions: ['portal.management'], verified_at: 'fixture-approved'};
  const memberships = options.memberships ?? [approved];
  const calls = {created: 0, exchanged: 0, signOut: [], queries: [], rpc: [], expired: []};
  const authName = 'sb-fixtureproject-auth-token';
  const jar = {
    getAll: () => [authName, `${authName}.0`, `${authName}.1`, `${authName}-code-verifier`, 'organization_id', 'unrelated-preference', 'sb-anotherproject-auth-token'].map(name => ({name, value: 'fixture'})),
    set: (name, value, cookieOptions) => {assert.equal(value, ''); assert.equal(cookieOptions.maxAge, 0); calls.expired.push(name);},
  };
  const client = {
    auth: {
      exchangeCodeForSession: async code => {calls.exchanged++; assert.equal(code, 'fixture-code'); return {error: options.exchangeError ?? null};},
      getUser: async () => ({data: {user}, error: options.userError ?? null}),
      signOut: async input => {calls.signOut.push(input.scope); if(options.signOutThrows)throw Error('fixture-provider-outage');return {error: options.signOutError ?? null};},
    },
    from: table => {
      assert.ok(['app_memberships', 'app_organizations'].includes(table));
      const filters = [];
      const response = async () => {
        calls.queries.push({table, filters});
        assert.ok(filters.some(([field, value]) => field === 'active' && value === true));
        if (table === 'app_memberships') {
          assert.ok(filters.some(([field, value]) => field === 'user_id' && value === user.id));
          if(options.membershipThrows)throw Error('fixture-read-failed');
          return {data: memberships, error: options.membershipError ?? null};
        }
        assert.ok(filters.some(([field, value]) => field === 'id' && value === 'fixture-organization'));
        return {data: options.organizationMissing ? null : {id: 'fixture-organization'}, error: options.organizationError ?? null};
      };
      const builder = {select: () => builder, eq: (field, value) => {filters.push([field, value]);return builder;},
        maybeSingle: response, then: (resolve, reject) => response().then(resolve, reject)};
      return builder;
    },
    rpc: async name => {assert.equal(name, 'app_my_isolated_company_access');calls.rpc.push(name);return {data: options.company ?? null, error: options.companyError ?? null};},
  };
  const {GET} = serverModule('../../src/app/auth/callback/route.ts', {
    '@/lib/access-control/server': {readAccessChoices: async () => options.accessChoices ?? [],
      isMarketingAssignment: choice => choice.role === 'marketing_staff' && !!choice.agencyId && choice.permissions.includes('marketing.dashboard.view'),
      isStaffAssignment: choice => ['finance_staff','operations_staff','team_leader'].includes(choice.role) && !!choice.agencyId,
      hasPendingAgencyInvitation: async () => options.recipient === true},
    '@/lib/security/access': {AccessError: class extends Error {}},
    '@/utils/supabase/server': {createServerSupabase: async () => {calls.created++; return client;}},
    '@/lib/security/auth-config': {authConfiguration: async () => ({url, key: publishableKey, preview: false, organizationCookie: 'organization_id'})},
    '@/lib/security/access': {authenticationFailureStatus},
    '@/lib/security/grand-master': {isConfiguredGrandMaster: id => id === options.founderId},
    '@/lib/security/google-provider': {googleSignInAvailable: async () => options.providerReady !== false},
    '@/lib/security/google-login': {oauthCallbackCode},
    '@/lib/companies/catalog': {isIsolatedCompanyId: value => ['thawabet', 'srp', 'mahmuda', 'ayman'].includes(value)},
    '@/lib/lead-routing/communication-mode': {centralCommunicationEnabled:()=>options.central===true},
    '@/lib/companies/marketplace-membership': {myMarketplaceAgencies:async()=>options.marketplace??[]},
    'next/headers': {cookies: async () => jar},
  }, {URL, Response, process: {env: {NODE_ENV: 'development', GOOGLE_AUTH_REQUIRE_INVITATION: 'false'}}});
  return {GET, calls, approved, authName};
}

const callbackRequest = () => new Request('http://localhost:3000/auth/callback?code=fixture-code&next=https://untrusted.invalid');

test('a verified pending recipient can sign in to finish their invitation', async () => {
  const {GET,calls}=googleCallbackFixture({memberships:[],recipient:true,companyError:{code:'42501'}});
  assert.equal((await GET(callbackRequest())).headers.get('location'),'/login');
  assert.deepEqual(calls.signOut,[]);
});

test('Google sign-in accepts Marketing only with explicit dashboard admission in an assigned agency', async () => {
  const {GET,calls}=googleCallbackFixture({memberships:[],accessChoices:[
    {role:'marketing_staff',agencyId:'north',permissions:['marketing.dashboard.view']},
  ]});
  assert.equal((await GET(callbackRequest())).headers.get('location'),'/login');
  assert.deepEqual(calls.signOut,[]);
  const denied=googleCallbackFixture({memberships:[],companyError:{code:'42501'},accessChoices:[
    {role:'marketing_staff',agencyId:'north',permissions:['lead.view']},
  ]});
  await denied.GET(callbackRequest());
  assert.ok(denied.calls.signOut.length);
});

test('Google sign-in recognizes independently verified Agency Admin membership without a legacy organization', async () => {
  const fixture=googleCallbackFixture({memberships:[],accessChoices:[{role:'agency_admin',agencyId:'north'}]});
  assert.equal((await fixture.GET(callbackRequest())).headers.get('location'),'/login');
  assert.deepEqual(fixture.calls.signOut,[]);
});

test('Google sign-in recognizes the verified delegated Central role without a legacy organization', async () => {
  const {GET,calls}=googleCallbackFixture({memberships:[],accessChoices:[{role:'central_admin'}]});
  assert.equal((await GET(callbackRequest())).headers.get('location'),'/login');
  assert.deepEqual(calls.signOut,[]);
  assert.deepEqual(calls.rpc,[]);
});

test('Google sign-in recognizes only staff roles bound to an agency', async () => {
  for (const role of ['finance_staff','operations_staff','team_leader']) {
    const {GET,calls}=googleCallbackFixture({memberships:[],accessChoices:[{role,agencyId:'north'}]});
    assert.equal((await GET(callbackRequest())).headers.get('location'),'/login');
    assert.deepEqual(calls.signOut,[]);
  }
});

test('Google callback accepts an existing approved active organization and keeps its fixed redirect', async () => {
  const {GET, calls} = googleCallbackFixture();
  const response = await GET(callbackRequest());
  assert.equal(response.status, 303);
  assert.equal(response.headers.get('location'), '/login');
  assert.deepEqual(calls.signOut, []);
  assert.equal(calls.queries.length, 2);
  assert.deepEqual(calls.rpc, []);
});

test('Google callback recognizes existing SRP membership through the same selector as session resume', async () => {
  const {GET, calls} = googleCallbackFixture({memberships: [], company: {company: 'srp', role: 'admin'}});
  const response = await GET(callbackRequest());
  assert.equal(response.headers.get('location'), '/login');
  assert.deepEqual(calls.rpc, ['app_my_isolated_company_access']);
  assert.deepEqual(calls.signOut, []);
});

test('existing Operations company membership can sign in without gaining Master access', async () => {
  const {GET, calls} = googleCallbackFixture({memberships: [], company: {company: 'srp', role: 'operations'}});
  assert.equal((await GET(callbackRequest())).headers.get('location'), '/login');
  assert.deepEqual(calls.signOut, []);
  const {verifiedDashboardPath} = serverModule('../../src/lib/security/session-persistence.ts', {
    '@/lib/companies/catalog': {isIsolatedCompanyId: value => ['thawabet', 'srp', 'mahmuda', 'ayman'].includes(value)},
  });
  assert.equal(verifiedDashboardPath({portal: 'management', company: 'srp', companyRole: 'operations', masterDashboard: false}), '/management/agencies/srp');
  assert.equal(verifiedDashboardPath({portal: 'management', company: 'srp', companyRole: 'invented', masterDashboard: false}), null);
});

test('Google signs in an existing Central workspace member without a legacy company profile',async()=>{
  const {GET,calls}=googleCallbackFixture({central:true,memberships:[],companyError:{code:'42501'},
    marketplace:[{id:'fixture-agency',name:'Fixture',role:'admin'}]});
  assert.equal((await GET(callbackRequest())).headers.get('location'),'/login');
  assert.deepEqual(calls.signOut,[]);
});

test('new Google identity and self-claimed Admin metadata never create workspace access', async () => {
  const {GET, calls, authName} = googleCallbackFixture({memberships: [], companyError: {code: '42501'}});
  const response = await GET(callbackRequest());
  assert.equal(response.headers.get('location'), '/login?error=GOOGLE_ACCOUNT_NOT_REGISTERED');
  assert.deepEqual(calls.signOut, ['local']);
  for(const name of [authName, `${authName}.0`, `${authName}.1`, `${authName}-code-verifier`, 'organization_id'])assert.ok(calls.expired.includes(name));
  assert.ok(!calls.expired.includes('unrelated-preference'));
  assert.ok(!calls.expired.includes('sb-anotherproject-auth-token'));
});

test('a configured Founder UUID without a verified workspace cannot turn Google identity into authority',async()=>{
  const missing=googleCallbackFixture({founderId:'fixture-user',memberships:[],companyError:{code:'42501'}});
  assert.equal((await missing.GET(callbackRequest())).headers.get('location'),'/login?error=FOUNDER_MEMBERSHIP_REQUIRED');
  assert.deepEqual(missing.calls.signOut,['local']);
  assert.ok(missing.calls.expired.includes('organization_id'));
  const allowed=googleCallbackFixture({founderId:'fixture-user'});
  assert.equal((await allowed.GET(callbackRequest())).headers.get('location'),'/login');
  assert.deepEqual(allowed.calls.signOut,[]);
});

test('unapproved or ambiguous standard membership cannot fall through to another company', async () => {
  const approved = googleCallbackFixture().approved;
  for (const memberships of [[{...approved, verified_at: null}], [{...approved, permissions: []}], [approved, approved]]) {
    const {GET, calls} = googleCallbackFixture({memberships, company: {company: 'srp', role: 'owner'}});
    const response = await GET(callbackRequest());
    assert.match(response.headers.get('location'), /^\/login\?error=/);
    assert.deepEqual(calls.signOut, ['local']);
    assert.deepEqual(calls.rpc, []);
  }
});

test('inactive organization, unknown company or unknown role cannot gain Google workspace access', async () => {
  for (const options of [{organizationMissing: true}, {memberships: [], company: {company: 'invented', role: 'owner'}},
    {memberships: [], company: {company: 'srp', role: 'invented'}}]) {
    const {GET, calls} = googleCallbackFixture(options);
    const response = await GET(callbackRequest());
    assert.equal(response.headers.get('location'), '/login?error=GOOGLE_ACCOUNT_NOT_REGISTERED');
    assert.deepEqual(calls.signOut, ['local']);
  }
});

test('post-exchange failure clears the new session even if provider revocation throws or returns an error', async () => {
  for (const options of [{membershipThrows: true}, {membershipError: {code: 'fixture'}},
    {membershipThrows: true, signOutThrows: true}, {membershipThrows: true, signOutError: {code: 'fixture'}}]) {
    const {GET, calls} = googleCallbackFixture(options);
    const response = await GET(callbackRequest());
    assert.match(response.headers.get('location'), /^\/login\?error=(GOOGLE_FAILED|ACCESS_MAPPING_NOT_READY)$/);
    assert.deepEqual(calls.signOut, ['local']);
    assert.ok(calls.expired.includes('sb-fixtureproject-auth-token.0'));
  }
});

test('unverified Google email is rejected before membership lookup', async () => {
  const user = {id: 'fixture-user', email: 'approved@example.invalid', email_confirmed_at: 'fixture',
    identities: [{provider: 'google', identity_data: {email: 'different@example.invalid', email_verified: true}}]};
  const {GET, calls} = googleCallbackFixture({user});
  const response = await GET(callbackRequest());
  assert.equal(response.headers.get('location'), '/login?error=GOOGLE_ACCOUNT_NOT_REGISTERED');
  assert.deepEqual(calls.queries, []);
  assert.deepEqual(calls.signOut, ['local']);
});

test('Google Auth outages are reported as unavailable and a partially exchanged session is cleared',async()=>{
  const outage={name:'AuthRetryableFetchError',status:503};
  const exchange=googleCallbackFixture({exchangeError:outage});
  assert.equal((await exchange.GET(callbackRequest())).headers.get('location'),'/login?error=AUTH_UNAVAILABLE');
  assert.deepEqual(exchange.calls.signOut,[]);
  const identity=googleCallbackFixture({userError:outage});
  assert.equal((await identity.GET(callbackRequest())).headers.get('location'),'/login?error=AUTH_UNAVAILABLE');
  assert.deepEqual(identity.calls.signOut,['local']);
  assert.deepEqual(identity.calls.queries,[]);
});

test('invalid PKCE exchange or provider denial does not revoke a pre-existing unrelated session', async () => {
  for (const options of [{exchangeError: {code: 'bad_code_verifier'}}, {providerReady: false}]) {
    const {GET, calls} = googleCallbackFixture(options);
    const response = await GET(callbackRequest());
    assert.match(response.headers.get('location'), /^\/login\?error=GOOGLE_/);
    assert.deepEqual(calls.signOut, []);
    assert.deepEqual(calls.expired, []);
  }
});
