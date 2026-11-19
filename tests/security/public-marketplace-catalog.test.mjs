import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
import * as directory from '../../src/lib/companies/catalog.ts';
import * as taxonomy from '../../src/components/market/catalog.ts';
import * as examples from '../../src/components/market/demo-offerings.ts';

const path = new URL('../../src/components/market/public-catalog.server.ts', import.meta.url);
const code = ts.transpileModule(readFileSync(path, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const adapters = {
  'server-only': {}, '@/lib/companies/catalog': directory, './catalog': taxonomy, './demo-offerings': examples,
};
const scope = { exports: {}, require(id) { assert.ok(Object.hasOwn(adapters, id)); return adapters[id]; } };
vm.runInNewContext(code, scope);
const { readPublicCatalog, readPublicAgency } = scope.exports;
const now = Date.parse('2026-11-19T00:00:00Z');
const published = {
  id: 'fixture-service', state: 'published', visibility: 'public', source: 'local editorial fixture',
  publishedAt: '2026-11-01T00:00:00Z', validUntil: '2026-12-01T00:00:00Z',
  agency: 'srp', country: 'qatar', work: 'construction', bn: 'পরীক্ষার সেবা', en: 'Service fixture',
  applicantEmail: 'fixture@example.invalid', staffOwner: 'local-only', fee: 999, attachment: 'private-path',
};

test('only dated public service publications with a known directory relationship reach the public view', () => {
  const excluded = [
    { state: 'draft' }, { state: 'pending-review' }, { state: 'withdrawn' }, { visibility: 'private' },
    { source: '' }, { publishedAt: '2027-01-01' }, { validUntil: '2026-11-18' }, { validUntil: 'invalid' },
    { agency: 'new-applicant' }, { work: 'unknown-work' }, { country: 'unknown-country' }, { bn: '' },
  ].map((patch, i) => ({ ...published, id: 'hidden-' + i, ...patch }));
  const result = readPublicCatalog([...excluded, published, published], now);
  assert.equal(result.mode, 'published');
  assert.equal(result.offerings.length, 1);
  assert.deepEqual({ ...result.offerings[0] }, {
    id: 'fixture-service', agency: 'srp', country: 'qatar', work: 'construction',
    bn: 'পরীক্ষার সেবা', en: 'Service fixture', image: '/market/construction.webp',
  });
  assert.equal(readPublicCatalog(excluded, now).mode, 'demo');
});

test('empty publications preserve eleven labelled examples, each with a valid country, work and agency', () => {
  const result = readPublicCatalog();
  assert.equal(result.mode, 'demo');
  assert.equal(result.offerings.length, 11);
  assert.equal(new Set(result.offerings.map(item => item.id)).size, 11);
  for (const offering of result.offerings) {
    assert.ok(taxonomy.countries.some(c => c.id === offering.country));
    assert.ok(taxonomy.works.some(w => w.id === offering.work));
    assert.ok(readPublicAgency(offering.agency));
  }
});

test('public agency profiles expose only directory details and never materialize a pending applicant', () => {
  assert.equal(readPublicAgency('fixture-applicant'), null);
  const profile = readPublicAgency('srp');
  assert.deepEqual(Object.keys(profile).sort(), ['address', 'id', 'legalName', 'logo', 'registration']);
  assert.equal(profile.legalName, directory.companies.srp.name);
  assert.equal(readPublicAgency('ayman').registration, '');
});
