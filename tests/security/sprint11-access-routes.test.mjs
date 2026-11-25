import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

// Execute the real handlers, access policy, dashboard component and error mapper.
// Only the caller transport, Next request runtime and React renderer are replaced.
const source = name => new URL('../../src/' + name, import.meta.url);
const actor = '12345678-1111-4111-8111-111111111111';
function fixture() {
  const ctx = { userId: actor, master: false, roles: ['marketing_staff'], grants: [
    { role: 'marketing_staff', agencyId: 'one', permissions: ['inquiry.view'] },
  ] };
  const state = { user: { id: actor }, ctx, contextError: null, rows: [{ id: '11', agency: 'one', staff: 'synthetic' }],
    grant: { ok: true, code: 'OK' }, mutation: null, reads: 0 };
  const client = { auth: { getUser: async () => ({ data: { user: state.user } }) }, async rpc(method, args) {
    if (method === 's11_access_context') return { data: state.ctx, error: state.contextError };
    if (method === 'routing_my_scope') { state.reads++; assert.equal(args.p_before, null); return { data: state.rows }; }
    assert.ok(['s11_set_agency_grant', 's11_set_platform_master'].includes(method));
    state.mutation = { method, args }; return { data: state.grant };
  } };
  const modules = new Map();
  const config = { configuredIdentityAllowed: async () => true, authConfiguration: async () => ({ preview: false }) };
  function load(name) {
    const code = ts.transpileModule(readFileSync(source(name), 'utf8'), { compilerOptions: {
      module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX,
    } }).outputText;
    const mod = { exports: {} };
    vm.runInNewContext(code, { module: mod, exports: mod.exports, Request, Response, URL, URLSearchParams, TextDecoder, Uint8Array,
      process: { env: { APP_ORIGIN: 'https://synthetic.invalid' } }, require(path) { assert.ok(modules.has(path), path); return modules.get(path); } });
    return mod.exports;
  }
  function provide(value, ...names) { for (const name of names) modules.set(name, value); }
  provide({}, 'server-only', 'next/headers', './onboarding');
  provide({ createServerSupabase: async () => client }, '@/utils/supabase/server');
  provide(load('lib/security/preview-write-policy.ts'), '@/lib/security/preview-write-policy');
  provide(config, './auth-config', '@/lib/security/auth-config');
  provide(load('lib/security/policy.ts'), './policy', '@/lib/security/policy');
  provide(load('lib/security/workspace-origin.ts'), './workspace-origin', '@/lib/security/workspace-origin');
  provide(load('lib/security/access.ts'), './access', '@/lib/security/access');
  provide(load('lib/security/http.ts'), '@/lib/security/http');
  provide(load('lib/access-control/registry.ts'), './registry', '@/lib/access-control/registry');
  provide(load('lib/access-control/policy.ts'), './policy');
  provide(load('lib/access-control/server.ts'), '@/lib/access-control/server');
  provide({ redirect: () => { throw Error('LOGIN_REDIRECT'); }, notFound: () => { throw Error('NOT_FOUND'); } }, 'next/navigation');
  provide({ default: 'link' }, 'next/link');
  const jsx = (type, props) => ({ type, props });
  provide({ jsx, jsxs: jsx, Fragment: 'fragment' }, 'react/jsx-runtime');
  // The enterprise page chrome is presentation only; the page's data and authorization path stay real.
  provide(new Proxy({}, { get: () => 'icon' }), 'lucide-react');
  provide({ readEnterpriseDisplay: async () => ({ theme: 'light', language: undefined }) }, '@/lib/enterprise-ui/server');
  provide(load('lib/enterprise-ui/preferences.ts'), '@/lib/enterprise-ui/preferences');
  provide({ EnterpriseDisplayProvider: 'display-provider' }, '@/components/enterprise-ui/EnterprisePreferences');
  provide({ default: 'enterprise-page' }, '@/components/enterprise-ui/EnterprisePage');
  provide({ pageStyles: new Proxy({}, { get: (_, key) => String(key) }) }, '@/components/enterprise-ui/page-styles');
  const context = load('app/api/access-control/context/route.ts').GET;
  const inquiry = load('app/api/access-control/assigned-inquiries/[id]/route.ts').GET;
  const grants = load('app/api/access-control/grants/route.ts').POST;
  const page = load('app/management/agencies/access-control/page.tsx').default;
  const read = (query = '') => context(new Request('https://synthetic.invalid/api/access-control/context' + query));
  const record = (id = '11', query = '') => inquiry(new Request('https://synthetic.invalid/api/access-control/assigned-inquiries/' + id + query), { params: Promise.resolve({ id }) });
  const body = { userId: actor, agencyId: 'one', role: 'central_admin', state: 'active', permissions: ['agency.view'], confirmed: true };
  const change = (extra = {}, origin = 'https://synthetic.invalid') => grants(new Request('https://synthetic.invalid/api/access-control/grants?role=master_admin', {
    method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify({ ...body, ...extra }),
  }));
  return { state, read, record, change, page: (params = {}) => page({ searchParams: Promise.resolve(params) }) };
}

test('API and direct page use verified caller and refuse legacy or revoked sessions', async () => {
  const f = fixture();
  f.state.user = null;
  assert.equal((await f.read('?role=master_admin')).status, 401);
  await assert.rejects(f.page({ role: 'master_admin' }), /LOGIN_REDIRECT/);
  f.state.user = { id: actor, user_metadata: { role: 'master_admin' } };
  assert.equal((await f.read('?role=master_admin')).status, 403);
  await assert.rejects(f.page({ role: 'master_admin' }), /NOT_FOUND/);
  f.state.contextError = { code: '28000', message: 'AUTH_REQUIRED' };
  assert.equal((await f.record()).status, 401);
  f.state.contextError = null; f.state.ctx.roles = []; f.state.ctx.grants = [];
  assert.equal((await f.read()).status, 403);
});

test('UI and API return the selected role contract without unioning other roles or agencies', async () => {
  const f = fixture();
  f.state.ctx.roles.push('finance_staff');
  f.state.ctx.grants.push({ role: 'finance_staff', agencyId: 'two', permissions: ['finance.receipt.view'] });
  assert.equal((await (await f.read()).json()).selected, null);
  const res = await f.read('?role=finance_staff&agency=two');
  assert.match(res.headers.get('cache-control'), /private.*no-store/);
  const { selected } = await res.json();
  assert.deepEqual(selected, { role: 'finance_staff', dashboard: 'staff', agencyId: 'two', permissions: ['finance.receipt.view'] });
  const rendered = JSON.stringify(await f.page({ role: 'finance_staff', agency: 'two' }));
  assert.match(rendered, /finance\.receipt\.view/); assert.doesNotMatch(rendered, /inquiry\.view/);
  assert.equal((await f.read('?role=finance_staff&agency=one')).status, 403);
  f.state.ctx.grants[1].permissions = [];
  assert.deepEqual((await (await f.read('?role=finance_staff')).json()).selected.permissions, []);
});

test('bound record read checks fresh grant, agency and exact record returned by the existing caller RPC', async () => {
  const f = fixture();
  assert.deepEqual(await (await f.record()).json(), { id: '11', agencyId: 'one' });
  assert.equal((await f.record('12')).status, 403);
  f.state.rows[0].agency = 'two'; assert.equal((await f.record()).status, 403);
  f.state.rows = []; assert.equal((await f.record()).status, 403);
  const reads = f.state.reads;
  f.state.ctx.grants[0].permissions = [];
  assert.equal((await f.record('11', '?permissions=inquiry.view')).status, 403);
  assert.equal(f.state.reads, reads);
});

test('Master mutations require confirmed same-origin input, a current Master and a successful database decision', async () => {
  const f = fixture();
  assert.equal((await f.change()).status, 403);
  f.state.ctx.master = true;
  assert.equal((await f.change({}, 'https://other.invalid')).status, 403);
  assert.equal((await f.change({ confirmed: false })).status, 400);
  assert.equal((await f.change({ permissions: ['role.delegate'] })).status, 400);
  assert.equal(f.state.mutation, null);
  assert.equal((await f.change()).status, 200);
  assert.equal(f.state.mutation.method, 's11_set_agency_grant');
  f.state.grant = { ok: false, code: 'AGENCY_LIMIT' };
  assert.equal((await f.change()).status, 409);
  f.state.grant = { ok: false, code: 'FORBIDDEN' };
  assert.equal((await f.change({ role: 'master_admin', agencyId: null, permissions: [] })).status, 403);
  assert.equal(f.state.mutation.method, 's11_set_platform_master');
  f.state.grant = { ok: false, code: 'LEGACY_MASTER_MANAGED' };
  const legacy = await f.change({ role: 'master_admin', agencyId: null, permissions: [], state: 'revoked' });
  assert.equal(legacy.status, 409);
  assert.equal((await legacy.json()).error, 'LEGACY_MASTER_MANAGED');
});
