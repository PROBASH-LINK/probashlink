import test from 'node:test';
import assert from 'node:assert/strict';
import ts from 'typescript';
import { readFileSync } from 'node:fs';
const { outputText } = ts.transpileModule(
  readFileSync(new URL('../../src/lib/medical/partner-recruitment.ts', import.meta.url), 'utf8'),
  {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  },
);
const { recommendPartnerRecruitment } = await import(
  'data:text/javascript;base64,' + Buffer.from(outputText).toString('base64')
);
test('recruitment recommendations use capacity and evidenced demand without taking advertising actions', () => {
  const policy = { targetSpareCapacity: 4, repeatedFailures: 3, highDemand: 6 };
  const district = {
    openDemand: 8,
    eligiblePartners: 2,
    remainingCapacity: 12,
    verifiedAssignmentFailures: 0,
  };
  for (const [patch, expected] of [
    [{}, 'pause_recruitment'],
    [{ eligiblePartners: 0 }, 'no_eligible_partner'],
    [{ remainingCapacity: 7 }, 'capacity_gap'],
    [{ remainingCapacity: 8 }, 'high_demand'],
    [{ verifiedAssignmentFailures: 3 }, 'repeated_assignment_failures'],
    [{ openDemand: null }, 'review_missing_evidence'],
  ])
    assert.equal(recommendPartnerRecruitment({ ...district, ...patch }, policy), expected);
});
function loadModule(path, dependencies = {}) {
  const { outputText } = ts.transpileModule(readFileSync(new URL(path, import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const result = { exports: {} };
  Function(
    'module',
    'exports',
    'require',
    outputText,
  )(result, result.exports, (name) => {
    if (!Object.hasOwn(dependencies, name)) throw new Error('Unexpected test import ' + name);
    return dependencies[name];
  });
  return result.exports;
}

test('nationwide coverage has 64 unique named districts and excludes pending or expired capacity', () => {
  const districts = loadModule('../../src/lib/bangladesh-districts.ts');
  const upazilas = loadModule('../../src/lib/medical/partner-upazilas.ts');
  const geography = loadModule('../../src/lib/medical/partner-geography.ts', {
    '../bangladesh-districts': districts,
    './partner-upazilas': upazilas,
  });
  const registry = loadModule('../../src/lib/medical/partner-registry.ts', {
    './partner-geography': geography,
  });
  const { summarizePartnerCoverage } = loadModule('../../src/lib/medical/partner-coverage.ts', {
    './partner-geography': geography,
    './partner-registry': registry,
    './partner-recruitment': { recommendPartnerRecruitment },
  });
  assert.equal(new Set(geography.partnerDistricts.map((row) => row.division)).size, 8);
  assert.equal(new Set(geography.partnerDistricts.map((row) => row.district)).size, 64);
  assert.ok(geography.partnerDistricts.every((row) => row.divisionBn && row.districtBn));
  assert.ok(geography.partnerDistricts.every((row) => geography.partnerUpazilas[row.district]?.length));
  assert.ok(geography.partnerUpazilas.Dhaka.includes('সাভার'));
  const base = {
    partnerId: 'PARTNER-1',
    state: 'active',
    verification: { identity: true, license: true, expiresOn: '2026-12-01' },
    capabilities: ['document_collection'],
    coverageDistricts: ['Dhaka', 'Gazipur'],
    availability: { available: true, opens: '00:00', closes: '24:00', capacity: 3 },
    tasks: [],
  };
  const rows = summarizePartnerCoverage(
    [
      base,
      { ...base, partnerId: null, state: 'submitted', coverageDistricts: ['Barguna'] },
      {
        ...base,
        partnerId: 'PARTNER-2',
        coverageDistricts: ['Rangpur'],
        verification: { ...base.verification, expiresOn: '2026-11-01' },
      },
    ],
    Date.parse('2026-11-25T00:00:00Z'),
  );
  assert.equal(rows.find((row) => row.district === 'Dhaka').availablePartners, 1);
  assert.equal(rows.find((row) => row.district === 'Gazipur').remainingCapacity, 3);
  assert.equal(rows.find((row) => row.district === 'Barguna').coverage, 'pending');
  assert.equal(rows.find((row) => row.district === 'Rangpur').coverage, 'uncovered');
  assert.equal(rows.find((row) => row.district === 'Rangpur').remainingCapacity, 0);
});
