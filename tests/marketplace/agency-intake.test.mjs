import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Worker } from 'node:worker_threads';
import { parsePartnerApplication } from '../../src/lib/marketplace/agency-application.ts';
import { isLocalIntakeRequest, saveLocalApplication, SubmissionConflict, validSubmissionKey } from '../../src/lib/marketplace/local-partner-intake.mjs';

const draft = { details: { name: 'Fictional partner', type: 'travel', licence: '', person: 'Test contact', phone: '+১২৩৪৫৬৭৮৯', email: 'sample@example.test', address: 'Example office' }, consent: true, countries: ['qatar', 'kuwait'], works: ['construction'], notes: '' };
const ids = { countries: ['qatar', 'kuwait'], works: ['construction'] };
const parsed = raw => parsePartnerApplication(raw, ids);
const valid = parsed(draft).application;
const local = 'http://localhost:3000';
const request = (headers = {}, url = local) => new Request(url + '/api/marketplace/agency-applications', {
  method: 'POST', headers: { host: 'localhost:3000', origin: local, 'sec-fetch-site': 'same-origin', ...headers },
});

test('valid input normalises whitespace and selections into a stable application', () => {
  assert.deepEqual(parsed({ ...draft, details: { ...draft.details, name: '  Fictional partner ' }, countries: ['kuwait','qatar'] }).application, valid);
  assert.deepEqual(Object.keys(valid), ['details','countries','works','notes','consent']);
});

test('validation rejects unconsented, malformed, overlong, unknown and role/approval-bearing input', () => {
  for (const patch of [null, [], { ...draft, consent: 'true' }, { ...draft, consent: false }, { ...draft, countries: [] },
    { ...draft, works: ['unknown'] }, { ...draft, countries: ['kuwait','kuwait'] }, { ...draft, notes: 'x'.repeat(701) },
    { ...draft, status: 'approved' }, { ...draft, details: { ...draft.details, agencyOwner: 'staff' } }]) {
    assert.ok('field' in parsed(patch));
  }
  for (const [field, value] of [['name',' '],['type','unsupported'],['person',[]],['phone','abc'],['email','bad@'],['address','x'.repeat(401)]]) {
    assert.equal(parsed({ ...draft, details:{...draft.details,[field]:value} }).field, field);
  }
});

test('gate requires development, an exact loopback Origin/Host/port and consistent proxy headers', () => {
  const env = { NODE_ENV: 'development' };
  assert.ok(isLocalIntakeRequest(request(), env));
  assert.ok(isLocalIntakeRequest(request({host:'127.0.0.1:3000',origin:'http://127.0.0.1:3000'}), env));
  for (const headers of [{host:'example.test'},{origin:'null'},{origin:'http://localhost:3020'},{'sec-fetch-site':'cross-site'},{'x-forwarded-host':'example.test'},{'x-forwarded-proto':'https'},{'x-forwarded-for':'192.0.2.10'},{forwarded:'for=192.0.2.10'}]) {
    assert.equal(isLocalIntakeRequest(request(headers),env),false);
  }
  for (const values of [{ NODE_ENV:'production' },{...env, VERCEL:'1'},{...env, VERCEL_ENV:'preview'},{...env, NETLIFY:'true'}]) {
    assert.equal(isLocalIntakeRequest(request(),values),false);
  }
  assert.ok(validSubmissionKey(randomUUID()));
  assert.equal(validSubmissionKey('../receipt'), false);
});

test('independent workers racing the same key produce one row and the same pending receipt', async () => {
  const dir = mkdtempSync(join(tmpdir(),'pl-agency-test-'));
  const file = join(dir,'intake.sqlite');
  const key = randomUUID();
  const moduleUrl = new URL('../../src/lib/marketplace/local-partner-intake.mjs', import.meta.url).href;
  const code = `const { parentPort, workerData } = require('node:worker_threads');
    import(workerData.moduleUrl).then(({saveLocalApplication})=>parentPort.postMessage(saveLocalApplication(workerData.key,workerData.valid,workerData.file)));`;
  try {
    const writes = await Promise.all(Array.from({length:6},()=>new Promise((resolve,reject)=>{
      const worker = new Worker(code,{eval:true,workerData:{moduleUrl,key,valid,file}});
      worker.once('message',resolve);
      worker.once('error',reject);
    })));
    assert.equal(writes.filter(write=>write.created).length,1);
    const first = writes[0].receipt;
    for (const write of writes) assert.deepEqual(write.receipt,first);
    assert.match(first.reference,/^PL-AG-[A-F0-9]{16}$/);
    assert.equal(first.status,'needs-information');
    assert.deepEqual(first.informationRequired,['licence']);
    assert.equal(first.mode,'local-demo');
    assert.equal(statSync(file).mode & 0o777,0o600);
    assert.throws(()=>saveLocalApplication(key,{...valid,notes:'changed'},file),SubmissionConflict);
    const db = new (process.getBuiltinModule('node:sqlite').DatabaseSync)(file,{readOnly:true});
    try {
      const row = db.prepare('SELECT COUNT(*) AS rows, status, application_json, schema_version FROM agency_applications').get();
      assert.equal(row.rows,1);assert.equal(row.status,'review-pending');assert.equal(row.schema_version,1);
      assert.deepEqual(JSON.parse(row.application_json),valid);
    } finally { db.close(); }
  } finally { rmSync(dir,{recursive:true,force:true}); }
});

test('a storage failure produces no receipt and the same request can retry on a working store', () => {
  const dir = mkdtempSync(join(tmpdir(),'pl-agency-failure-'));
  const key = randomUUID();
  try {
    assert.throws(()=>saveLocalApplication(key,valid,dir));
    const file = join(dir,'recovered.sqlite');
    assert.equal(saveLocalApplication(key,valid,file).created,true);
    assert.equal(saveLocalApplication(key,valid,file).created,false);
  } finally { rmSync(dir,{recursive:true,force:true}); }
});
