import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { linkSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const verifier = fileURLToPath(new URL('../../scripts/verify-agency-storage-restore.py', import.meta.url));
const hash = value => createHash('sha256').update(value).digest('hex');
const ref = 'abcdefghijklmnopqrst';
const bucket = 'private-proof';
const objectPath = 'folder/নমুনা #1.txt';
const bytes = Buffer.from('synthetic-only');
const id = '6bc7dd61-ea00-42b1-b30e-0dd32b4dbda2';

function setup(t, { contentHash = null, duplicate = false } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'probashlink-storage-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const evidence = join(dir, 'evidence');
  mkdirSync(evidence);
  const obj = { project: ref, bucket, path_sha256: hash(objectPath), object_id: id,
    metadata_bytes: String(bytes.length), content_sha256: contentHash };
  const documents = {
    'projects.json': { srp: { project_ref: ref, storage_objects: 1, buckets: 2 } },
    [ref + '-catalog.json']: { bucket: { [bucket]: 'f/1', empty: 'f/0' } },
    'file-map.json': duplicate ? [obj, obj] : [obj],
  };
  let sums = '';
  for (const [name, document] of Object.entries(documents)) {
    const json = JSON.stringify(document);
    writeFileSync(join(evidence, name), json);
    sums += hash(json) + '  ' + name + '\n';
  }
  writeFileSync(join(evidence, 'SHA256SUMS'), sums);
  const [captured, restored] = ['capture', 'restore'].map(name => join(dir, name));
  const file = base => join(base, ref, bucket, objectPath);
  for (const base of [captured, restored]) {
    mkdirSync(join(base, ref, bucket, 'folder'), { recursive: true });
    mkdirSync(join(base, ref, 'empty'));
    writeFileSync(file(base), bytes);
  }
  function run(...args) {
    return spawnSync(process.env.PROBASH_TEST_PYTHON || 'python3', [verifier, evidence, 'srp', '--manifest-sha256', hash(sums), ...args],
      { encoding: 'utf-8' });
  }
  const verify = () => run('--captured-base', captured, '--restored-base', restored);
  return { captured, restored, evidence, file, run, verify };
}

test('catalog-only results distinguish metadata from independently compared bytes', t => {
  const { run, verify } = setup(t, { contentHash: hash(bytes) });
  const inventory = run();
  assert.equal(inventory.status, 0, inventory.stderr);
  assert.equal(JSON.parse(inventory.stdout).verification, 'metadata_only');
  assert.equal(JSON.parse(inventory.stdout).verified_objects, 0);
  for (let i = 0; i < 2; i++) {
    const result = verify();
    assert.equal(result.status, 0, result.stderr);
    assert.equal(JSON.parse(result.stdout).verified_bytes, bytes.length);
    assert.equal(JSON.parse(result.stdout).verified_objects, 1);
    assert.equal(JSON.parse(result.stdout).catalog_content_checksums, 1);
  }
});

test('same-size byte differences fail and sensitive paths are omitted from output', t => {
  const { file, restored, verify } = setup(t);
  writeFileSync(file(restored), Buffer.alloc(bytes.length));
  const result = verify();
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Restored bytes differ/);
  assert.doesNotMatch(result.stderr, /folder|নমুনা/);
});

test('missing objects, unexpected extra objects and missing empty buckets fail', t => {
  const { file, restored, verify } = setup(t);
  rmSync(file(restored));
  assert.match(verify().stderr, /Missing expected objects/);
  writeFileSync(file(restored), bytes);
  const unexpected = join(restored, ref, bucket, 'unexpected');
  writeFileSync(unexpected, bytes);
  assert.match(verify().stderr, /Unlisted or duplicate/);
  rmSync(unexpected);
  rmSync(join(restored, ref, 'empty'), { recursive: true });
  assert.match(verify().stderr, /Bucket listing incomplete/);
});

test('a second pathname or a link to capture cannot stand in for independent file restoration', t => {
  const { captured, restored, file, run, verify } = setup(t);
  assert.match(run('--captured-base', captured, '--restored-base', captured).stderr, /independent/);
  rmSync(file(restored));
  linkSync(file(captured), file(restored));
  assert.match(verify().stderr, /share underlying files/);
  rmSync(file(restored));
  symlinkSync(file(captured), file(restored));
  assert.match(verify().stderr, /Non-regular/);
});

test('catalog drift, duplicate objects and inconsistent source checksums block verification', t => {
  const one = setup(t);
  writeFileSync(join(one.evidence, 'projects.json'), '{}');
  assert.match(one.verify().stderr, /Evidence checksum differs/);
  assert.match(setup(t, { duplicate: true }).verify().stderr, /Duplicate object binding/);
  assert.match(setup(t, { contentHash: hash('other') }).verify().stderr, /Captured content checksum differs/);
});

test('one mirror, wrong project directory and an incorrect evidence boundary are rejected', t => {
  const { captured, restored, run, verify } = setup(t);
  assert.match(run('--captured-base', captured).stderr, /Both local byte trees/);
  rmSync(join(restored, ref), { recursive: true });
  assert.match(verify().stderr, /Project mirror unavailable/);
  assert.match(run('--manifest-sha256', hash('different')).stderr, /manifest checksum differs/);
});
