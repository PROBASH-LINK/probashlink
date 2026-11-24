import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const project = 'prj_VsGIedhOsnfMZeHAgCzOiF9WC6bq';
const team = 'team_NnzMh8DvqJhEDteZMeckR4dC';
const domain = 'probashlink.com';
const repoId = 1125999039;
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');

function requireCheck(ok, message) {
  if (!ok) throw new Error(message);
}

function validTime(value) {
  requireCheck(typeof value === 'string' && value.endsWith('Z'), 'A UTC timestamp is required');
  const time = Date.parse(value);
  requireCheck(Number.isFinite(time), 'Invalid UTC timestamp');
  return time;
}

// The owner supplies the approval file digest separately through the release channel.
// The operator reads provider state again at cutover. This command has no write operation.
export async function checkPromotion({ approvalBytes, approvedDigest, evidenceBytes, clock, operatorId, gitTree, provider }) {
  requireCheck(/^[a-f0-9]{64}$/.test(approvedDigest) && hash(approvalBytes) === approvedDigest,
    'Approval digest differs from the owner-authorized file');
  const approval = JSON.parse(approvalBytes);
  requireCheck(approval.action === 'promote' && approval.projectId === project &&
    approval.domain === domain && approval.environment === 'production', 'Wrong promotion target');
  requireCheck(typeof operatorId === 'string' && operatorId.length > 0 && approval.operatorId === operatorId,
    'Wrong release operator');
  const { deploymentId, rollbackId, commit, tree, requiredChecks } = approval;
  requireCheck([deploymentId, rollbackId].every((id) => /^dpl_[a-zA-Z0-9]+$/.test(id)) &&
    deploymentId !== rollbackId, 'Invalid deployment or rollback identity');
  requireCheck([commit, tree].every((id) => /^[a-f0-9]{40}$/.test(id)) && gitTree(commit) === tree,
    'Reviewed Git commit and tree differ');
  requireCheck(Array.isArray(requiredChecks) && requiredChecks.length > 0 &&
    requiredChecks.every((name) => typeof name === 'string' && name.trim() === name && name.length > 0) &&
    new Set(requiredChecks).size === requiredChecks.length, 'Invalid required staging checks');
  const approvedAt = validTime(approval.approvedAt);
  const expiresAt = validTime(approval.expiresAt);
  const startedAt = clock();
  requireCheck(approvedAt <= startedAt && startedAt < expiresAt, 'Outside promotion window');

  requireCheck(hash(evidenceBytes) === approval.acceptanceSha256, 'Staging evidence digest mismatch');
  const evidence = JSON.parse(evidenceBytes);
  requireCheck(evidence.kind === 'signed-in-staging' && evidence.projectId === project &&
    evidence.environment === 'production' && evidence.deploymentId === deploymentId &&
    evidence.commit === commit && evidence.tree === tree, 'Staging evidence identifies a different release');
  const observedAt = validTime(evidence.completedAt);
  requireCheck(observedAt <= approvedAt, 'Approval predates completed staging acceptance');
  requireCheck(Array.isArray(evidence.checks) && evidence.checks.length === requiredChecks.length &&
    evidence.checks.every((check) => check && check.result === 'pass' &&
      Number.isSafeInteger(check.verified) && check.verified > 0 &&
      requiredChecks.includes(check.name)) &&
    new Set(evidence.checks.map((check) => check.name)).size === requiredChecks.length,
    'Required staging checks are incomplete');

  const [settings, candidate, rollback, candidateAliases, alias, identity] = await Promise.all([
    provider('/v9/projects/' + project), provider('/v13/deployments/' + deploymentId),
    provider('/v13/deployments/' + rollbackId), provider('/v2/deployments/' + deploymentId + '/aliases'),
    provider('/v4/aliases/' + domain), provider('/v2/user'),
  ]);
  requireCheck(identity.user?.id === operatorId, 'Provider session belongs to another operator');
  requireCheck(settings.id === project && settings.accountId === team &&
    settings.autoAssignCustomDomains === false && settings.targets?.production?.id === rollbackId,
    'Production settings or active deployment changed');
  requireCheck(candidate.id === deploymentId && candidate.ownerId === team && candidate.projectId === project &&
    candidate.target === 'production' && candidate.readyState === 'READY' &&
    candidate.gitSource?.type === 'github' && candidate.gitSource?.repoId === repoId &&
    candidate.gitSource?.sha === commit && candidate.gitSource?.ref === settings.link?.productionBranch &&
    settings.link?.productionBranch === 'main', 'Candidate provenance or readiness mismatch');
  requireCheck(typeof candidate.url === 'string' && /^[a-z0-9-]+\.vercel\.app$/.test(candidate.url) &&
    evidence.origin === 'https://' + candidate.url &&
    Number.isSafeInteger(candidate.ready) && candidate.ready <= observedAt, 'Wrong staging origin or build time');
  requireCheck(rollback.id === rollbackId && rollback.projectId === project && rollback.ownerId === team &&
    rollback.target === 'production' && rollback.readyState === 'READY', 'Rollback deployment unavailable');
  requireCheck(alias.alias === domain && alias.projectId === project && alias.deployment?.id === rollbackId &&
    !alias.redirect && Number.isSafeInteger(alias.updatedAt) && Number.isSafeInteger(candidate.createdAt) &&
    alias.updatedAt <= candidate.createdAt, 'Canonical traffic changed during staging');
  requireCheck(Array.isArray(candidateAliases.aliases) && candidateAliases.aliases.every((assigned) =>
    typeof assigned.alias === 'string' && /^probashlink-git-[a-z0-9-]+-probashlink\.vercel\.app$/.test(assigned.alias)),
    'Candidate already has a production alias');
  requireCheck(clock() < expiresAt, 'Promotion window expired during preflight');
  return { deploymentId, domain, commit, tree, rollbackId, verifiedChecks: requiredChecks.length };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const [approvalFile, approvedDigest, evidenceFile, operatorId] = process.argv.slice(2);
    requireCheck(process.argv.length === 6, 'Usage: node phase03-promotion-gate.mjs APPROVAL_FILE OWNER_SHA256 STAGING_EVIDENCE OPERATOR_ID');
    requireCheck(process.env.VERCEL_TOKEN, 'An approved Vercel read session is required');
    const provider = async (path) => {
      const url = new URL(path, 'https://api.vercel.com');
      if (path !== '/v2/user') url.searchParams.set('teamId', team);
      const response = await fetch(url, {
        headers: { Authorization: 'Bearer ' + process.env.VERCEL_TOKEN },
        signal: AbortSignal.timeout(20000), redirect: 'error',
      });
      requireCheck(response.ok, 'Vercel read failed: ' + response.status);
      return response.json();
    };
    const result = await checkPromotion({
      approvalBytes: readFileSync(approvalFile), approvedDigest, evidenceBytes: readFileSync(evidenceFile),
      clock: Date.now, operatorId, gitTree: (commit) =>
        execFileSync('git', ['rev-parse', '--verify', commit + '^{tree}'], { encoding: 'utf8' }).trim(),
      provider,
    });
    console.log(JSON.stringify({ result: 'preflight-passed', ...result }));
  } catch (error) {
    console.error(error instanceof SyntaxError ? 'Invalid JSON evidence' : error.message);
    process.exitCode = 1;
  }
}
