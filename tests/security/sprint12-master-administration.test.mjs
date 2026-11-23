import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const actor = '3b067d2f-7ce2-47a8-a224-acb4fe5311a5';
const targetUser = '05a4a853-ddb9-4020-9c9c-5d33c74594ea';
const site = 'https://fixture.invalid';
const route = '/api/master/administration';
function fixture() {
  class AccessError extends Error {
    constructor(status, code) { super(code); this.status = status; this.code = code; }
  }
  const model = {role: 'master_admin', allowedMaster: true, preview: false, calls: [], value: null, dbError: null};
  const client = {async rpc(method, args) {
    model.calls.push({method, args}); return {data: model.value, error: model.dbError};
  }};
  const modules = new Map();
  const provide = (value, ...paths) => paths.forEach(path => modules.set(path, value));
  function load(name) {
    const code = ts.transpileModule(readFileSync(new URL('../../src/' + name, import.meta.url), 'utf8'), {
      compilerOptions: {target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS},
    }).outputText;
    const exports = {};
    vm.runInNewContext(code, {exports, URL, Request, Response, TextDecoder, TextEncoder, Uint8Array,
      Date, Object, process: {env: {APP_ORIGIN: site}}, require(path) {
        assert.ok(modules.has(path), 'unregistered test module ' + path); return modules.get(path);
      }});
    return exports;
  }
  provide({}, 'server-only');
  provide({AccessError, accessFailure: e => Response.json({error: e.code}, {status: e.status ?? 503})}, './access', '@/lib/security/access');
  provide(load('lib/access-control/registry.ts'), './registry', '@/lib/access-control/registry');
  provide(load('lib/access-control/policy.ts'), './policy', '@/lib/access-control/policy');
  provide(load('lib/access-control/administration.ts'), '@/lib/access-control/administration');
  provide(load('lib/access-control/administration-read.ts'), '@/lib/access-control/administration-read');
  provide(load('lib/security/policy.ts'), './policy', '@/lib/security/policy');
  provide(load('lib/security/workspace-origin.ts'), '@/lib/security/workspace-origin');
  provide(load('lib/security/http.ts'), '@/lib/security/http');
  provide(load('lib/security/preview-write-policy.ts'), '@/lib/security/preview-write-policy');
  provide({authConfiguration: async () => ({preview: model.preview})}, '@/lib/security/auth-config');
  // Real Master guard, policy, parsers and handlers; only session and SQL transports are substituted.
  provide({currentAccess: async () => {
    if (!model.role) throw new AccessError(401, 'AUTH_REQUIRED');
    return {client, choices: [{userId: actor, role: model.role, platformMaster: model.allowedMaster, agencyId: null, permissions: []}]};
  }, selectAuthority(choices, role) {
    if (choices[0].role !== role) throw new AccessError(403, 'ACCESS_DENIED');
    return choices[0];
  }}, './server');
  provide(load('lib/access-control/policy.ts'), './policy');
  provide(load('lib/access-control/master-dashboard.ts'), '@/lib/access-control/master-dashboard');
  const {GET, POST} = load('app/api/master/administration/route.ts');
  return {model, read: q => GET(new Request(site + route + '?' + q)),
    write: (body, origin = site) => POST(new Request(site + route, {method: 'POST', headers: {origin, 'content-type': 'application/json'},
      body: JSON.stringify(body)}))};
}

const agencyChange = {operation:'agency', agencyId:'synthetic-agency', state:'suspended', expectedVersion:'1', confirmed:true};
const grant = {operation:'grant', userId:targetUser, agencyId:'synthetic-agency', role:'central_admin', state:'active',
  expectedVersion:'a'.repeat(64), permissions:['passport.view'], expiresAt:null, confirmed:true};

test('direct Master API rejects anonymous, ordinary agency admin and staff callers, including spoofed URL or body claims', async () => {
  for (const role of [null, 'agency_admin', 'operations_staff', 'central_admin']) {
    const f = fixture(); f.model.role = role;
    const status = role ? 403 : 401;
    assert.equal((await f.read('view=users&role=master_admin')).status, status);
    assert.equal((await f.write({...agencyChange, role: 'master_admin'})).status, status);
    assert.equal(f.model.calls.length, 0);
  }
});
test('Master search is paginated, read projections exclude private fields and unverified totals fail closed', async () => {
  const f = fixture();
  f.model.value = {total: 1, items: [{id: targetUser, active: true, label: 'synthetic@example.invalid', extraPrivateValue: 'fixture'}]};
  const res = await f.read('view=users&q=synthetic&offset=12');
  assert.equal(res.status, 200); assert.match(res.headers.get('cache-control'), /no-store/);
  assert.deepEqual((await res.json()).items, [{id:targetUser,label:'synthetic@example.invalid',active:true}]);
  assert.equal(f.model.calls[0].args.p_offset, 12);
  assert.equal(f.model.calls[0].args.p_query, 'synthetic');
  f.model.value = {items: []};
  assert.equal((await f.read('view=agencies')).status, 503);
  assert.equal((await f.read('view=agencies&offset=-1')).status, 400);
  assert.equal((await f.read('view=user&id=' + targetUser + '&id=' + actor)).status, 400);
});
test('agency lifecycle, permission edits and direct platform handling retain origin, confirmation, revision and preview gates', async () => {
  const f = fixture();
  f.model.value = {ok:true,code:'OK'};
  assert.equal((await f.write(agencyChange, 'https://other.invalid')).status, 403);
  assert.equal((await f.write({...grant, confirmed:false})).status, 400);
  assert.equal((await f.write({...grant, expectedVersion:null})).status, 400);
  assert.equal((await f.write({...grant, permissions:['platform.configure']})).status, 400);
  assert.equal((await f.write({...grant, agencyId:null, permissions:['passport.view']})).status, 400);
  f.model.preview = true;
  assert.equal((await f.write(agencyChange)).status, 403);
  f.model.preview = false;
  assert.equal(f.model.calls.length, 0);
  assert.equal((await f.write(agencyChange)).status, 200);
  assert.equal(f.model.calls[0].method,'s12_set_agency_access');
  assert.equal(f.model.calls[0].args.p_agency_id, agencyChange.agencyId);
  assert.equal((await f.write(grant)).status, 200);
  assert.equal(f.model.calls[1].method,'s12_set_user_grant');
  assert.equal(f.model.calls[1].args.p_expected_version, grant.expectedVersion);
  assert.equal(f.model.calls[1].args.p_confirmed, true);
  for (const [code,status] of [['STALE_VERSION',409],['AGENCY_LIMIT',409],['FORBIDDEN',403],['AGENCY_SUSPENDED',409]]) {
    f.model.value={ok:false,code};
    const response=await f.write(grant);
    assert.equal(response.status,status); assert.equal((await response.json()).error,code);
  }
  f.model.value = {ok:false,code:'FORBIDDEN'};
  assert.equal((await f.write({...grant, role:'master_admin',agencyId:null,permissions:[]})).status,403);
});
test('protected activity and role detail are bound to the requested user and retain before/after audit evidence', async () => {
  const f = fixture(), account = {id:targetUser,label:'fixture',active:true};
  f.model.value = {user:account,version:'v1',canManagePlatformMaster:false,
    master:{state:null,legacy:false,effective:false,expiresAt:null},roles:[{role:'central_admin',state:'active',effective:true,expiresAt:null}],
    grants:[{role:'central_admin',state:'active',agencyId:'one',effective:true,permissions:['lead.view'],expiresAt:null}]};
  assert.equal((await f.read('view=user&id='+targetUser)).status,200);
  assert.equal((await f.read('view=user&id='+actor)).status,503);
  f.model.value={total:1,items:[{id:'grant-2',actorId:actor,targetUserId:targetUser,agencyId:'one',role:'central_admin',at:'2030-01-01T00:00:00Z',
    action:'permission.changed',outcome:'allowed',permissionsBefore:[],permissionsAfter:['lead.view']}]};
  const activity=await f.read('view=activity');
  assert.equal(activity.status,200); assert.deepEqual((await activity.json()).items[0].permissionsAfter,['lead.view']);
});

test('all three interactive panels render the chosen Master language in labels and loading states', async () => {
  const React = await import('react');
  const jsx = await import('react/jsx-runtime');
  const {renderToStaticMarkup} = await import('react-dom/server');
  let language = 'en';
  const modules = new Map([['react',React],['react/jsx-runtime',jsx],
    ['next/link',{default:'a'}],['./master-access-administration.module.css',{default:{}}],
    ['./MasterDashboardPreferences',{useMasterLanguage:() => ({language})}],
    ['@/lib/access-control/registry',await import('../../src/lib/access-control/registry.ts')],
    ['@/lib/access-control/administration',await import('../../src/lib/access-control/administration.ts')]]);
  function load(file) {
    const code = ts.transpileModule(readFileSync(new URL('../../src/components/master-dashboard/'+file,import.meta.url),'utf8'), {
      compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX},
    }).outputText;
    const exports={};
    vm.runInNewContext(code,{exports,URLSearchParams,require(name){assert.ok(modules.has(name),name);return modules.get(name);}});
    return exports;
  }
  modules.set('./master-access-copy',load('master-access-copy.ts'));
  const screens=load('MasterAccessAdministration.tsx');
  for (const [name,en,bn] of [['MasterAgencyManagement','Agency directory','এজেন্সি ডিরেক্টরি'],
    ['MasterUserAccess','Find a user','ব্যবহারকারী খুঁজুন'],['MasterAuditOverview','Recent administrative activity','সাম্প্রতিক প্রশাসনিক অডিট']]) {
    language='en';
    const english=renderToStaticMarkup(React.createElement(screens[name]));
    assert.ok(english.includes(en));assert.ok(english.includes('Loading…'));assert.doesNotMatch(english,/\p{Script=Bengali}/u);
    language='bn';
    const bengali=renderToStaticMarkup(React.createElement(screens[name]));
    assert.ok(bengali.includes(bn));assert.ok(bengali.includes('তথ্য লোড হচ্ছে'));assert.ok(!bengali.includes(en));
  }
});
