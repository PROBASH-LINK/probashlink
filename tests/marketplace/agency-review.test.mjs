import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import { Worker } from 'node:worker_threads';
import ts from 'typescript';
import * as application from '../../src/lib/marketplace/agency-application.ts';
import * as store from '../../src/lib/marketplace/local-partner-intake.mjs';

const origin = 'http://localhost:3000';
const env = { NODE_ENV: 'development' };
const original = { masterStaffId: '7', user: { id: randomUUID() }, organizationId: randomUUID() };
const draft = {
  details: { name: 'Fixture Recruitment', type: 'recruiting', licence: 'RL-১২৩',
    person: 'Fixture Contact', phone: '+123456789', email: 'fixture@example.test', address: 'Fixture address' },
  countries: ['qatar'], works: ['construction'], notes: '', consent: true,
};

function storageFixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'probashlink-agency-review-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return join(dir, 'applications.sqlite');
}

class AccessError extends Error {
  constructor(status, code) { super(code); this.status = status; this.code = code; }
}
const access = {
  AccessError,
  accessFailure: error => Response.json({ error: error.code ?? 'SERVICE_UNAVAILABLE' }, { status: error.status ?? 503 }),
};

function load(path, dependencies, runtimeEnv = env) {
  const source = readFileSync(new URL('../../src/' + path, import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const exports = {};
  vm.runInNewContext(outputText, {
    exports, require: key => {
      assert.ok(Object.hasOwn(dependencies, key), key);
      return dependencies[key];
    },
    process: { env: runtimeEnv }, URL, Response, Uint8Array, TextDecoder,
  });
  return exports;
}

function handlers(t, getActor = async () => original, runtimeEnv = env) {
  const file = storageFixture(t);
  const bindStorage = (name, arity) => (...args) => {
    assert.equal(args.length, arity);
    return store[name](...args, file);
  };
  const local = {
    ...store,
    saveLocalApplication: bindStorage('saveLocalApplication', 2),
    readLocalApplicationStatus: bindStorage('readLocalApplicationStatus', 2),
    listLocalApplications: (filter, page, _defaultFile, cursor) => store.listLocalApplications(filter, page, file, cursor),
    reviewLocalApplication: bindStorage('reviewLocalApplication', 1),
  };
  const http = load('lib/security/http.ts', { './access': access, './policy': {} });
  const reviewer = load('lib/marketplace/agency-application-reviewer.ts', {
    'server-only': {}, '@/lib/security/access': access,
    '@/lib/security/master-owner': { requireMasterOwner: getActor },
  });
  const deps = {
    '@/lib/marketplace/agency-application': application,
    '@/lib/marketplace/agency-application-reviewer': reviewer,
    '@/lib/marketplace/local-partner-intake.mjs': local,
    '@/lib/security/access': access, '@/lib/security/http': http,
    '@/components/market/catalog': { countries: [{ id: 'qatar' }], works: [{ id: 'construction' }] },
  };
  return {
    file,
    intake: load('app/api/marketplace/agency-applications/route.ts', deps, runtimeEnv).POST,
    status: load('app/api/marketplace/agency-applications/status/route.ts', deps, runtimeEnv).POST,
    admin: load('app/api/admin/agency-applications/route.ts', deps, runtimeEnv),
  };
}

const adminPath = '/api/admin/agency-applications';
const publicPath = '/api/marketplace/agency-applications';
function request(path, method = 'GET', body, extra = {}) {
  return new Request(origin + path, {
    method,
    body: body === undefined ? undefined : JSON.stringify(body),
    headers: { host: 'localhost:3000', 'sec-fetch-site': 'same-origin',
      ...(method === 'GET' ? {} : { origin, 'content-type': 'application/json' }), ...extra },
  });
}

test('approval requires licence evidence, is audited, and changes only the applicant receipt', async t => {
  const { intake, status, admin, file } = handlers(t);
  const key = randomUUID();
  const submitted = await intake(request(publicPath, 'POST', draft, { 'idempotency-key': key }));
  assert.equal(submitted.status, 201);
  const { reference } = (await submitted.json()).receipt;
  const lookup = (trackingCode = key) => status(request(publicPath + '/status', 'POST', { reference, trackingCode }));
  assert.equal((await (await lookup()).json()).receipt.status, 'review-pending');
  assert.equal((await lookup(randomUUID())).status, 404);
  const decision = { reference, decision: 'approved', evidence: 'Verified against synthetic licence register.' };
  assert.equal((await admin.PATCH(request(adminPath, 'PATCH', { ...decision, evidence: ' ' }))).status, 400);
  assert.equal((await admin.PATCH(request(adminPath, 'PATCH', { ...decision, reviewerId: 'forged' }))).status, 400);
  const accepted = await admin.PATCH(request(adminPath, 'PATCH', decision));
  assert.equal(accepted.status, 200);
  const approved = (await accepted.json()).receipt;
  assert.equal(approved.status, 'approved');
  assert.ok(Number.isFinite(Date.parse(approved.reviewedAt)));
  assert.deepEqual((await (await lookup()).json()).receipt, approved);
  assert.deepEqual(Object.keys(approved).sort(), ['mode', 'receivedAt', 'reference', 'reviewedAt', 'status']);
  const saved = (await (await admin.GET(request(adminPath + '?status=approved'))).json()).applications;
  assert.equal(saved.length, 1);
  assert.equal(saved[0].evidence, decision.evidence);
  assert.deepEqual((await (await admin.PATCH(request(adminPath, 'PATCH', decision))).json()).receipt, approved);
  assert.equal((await admin.PATCH(request(adminPath, 'PATCH', { ...decision, decision: 'rejected' }))).status, 409);
  const replay = await intake(request(publicPath, 'POST', draft, { 'idempotency-key': key }));
  assert.equal(replay.status, 200);
  assert.deepEqual((await replay.json()).receipt, approved);
  const { DatabaseSync } = process.getBuiltinModule('node:sqlite');
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    assert.deepEqual({ ...db.prepare('SELECT status, reviewer_id, organization_id FROM agency_application_reviews').get() },
      { status: 'approved', reviewer_id: original.user.id, organization_id: original.organizationId });
    assert.equal(db.prepare('SELECT status FROM agency_applications').get().status, 'review-pending');
  } finally { db.close(); }
});

test('unlicensed rejection is final and a new corrected application can be submitted', async t => {
  const { intake, status, admin } = handlers(t);
  const key = randomUUID();
  const unlicensed = { ...draft, details: { ...draft.details, licence: '' } };
  const response = await intake(request(publicPath, 'POST', unlicensed, { 'idempotency-key': key }));
  const { reference } = (await response.json()).receipt;
  assert.equal((await admin.PATCH(request(adminPath, 'PATCH', {
    reference, decision: 'approved', evidence: 'Synthetic evidence',
  }))).status, 422);
  const rejected = await admin.PATCH(request(adminPath, 'PATCH', {
    reference, decision: 'rejected', evidence: 'Licence evidence missing',
  }));
  assert.equal(rejected.status, 200);
  assert.equal((await (await status(request(publicPath + '/status', 'POST', { reference, trackingCode: key }))).json()).receipt.status, 'rejected');
  const resubmitted = await intake(request(publicPath, 'POST', draft, { 'idempotency-key': randomUUID() }));
  assert.equal(resubmitted.status, 201);
  assert.notEqual((await resubmitted.json()).receipt.reference, reference);
});

test('a changed key cannot duplicate a licence or an unfinished application or reveal its receipt', async t => {
  const { intake } = handlers(t);
  const send = data => intake(request(publicPath, 'POST', data, { 'idempotency-key': randomUUID() }));
  assert.equal((await send(draft)).status, 201);
  const changedIdentity = await send({ ...draft, details: {
    ...draft.details, name: 'Different fixture name', email: 'other@example.test', licence: ' rl 123 ',
  } });
  assert.equal(changedIdentity.status, 409);
  assert.deepEqual(await changedIdentity.json(), { error: 'DUPLICATE_APPLICATION' });
  assert.equal((await send({ ...draft, details: { ...draft.details, licence: '' } })).status, 409);
  assert.equal((await send({ ...draft, details: { ...draft.details, type: 'travel' } })).status, 201);
});

test('different submission keys racing the same licence still produce one application', async t => {
  const file = storageFixture(t);
  const moduleUrl = new URL('../../src/lib/marketplace/local-partner-intake.mjs', import.meta.url).href;
  const code = `
    const { parentPort, workerData } = require('node:worker_threads');
    import(workerData.moduleUrl).then(({ saveLocalApplication, DuplicateApplication }) => {
      try {
        saveLocalApplication(workerData.key, workerData.draft, workerData.file);
        parentPort.postMessage('created');
      } catch (error) {
        if (!(error instanceof DuplicateApplication)) throw error;
        parentPort.postMessage('duplicate');
      }
    });`;
  const writes = await Promise.all(Array.from({ length: 3 }, () => new Promise((resolve, reject) => {
    const worker = new Worker(code, { eval: true, workerData: { moduleUrl, key: randomUUID(), draft, file } });
    worker.once('message', resolve);
    worker.once('error', reject);
  })));
  assert.deepEqual(writes.sort(), ['created', 'duplicate', 'duplicate']);
  assert.equal(store.listLocalApplications('review-pending', 0, file).applications.length, 1);
});

test('unverified Master sessions, delegation, cross-origin requests and hosted settings cannot review', async t => {
  let actor; let calls = 0;
  const { admin, status } = handlers(t, async () => {
    calls++;
    if (!actor) throw new AccessError(401, 'SIGN_IN_REQUIRED');
    return actor;
  });
  assert.equal((await admin.GET(request(adminPath))).status, 401);
  actor = { ...original, masterStaffId: '19', organizationId: randomUUID() };
  assert.equal((await admin.GET(request(adminPath))).status, 403);
  assert.equal((await admin.PATCH(request(adminPath, 'PATCH', {}))).status, 403);
  assert.equal((await admin.PATCH(request(adminPath, 'PATCH', {}, { origin: 'http://other.test' }))).status, 403);
  assert.equal((await admin.GET(request(adminPath, 'GET', undefined, { 'sec-fetch-site': 'cross-site' }))).status, 403);
  assert.equal((await status(request(publicPath + '/status', 'POST', {}, { origin: 'http://other.test' }))).status, 403);
  assert.equal(calls, 3);
  const hosted = handlers(t, async () => { assert.fail('hosted request reached authorization'); }, { NODE_ENV: 'production' });
  assert.equal((await hosted.admin.GET(request(adminPath))).status, 403);
  assert.equal((await hosted.intake(request(publicPath, 'POST', draft))).status, 403);
  assert.equal((await hosted.status(request(publicPath + '/status', 'POST', {}))).status, 403);
});

test('existing v1 receipts remain available, participate in duplicate checks, and can be reviewed', t => {
  const file = storageFixture(t);
  const key = randomUUID();
  const reference = 'PL-AG-A000000000000001';
  const { DatabaseSync } = process.getBuiltinModule('node:sqlite');
  const db = new DatabaseSync(file);
  try {
    db.exec('CREATE TABLE agency_applications (submission_key TEXT PRIMARY KEY, reference TEXT NOT NULL UNIQUE, schema_version INTEGER NOT NULL, status TEXT NOT NULL, received_at TEXT NOT NULL, application_json TEXT NOT NULL)');
    db.prepare('INSERT INTO agency_applications VALUES (?, ?, 1, ?, ?, ?)')
      .run(key, reference, 'review-pending', '2026-01-01T00:00:00.000Z', JSON.stringify(draft));
  } finally { db.close(); }
  assert.throws(() => store.saveLocalApplication(randomUUID(), draft, file), store.DuplicateApplication);
  assert.equal(store.saveLocalApplication(key, draft, file).receipt.reference, reference);
  store.reviewLocalApplication({ reference, decision: 'rejected', evidence: 'Synthetic reason',
    reviewerId: original.user.id, organizationId: original.organizationId }, file);
  assert.equal(store.readLocalApplicationStatus(reference, key, file).status, 'rejected');
});

test('100 distinct organisations stay independent and review pages are bounded', t => {
  const file = storageFixture(t);
  for (let i = 1; i <= 101; i++) {
    store.saveLocalApplication(randomUUID(), { ...draft, details: {
      ...draft.details, name: 'Fixture Agency ' + i, licence: 'RL-' + i,
    } }, file);
  }
  const pages = Array.from({ length: 6 }, (_, page) => store.listLocalApplications('review-pending', page, file));
  assert.deepEqual(pages.map(page => page.applications.length), [20, 20, 20, 20, 20, 1]);
  assert.equal(new Set(pages.flatMap(page => page.applications.map(row => row.reference))).size, 101);
  assert.equal(pages.at(-1).hasMore, false);
  assert.deepEqual(store.listLocalApplications('approved', 0, file), { applications: [], hasMore: false });
});

test('needs-information is derived, draft is stable and the private tracker shares field labels only', async t => {
  const { intake, status, admin, file } = handlers(t);
  const key = randomUUID();
  const submitted = await intake(request(publicPath, 'POST', { ...draft, details: { ...draft.details, licence: 'N/A' } },
    { 'idempotency-key': key }));
  assert.equal(submitted.status,201);
  const { receipt } = await submitted.json();
  assert.equal(receipt.status,'needs-information');
  assert.deepEqual(receipt.informationRequired,['licence']);
  const lookup = (trackingCode, reference = receipt.reference) => status(request(publicPath+'/status','POST',{reference,trackingCode}));
  assert.equal((await lookup(randomUUID())).status,404);
  assert.equal((await lookup(key,'PL-AG-F000000000000001')).status,404);
  const tracked = await lookup(key);
  assert.match(tracked.headers.get('cache-control'),/no-store/);
  assert.deepEqual((await tracked.json()).receipt,receipt);
  assert.deepEqual(Object.keys(receipt).sort(),['informationRequired','mode','receivedAt','reference','status']);
  const queue=async state=>(await (await admin.GET(request(adminPath+'?status='+state))).json()).applications;
  const [row] = await queue('needs-information');
  assert.equal((await queue('review-pending')).length,0);
  assert.deepEqual(row.notificationDraft,{key:receipt.reference+':information-required',kind:'information-required',audience:'original-master'});
  assert.deepEqual((await queue('needs-information'))[0].notificationDraft,row.notificationDraft);
  assert.equal((await admin.PATCH(request(adminPath,'PATCH',{
    reference:receipt.reference, decision:'approved', evidence:'Fixture registry entry 44',
  }))).status,422);
  const db=new (process.getBuiltinModule('node:sqlite').DatabaseSync)(file,{readOnly:true});
  try {
    assert.equal(db.prepare('SELECT status FROM agency_applications').get().status,'review-pending');
    assert.equal(db.prepare('SELECT count(*) AS count FROM agency_application_reviews').get().count,0);
  } finally { db.close(); }
});

test('approval requires a meaningful human verification reference and resolves the review draft', async t => {
  const { intake, admin } = handlers(t);
  const created=await intake(request(publicPath,'POST',draft,{ 'idempotency-key':randomUUID() }));
  const { receipt:{reference} }=await created.json();
  const get=async state=>(await (await admin.GET(request(adminPath+'?status='+state))).json()).applications;
  assert.equal((await get('review-pending'))[0].notificationDraft.kind,'review-required');
  const approve=evidence=>admin.PATCH(request(adminPath,'PATCH',{reference,decision:'approved',evidence}));
  for(const evidence of ['N/A','verified','০','---']){
    const response=await approve(evidence);
    assert.equal(response.status,422);
    assert.equal((await response.json()).error,'VERIFICATION_REFERENCE_REQUIRED');
  }
  assert.equal((await approve('Fixture register: RL-123')).status,200);
  assert.equal((await get('approved'))[0].notificationDraft,null);
  assert.equal((await get('review-pending')).length,0);
});

test('legacy placeholder identity participates in duplicate prevention without merging independent agencies', t => {
  const file=storageFixture(t);
  const first=store.saveLocalApplication(randomUUID(),{...draft,details:{...draft.details,licence:'N/A'}},file).receipt;
  const db=new (process.getBuiltinModule('node:sqlite').DatabaseSync)(file);
  try { db.prepare('UPDATE agency_application_identities SET licence_key = ? WHERE reference = ?').run('recruiting:n/a',first.reference); }
  finally { db.close(); }
  assert.throws(()=>store.saveLocalApplication(randomUUID(),draft,file),store.DuplicateApplication);
  const other=store.saveLocalApplication(randomUUID(),{...draft,details:{...draft.details,name:'Other Fixture Recruitment',licence:'n/a'}},file);
  assert.equal(other.receipt.status,'needs-information');
  assert.notEqual(other.receipt.reference,first.reference);
});

test('meaningful identity checks apply to new intake and preserve exact legacy key replays', async t => {
  const { intake, file }=handlers(t);
  const legacy={...draft,details:{...draft.details,name:'---'}};
  const submit=(data,key)=>intake(request(publicPath,'POST',data,{ 'idempotency-key':key }));
  const invalid=await submit(legacy,randomUUID());
  assert.equal(invalid.status,422);
  assert.deepEqual(await invalid.json(),{error:'INVALID_APPLICATION',field:'name'});
  const key=randomUUID(),reference='PL-AG-F000000000000001';
  const db=new (process.getBuiltinModule('node:sqlite').DatabaseSync)(file);
  try { db.prepare('INSERT INTO agency_applications VALUES (?,?,1,?,?,?)')
    .run(key,reference,'review-pending','2026-01-01T00:00:00.000Z',JSON.stringify(legacy)); }
  finally { db.close(); }
  const replay=await submit(legacy,key);
  assert.equal(replay.status,200);
  const {receipt}=await replay.json();
  assert.equal(receipt.reference,reference);
  assert.deepEqual(receipt.informationRequired,['name']);
});

test('cursor pages stay bounded and stable when a newer application enters the queue', async t => {
  const {admin,file}=handlers(t);
  const save=index=>store.saveLocalApplication(randomUUID(),{...draft,details:{...draft.details,
    name:'Fixture Agency '+index,licence:'RL-'+index}},file).receipt.reference;
  for(let i=1;i<=101;i++)save(i);
  const path=adminPath+'?status=review-pending';
  const get=async cursor=>{
    const response=await admin.GET(request(path+(cursor?'&cursor='+encodeURIComponent(cursor):'')));
    assert.equal(response.status,200);
    return response.json();
  };
  const first=await get();
  assert.ok(application.parseApplicationReviewCursor(first.nextCursor));
  const added=save(102);
  const db=new (process.getBuiltinModule('node:sqlite').DatabaseSync)(file);
  try { db.prepare('UPDATE agency_applications SET received_at=? WHERE reference=?').run('2099-01-01T00:00:00.000Z',added); }
  finally { db.close(); }
  const pages=[first];
  while(pages.at(-1).hasMore && pages.length<8)pages.push(await get(pages.at(-1).nextCursor));
  assert.deepEqual(pages.map(page=>page.applications.length),[20,20,20,20,20,1]);
  const refs=pages.flatMap(page=>page.applications.map(row=>row.reference));
  assert.equal(new Set(refs).size,101);
  assert.ok(!refs.includes(added));
  assert.equal((await get()).applications[0].reference,added);
  assert.equal((await admin.GET(request(path+'&cursor=bad'))).status,400);
  assert.equal((await admin.GET(request(path+'&page=1&cursor='+encodeURIComponent(first.nextCursor)))).status,400);
});
