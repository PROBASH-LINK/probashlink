import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { checkPromotion } from './phase03-promotion-gate.mjs';

const hash = (data) => createHash('sha256').update(data).digest('hex');
const project = 'prj_VsGIedhOsnfMZeHAgCzOiF9WC6bq';
const team = 'team_NnzMh8DvqJhEDteZMeckR4dC';
const commit = '1'.repeat(40);
const tree = '2'.repeat(40);
const domain = 'probashlink.com';
const candidate = 'dpl_example';
const previous = 'dpl_prior';
const operator = 'fictional-release-operator';
const stageTime = Date.parse('2030-01-01T12:00:00Z');
const iso = (time) => new Date(time).toISOString();

function fixture() {
  const deployment = {
    id: candidate, projectId: project, ownerId: team, target: 'production', readyState: 'READY',
    url: 'probashlink-example-probashlink.vercel.app', createdAt: stageTime - 1000, ready: stageTime,
    gitSource: { type: 'github', repoId: 1125999039, sha: commit, ref: 'main' },
  };
  const routes = {
    ['/v9/projects/' + project]: { id: project, accountId: team, autoAssignCustomDomains: false, targets: { production: { id: previous } }, link: { productionBranch: 'main' } },
    ['/v13/deployments/' + candidate]: deployment,
    ['/v13/deployments/' + previous]: { ...deployment, id: previous },
    ['/v2/deployments/' + candidate + '/aliases']: { aliases: [] },
    ['/v4/aliases/' + domain]: { alias: domain, projectId: project, deployment: { id: previous }, updatedAt: stageTime - 2000 },
    '/v2/user': { user: { id: operator } },
  };
  const evidence = {
    kind: 'signed-in-staging', origin: 'https://' + deployment.url, projectId: project, environment: 'production',
    deploymentId: candidate, commit, tree, completedAt: iso(stageTime + 1000),
    checks: [{ name: 'authenticated-dashboard', verified: 5, result: 'pass' }],
  };
  const approval = {
    action: 'promote', projectId: project, domain, environment: 'production', operatorId: operator,
    deploymentId: candidate, rollbackId: previous, commit, tree,
    approvedAt: iso(stageTime + 2000), expiresAt: iso(stageTime + 20000),
    requiredChecks: ['authenticated-dashboard'],
  };
  return { routes, deployment, evidence, approval };
}

function run(change = () => {}) {
  const f = fixture();
  change(f);
  const evidenceBytes = Buffer.from(JSON.stringify(f.evidence));
  const approvalBytes = Buffer.from(JSON.stringify({ ...f.approval, acceptanceSha256: f.evidenceDigest ?? hash(evidenceBytes) }));
  return checkPromotion({ evidenceBytes, approvalBytes, approvedDigest: f.ownerDigest ?? hash(approvalBytes),
    clock: f.clock ?? (() => stageTime + 3000), gitTree: () => f.gitTree ?? tree, operatorId: operator,
    provider: async (path) => { assert.ok(Object.hasOwn(f.routes, path)); return f.routes[path]; },
  });
}

test('fresh owner-approved immutable staging passes with a READY rollback', async () => {
  assert.equal((await run()).deploymentId, candidate);
});
const failures = [
  ['unapproved bytes', f => { f.ownerDigest = '0'.repeat(64); }],
  ['substituted evidence', f => { f.evidenceDigest = '0'.repeat(64); }],
  ['incorrect Git tree', f => { f.gitTree = commit; }],
  ['unexpected deployment', f => { f.evidence.deploymentId = previous; }],
  ['missing signed-in checks', f => { f.evidence.checks = []; }],
  ['staging not yet accepted', f => { f.evidence.checks[0].result = 'pending'; }],
  ['empty test set', f => { f.evidence.checks[0].verified = 0; }],
  ['approval before acceptance', f => { f.approval.approvedAt = iso(stageTime); }],
  ['expired window', f => { f.approval.expiresAt = iso(stageTime + 3000); }],
  ['window expires during fetch', f => { let reads = 0; f.clock = () => stageTime + (++reads === 1 ? 3000 : 21000); }],
  ['selection from another Git branch', f => { f.deployment.gitSource.ref = 'draft'; }],
  ['preview uses different environment', f => { f.deployment.target = 'preview'; }],
  ['different immutable staging origin', f => { f.evidence.origin = 'https://other.example'; }],
  ['automatic domain assignment enabled', f => { f.routes['/v9/projects/' + project].autoAssignCustomDomains = true; }],
  ['unexpected canonical target', f => { f.routes['/v4/aliases/' + domain].deployment.id = candidate; }],
  ['manual cutover and reversal during staging', f => { f.routes['/v4/aliases/' + domain].updatedAt = stageTime + 1; }],
  ['another candidate alias already active', f => { f.routes['/v2/deployments/' + candidate + '/aliases'].aliases = [{ alias: 'www.probashlink.com' }]; }],
  ['project production already promoted', f => { f.routes['/v9/projects/' + project].targets.production.id = candidate; }],
  ['wrong credential owner', f => { f.routes['/v2/user'].user.id = 'another-test-operator'; }],
  ['missing rollback', f => { f.routes['/v13/deployments/' + previous].readyState = 'ERROR'; }],
];
for (const [reason, change] of failures) {
  test('refuses ' + reason, async () => { await assert.rejects(run(change)); });
}
