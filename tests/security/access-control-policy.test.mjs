import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
import * as registry from '../../src/lib/access-control/registry.ts';

const source = readFileSync(new URL('../../src/lib/access-control/policy.ts', import.meta.url), 'utf8');
const {outputText} = ts.transpileModule(source, {compilerOptions: {
  target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS,
}});
const exports = {};
vm.runInNewContext(outputText, {exports, require(path) {
  assert.equal(path, './registry');
  return registry;
}});
const {authorizeAction, effectivePermissions} = exports;
const {roles, dashboardForRole, isPermissionKey, permissionKeys, permissionTargets} = registry;

const agency = 'fixture-agency-a';
const user = 'fixture-auth-user';
const assigned = {assignedUserIds: [user]};
const own = {ownerUserId: user};
const team = {teamLeaderUserIds: [user]};
const confirmed = {confirmed: true};
function actor(role, permissions = permissionKeys, agencyId = agency) {
  return {role, userId: user, agencyId, platformMaster: false, permissions};
}
function subject(kind, evidence = {}, agencyId = agency) {
  return {agencyId, record: {id: 'fixture-record', agencyId, kind, ...evidence}};
}

test('seven roles, five dashboards, every required action and no implicit legacy mappings', () => {
  assert.equal(roles.length, 7);
  assert.equal(new Set(Object.values(dashboardForRole)).size, 5);
  assert.deepEqual(roles.filter(role => dashboardForRole[role] === 'staff'), ['finance_staff', 'operations_staff', 'team_leader']);
  for (const role of ['Admin', 'Staff', 'Agent', 'Remote Staff', 'HR Manager', 'IT Staff', 'constructor', '__proto__']) {
    assert.equal(registry.isTargetRole(role), false);
    assert.equal(effectivePermissions(actor(role)).length, 0);
  }
  const actions = ['view', 'create', 'edit', 'approve', 'reject', 'delete', 'export', 'verify', 'assign', 'configure', 'delegate', 'revoke', 'audit'];
  assert.deepEqual(new Set(permissionKeys.map(key => key.split('.').at(-1))), new Set(actions));
  assert.equal(isPermissionKey('audit.delete'), false);
  assert.equal(isPermissionKey('constructor'), false);
});

test('only verified Master gets the full registry; every action retains its target and integrity checks', () => {
  const master = {...actor('master_admin', [], null), platformMaster: true};
  assert.deepEqual(Array.from(effectivePermissions(master)), permissionKeys.filter(key => key !== 'document.delete'));
  assert.equal(effectivePermissions({...master, platformMaster: false}).length, 0);
  assert.equal(effectivePermissions({...master, userId: ' '}).length, 0);
  for (const key of permissionKeys) {
    const kind = permissionTargets[key];
    const target = kind === 'platform' ? {agencyId: null} : kind === 'agency' ? {agencyId: agency} : subject(kind);
    assert.equal(authorizeAction(master, key, target, confirmed), key !== 'document.delete', key);
    if (registry.confirmationRequired.has(key)) assert.equal(authorizeAction(master, key, target), false, key);
  }
  for (let i = 0; i < 128; i++) assert.equal(authorizeAction(master, 'passport.view', subject('passport', {}, 'agency-' + i)), true);
  assert.equal(authorizeAction(master, 'platform.configure', {agencyId: agency}, confirmed), false);
  assert.equal(authorizeAction(master, 'audit.delete', subject('audit-event'), confirmed), false);
});

test('Central and Agency Admin isolate their selected explicit agency grant among 128 agencies', () => {
  for (const role of ['central_admin', 'agency_admin']) {
    const authority = actor(role, ['passport.view', 'platform.configure', 'agency.assign'], 'agency-73');
    for (let i = 0; i < 128; i++) {
      assert.equal(authorizeAction(authority, 'passport.view', subject('passport', {}, 'agency-' + i)), i === 73);
    }
    assert.equal(authorizeAction(authority, 'passport.edit', subject('passport', {}, 'agency-73')), false);
    assert.equal(authorizeAction(authority, 'agency.assign', {agencyId: 'agency-73'}, confirmed), false);
    assert.equal(authorizeAction(authority, 'platform.configure', {agencyId: null}, confirmed), false);
  }
  assert.equal(effectivePermissions(actor('central_admin', ['agency.view'], null)).length, 0);
});

test('Finance Staff requires assignment, separate approval/adjustment grants and personal audit ownership', () => {
  const finance = actor('finance_staff', ['finance.receipt.view', 'finance.receipt.create', 'audit.view', 'passport.view']);
  assert.deepEqual(Array.from(effectivePermissions(finance)).sort(), ['audit.view', 'finance.receipt.create', 'finance.receipt.view']);
  assert.equal(authorizeAction(finance, 'finance.receipt.view', subject('receipt', assigned)), true);
  assert.equal(authorizeAction(finance, 'finance.receipt.view', subject('receipt')), false);
  assert.equal(authorizeAction(finance, 'finance.receipt.create', subject('passport', assigned), confirmed), true);
  assert.equal(authorizeAction(finance, 'finance.receipt.create', {agencyId: agency}, confirmed), false);
  const payment = subject('receipt', assigned);
  assert.equal(authorizeAction(finance, 'finance.payment.approve', payment, confirmed), false);
  const approver = actor('finance_staff', ['finance.payment.approve']);
  assert.equal(authorizeAction(approver, 'finance.payment.approve', payment), false);
  assert.equal(authorizeAction(approver, 'finance.payment.approve', payment, confirmed), true);
  assert.equal(authorizeAction(approver, 'finance.adjustment.create', subject('finance-account', assigned), confirmed), false);
  assert.equal(authorizeAction(finance, 'audit.view', subject('audit-event', own)), true);
  assert.equal(authorizeAction(finance, 'audit.view', subject('audit-event', assigned)), false);
});

test('Operations Staff requires matching record type, agency and assignment for each action', () => {
  const operations = actor('operations_staff', ['passport.view', 'document.view', 'finance.receipt.view', 'platform.configure']);
  assert.equal(authorizeAction(operations, 'passport.view', subject('passport', assigned)), true);
  assert.equal(authorizeAction(operations, 'passport.view', {agencyId: agency}), false);
  assert.equal(authorizeAction(operations, 'passport.view', subject('passport', own)), false);
  assert.equal(authorizeAction(operations, 'passport.view', subject('passport', {assignedUserIds: ['other']})), false);
  assert.equal(authorizeAction(operations, 'document.view', subject('passport', assigned)), false);
  assert.equal(authorizeAction(operations, 'passport.edit', subject('passport', assigned)), false);
  assert.equal(authorizeAction(operations, 'finance.receipt.view', subject('receipt', assigned)), false);
  const wrongAgency = subject('passport', assigned, 'other-agency');
  assert.equal(authorizeAction(operations, 'passport.view', {...wrongAgency, agencyId: agency}), false);
});

test('Team Leader only assigns team tasks, accesses team reporting and cannot edit applicants through team scope', () => {
  const leader = actor('team_leader');
  assert.equal(authorizeAction(leader, 'staff.task.assign', subject('task', team)), true);
  assert.equal(authorizeAction(leader, 'staff.task.assign', subject('task', own)), false);
  assert.equal(authorizeAction(leader, 'staff.task.view', subject('task', own)), true);
  assert.equal(authorizeAction(leader, 'report.view', subject('report', team)), true);
  assert.equal(authorizeAction(leader, 'report.view', subject('report', {teamLeaderUserIds: ['peer']})), false);
  assert.equal(authorizeAction(leader, 'passport.view', subject('passport', team)), true);
  assert.equal(authorizeAction(leader, 'passport.edit', subject('passport', team)), false);
  assert.equal(authorizeAction(leader, 'finance.payment.approve', subject('receipt', team), confirmed), false);
});

test('Marketing Staff only sees assigned marketing; selecting another role cannot combine authority', () => {
  const marketing = actor('marketing_staff');
  assert.equal(authorizeAction(marketing, 'inquiry.view', subject('inquiry', assigned)), true);
  assert.equal(authorizeAction(marketing, 'inquiry.view', subject('inquiry', {assignedUserIds: ['peer']})), false);
  assert.equal(authorizeAction(marketing, 'marketing.report.view', subject('marketing-report', assigned)), true);
  assert.equal(authorizeAction(marketing, 'finance.receipt.view', subject('receipt', assigned)), false);
  assert.equal(authorizeAction({...marketing, platformMaster: true}, 'document.view', subject('document', assigned)), false);
  assert.equal(authorizeAction(marketing, 'platform.configure', {agencyId: null}, confirmed), false);
  assert.equal(authorizeAction(actor('operations_staff'), 'inquiry.view', subject('inquiry', assigned)), false);
});

test('missing permission, empty record identity and unresolved ownership fail closed', () => {
  assert.equal(effectivePermissions(actor('finance_staff', [])).length, 0);
  for (const id of ['', ' ', null, undefined]) {
    assert.equal(authorizeAction(actor('agency_admin'), 'passport.view', subject('passport', {id})), false);
  }
  assert.equal(authorizeAction(actor('operations_staff'), 'passport.view', subject('passport')), false);
  assert.equal(authorizeAction(actor('operations_staff', ['unknown.permission']), 'passport.view', subject('passport', assigned)), false);
});

test('business document retention blocks deletion in menus and on the server for every role', () => {
  assert.equal(isPermissionKey('document.delete'), true);
  for (const role of roles) {
    const authority = {...actor(role), platformMaster: role === 'master_admin'};
    assert.equal(effectivePermissions(authority).includes('document.delete'), false);
    assert.equal(authorizeAction(authority, 'document.delete', subject('document', assigned), confirmed), false);
  }
});

test('audit permissions preserve personal, delegated team and confirmed export boundaries', () => {
  const granted = (role, permissions, target, key = 'audit.view', integrity) =>
    authorizeAction(actor(role, permissions), key, subject('audit-event', target), integrity);
  assert.equal(granted('team_leader', ['audit.view'], own), true);
  assert.equal(granted('team_leader', ['audit.view'], team), false);
  assert.equal(granted('team_leader', ['audit.view', 'audit.team.view'], team), true);
  assert.equal(granted('team_leader', ['audit.team.view'], team, 'audit.team.view'), false);
  assert.equal(granted('marketing_staff', ['audit.view'], own), false);
  assert.equal(granted('central_admin', ['audit.export'], {}, 'audit.export', confirmed), false);
  assert.equal(granted('agency_admin', ['audit.view', 'audit.export'], {}, 'audit.export'), false);
  assert.equal(granted('agency_admin', ['audit.view', 'audit.export'], {}, 'audit.export', confirmed), true);
});
