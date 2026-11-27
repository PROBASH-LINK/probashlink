import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import * as nodeUrl from 'node:url';
import ts from 'typescript';
import { isLocalIntakeRequest, saveLocalApplication } from '../../src/lib/marketplace/local-partner-intake.mjs';

function load(file, deps = {}) {
  const text = readFileSync(new URL('../../src/' + file, import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(text, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } });
  const mod = { exports: {} };
  Function('module', 'exports', 'require', outputText)(mod, mod.exports, id => {
    assert.ok(Object.hasOwn(deps,id), 'unexpected dependency: ' + id); return deps[id];
  });
  return mod.exports;
}
const summaries = load('lib/master-dashboard/operational-summary.ts');
const inbox = load('lib/master-dashboard/local-onboarding.ts', { 'node:url': nodeUrl });
const { managementOperations } = load('lib/master-dashboard/management-operations.ts', {
  '../dashboard/overview': load('lib/dashboard/overview.ts'),
});
const { registrySummary, agencySummary } = summaries;
const now = '2026-11-01T07:00:00Z';

test('registry distinguishes explicit activation, suspension and inherited decisions', () => {
  const valid = { agencies: 122, activeAgencies: 1, suspendedAgencies: 1, inheritedAgencies: 120, assignedUsers: 3 };
  assert.deepEqual(registrySummary(valid), valid);
  for (const invalid of [{ ...valid, agencies: 123 }, { ...valid, inheritedAgencies: null }, null]) assert.equal(registrySummary(invalid), null);
});

test('agency report verifies agency, currency and generation time, preserving per-domain unknowns', () => {
  const raw = { company: 'mahmuda', currency: 'BDT', generatedAt: now, staff: 0, passports: 1, followupsOverdue: 3,
    processing: { visa: 1, medical: 1 }, receiptsByStatus: [{ label: 'Approved', count: 1, amount: '111.93' }] };
  const project = row => agencySummary('mahmuda', 'destination', 'owner', row);
  const confirmed = project(raw);
  assert.equal(confirmed.approvedBDT, '111.93'); assert.equal(confirmed.pendingReceipts, 0);
  assert.equal(confirmed.staff, 0); assert.equal(confirmed.flights, null);
  assert.equal(project({ ...raw, receiptsByStatus: null }).pendingReceipts, null);
  assert.equal(project({ ...raw, receiptsByStatus: [{ label: 'Approved', count: 2, amount: 'bad' }] }).approvedBDT, null);
  assert.equal(project({ ...raw, receiptsByStatus: [...raw.receiptsByStatus, ...raw.receiptsByStatus] }).approvedBDT, null);
  for (const bad of [{ ...raw, currency: 'USD' }, { ...raw, company: 'alislah' }, { ...raw, generatedAt: null }]) assert.throws(() => project(bad));
});

test('management source isolates finance and unaffected operational metrics; no Finance subtotal on incomplete rows', async () => {
  let broken = false;
  const read = async (table, query, _headers, method) => {
    if (method === 'HEAD') {
      if (table === 'staff_list') throw Error('source unavailable');
      const exact = query.has('medical_status') ? 4 : 0;
      return new Response(null, { headers: { 'content-range': '*/' + exact } });
    }
    assert.equal(table, 'money_receipts'); assert.equal(query.get('status'), 'eq.Approved');
    assert.equal(query.get('select'), 'id,amount');
    const rows = broken ? [{ id: 1, amount: '0.01' }, { id: 1, amount: '0.01' }] : [{ id: 1, amount: '0.10' }, { id: 2, amount: '0.20' }];
    return Response.json(rows, { headers: { 'content-range': '0-1/2' } });
  };
  const data = await managementOperations(read);
  assert.equal(data.approvedBDT, '0.30'); assert.equal(data.pendingReceipts, 0);
  assert.equal(data.staff, null); assert.equal(data.medical, 4);
  broken = true; assert.equal((await managementOperations(read)).approvedBDT, null);
  await assert.rejects(managementOperations(async () => { throw Error(); }), /MANAGEMENT_REPORT_UNAVAILABLE/);
});

function application(licence = 'FIXTURE-492', name = 'Synthetic recruitment office') {
  return { details: { name, type: 'agency', licence, person: 'Synthetic reviewer',
    address: 'Synthetic office', phone: 'PRIVATE-PHONE', email: 'private@example.invalid' }, countries: [], works: [], consent: true, notes: 'PRIVATE-NOTE' };
}
test('read-only onboarding inbox and atomic, attributable, immutable decisions in an isolated SQLite file', t => {
  const dir = mkdtempSync(join(tmpdir(), 's12-onboarding-')); let db; t.after(() => {try { db?.close(); } finally { rmSync(dir, { recursive: true, force: true }); }});
  const file = join(dir, 'synthetic.sqlite');
  assert.throws(() => inbox.readOnboarding(file, 0)); assert.equal(existsSync(file), false);
  const reference = saveLocalApplication(randomUUID(), application(), file).receipt.reference;
  const needsInformation = saveLocalApplication(randomUUID(), application('pending', 'Second synthetic office'), file).receipt.reference;
  db = new DatabaseSync(file);
  const schema = () => db.prepare('select type,name,sql from sqlite_master order by type,name').all();
  const before = schema();
  const page = inbox.readOnboarding(file, 0);
  assert.equal(page.pending, 2); assert.ok(page.items.some(r => r.reference === needsInformation && !r.complete));
  assert.ok(!JSON.stringify(page).includes('PRIVATE-'));
  assert.deepEqual(schema(), before);
  const legacyFile = join(dir, 'legacy.sqlite');
  const legacy = new DatabaseSync(legacyFile);
  try {
    legacy.exec('create table agency_applications(reference text, received_at text, application_json text, status text)');
    assert.deepEqual(inbox.readOnboarding(legacyFile, 0), { pending: 0, items: [], more: false });
    assert.equal(legacy.prepare("select count(*) as n from sqlite_master where name='agency_application_reviews'").get().n, 0);
  } finally { legacy.close(); }
  const actor = randomUUID(), org = randomUUID();
  assert.throws(() => inbox.decideOnboarding(file, needsInformation, 'approved', 'Fixture evidence #145', actor, org), /VERIFICATION_REQUIRED/);
  assert.throws(() => inbox.decideOnboarding(file, reference, 'approved', 'ok', actor, org), /VERIFICATION_REQUIRED/);
  for (let i = 0; i < 2; i++) assert.equal(inbox.decideOnboarding(file, reference, 'approved', 'Fixture register #52', actor, org).decision,'approved');
  assert.throws(() => inbox.decideOnboarding(file, reference, 'rejected', 'Different decision', actor, org), /REVIEW_CHANGED/);
  assert.throws(() => inbox.decideOnboarding(file, reference, 'approved', 'Fixture register #52', randomUUID(), org), /REVIEW_CHANGED/);
  const row = db.prepare('select * from agency_application_reviews').get();
  assert.equal(row.reviewer_id, actor); assert.equal(row.organization_id, org); assert.equal(row.reference, reference); assert.ok(Date.parse(row.reviewed_at));
  assert.throws(() => db.exec("update agency_application_reviews set evidence='fabricated'"), /IMMUTABLE_REVIEW/);
  assert.throws(() => db.exec('delete from agency_application_reviews'), /IMMUTABLE_REVIEW/);
  assert.equal(inbox.readOnboarding(file, 0).pending, 1);
  assert.equal(inbox.decideOnboarding(file, needsInformation, 'rejected', 'Incomplete fixture evidence', actor, org).decision,'rejected');
  assert.deepEqual(inbox.readOnboarding(file, 0), { pending: 0, items: [], more: false });
  assert.equal(db.prepare("select count(*) as n from agency_applications where status='review-pending'").get().n, 2);
});

test('local review allows loopback GET without Origin, rejects unconfirmed application writes and keeps original-owner authority', async () => {
  class AccessError extends Error { constructor(status,code) { super(code); this.status=status; } }
  let original = true, writes = 0;
  const route = load('app/api/master/operations-overview/onboarding/route.ts', {
    '@/lib/access-control/master-dashboard': { requireDashboardMaster: async () => ({ authority: { userId:'verified' }, client: { rpc: async () => ({data:{canManagePlatformMaster:original}}) } }) },
    '@/lib/security/master-owner': { requireMasterOwner: async () => ({ user:{id:'verified'}, masterStaffId:'7', organizationId:'org' }) },
    '@/lib/security/access': { AccessError, accessFailure: e => Response.json({ error:e.message },{status:e.status || 503}) },
    '@/lib/security/http': { privateHeaders:{}, readJson:req=>req.json() },
    '@/lib/marketplace/local-partner-intake.mjs': { localIntakeFile:()=>':fixture:', isLocalIntakeRequest: (req,_env,opts) => isLocalIntakeRequest(req,{NODE_ENV:'development'},opts) },
    '@/lib/master-dashboard/local-onboarding': { ...inbox, readOnboarding:()=>({items:[],pending:0,more:false}), decideOnboarding:()=>{writes++;return {};} },
  });
  const path='http://localhost:3000/api/master/operations-overview/onboarding', host='localhost:3000';
  const get = headers => route.GET(new Request(path,{headers:{host,...headers}}));
  const post = (confirmed,origin) => route.POST(new Request(path,{method:'POST',headers:{host,...(origin?{origin}:{})},
    body:JSON.stringify({confirmed,reference:'PL-AG-123456789ABCDEF0',decision:'approved',evidence:'test case 13'})}));
  assert.equal((await get({})).status, 200); assert.equal((await get({'x-real-ip':'198.51.100.2'})).status, 503);
  assert.equal((await post(false,'http://localhost:3000')).status, 400);
  assert.equal((await post(true,null)).status, 503);
  original=false; assert.equal((await post(true,'http://localhost:3000')).status, 403);
  assert.equal(writes, 0);
});

test('executive API cannot be called by an agency or staff account or cross-bind a company source', async () => {
  class AccessError extends Error { constructor(status,code) { super(code); this.status=status; } }
  const state = { master:false, legacy:'verified', dataCompany:'mahmuda', source:'destination', role:'owner', groups:[], loads:0 };
  const report = () => ({company:state.dataCompany,currency:'BDT',generatedAt:now,processing:{},receiptsByStatus:state.groups});
  const route = load('app/api/master/operations-overview/route.ts', {
    '@/components/master-dashboard/medical-browser-client':{},
    '@/lib/access-control/master-dashboard':{requireDashboardMaster:async()=>{if(!state.master)throw new AccessError(403,'MASTER_REQUIRED');return {authority:{userId:'verified'},client:{}};}},
    '@/lib/security/master-owner':{requireMasterOwner:async()=>({user:{id:state.legacy}})},
    '@/lib/companies/catalog':{isCompanyId:v=>v==='mahmuda'},'@/lib/companies/server-config':{requireCompanyWorkspaces:()=>{}},
    '@/lib/security/preview-reader':{},'@/lib/master-dashboard/management-operations':{},'@/lib/master-dashboard/messaging-health':{},
    '@/lib/master-dashboard/company-report':{masterOverviewSource:()=>state.source,readCentralMasterReport:async()=>({report:report(),role:state.role})},
    '@/lib/companies/report-gateway':{readScopedPortalCompanyReport:async()=>{state.loads++;return {report:report(),role:state.role};}},
    '@/lib/master-dashboard/operational-summary':summaries,'@/lib/security/http':{privateHeaders:{}},
    '@/lib/security/workspace-origin':{workspaceReadOrigin:()=>true},'@/lib/security/access':{AccessError,accessFailure:e=>Response.json({},{status:e.status || 503})},
  });
  const get = (q,headers={})=>route.GET(new Request('http://example.invalid/operations?'+q,{headers}));
  assert.equal((await get('source=agency&agency=mahmuda')).status,403);
  state.master=true; state.legacy='other-user';
  assert.equal((await get('source=agency&agency=mahmuda')).status,403);
  assert.equal((await get('source=agency&agency=mahmuda',{'x-organization-id':randomUUID()})).status,400);
  assert.equal(state.loads,0);
  state.legacy='verified';state.dataCompany='ayman';
  assert.equal((await get('source=agency&agency=mahmuda')).status,503);
  assert.equal(state.loads,1);
  state.dataCompany='mahmuda'; assert.equal((await get('source=agency&agency=mahmuda')).status,200);
  const receiptTotals = async () => {
    const response=await get('source=agency&agency=mahmuda');
    assert.equal(response.status,200);
    const {pendingReceipts,approvedBDT}=await response.json();
    return [pendingReceipts,approvedBDT];
  };
  assert.deepEqual(await receiptTotals(),[0,'0.00']);
  state.role='hr';
  assert.deepEqual(await receiptTotals(),[null,null]);
  state.source='central-company-gateway';
  assert.deepEqual(await receiptTotals(),[0,'0.00']);
  state.groups=[{label:'Approved',count:1,amount:'15.50'}];
  assert.deepEqual(await receiptTotals(),[0,'15.50']);
  state.role='staff';
  assert.deepEqual(await receiptTotals(),[null,null]);
  state.dataCompany='ayman';
  assert.equal((await get('source=agency&agency=mahmuda')).status,503);
});
