import { previewRuntime } from '@/lib/security/preview-write-policy';
import { centralCommunicationEnabled, centralRoutingReadEnabled, communicationWritesEnabled } from './communication-mode';

function restrictedRuntime(env: NodeJS.ProcessEnv) {
  return previewRuntime(env) || env.VERCEL_ENV==='preview' || env.APP_ENV==='localqa' ||
    env.PROBASHLINK_COMMUNICATION_DEMO==='true';
}

export function masterManagementReadOnly(env: NodeJS.ProcessEnv = process.env) {
  return restrictedRuntime(env) || env.PROBASHLINK_DASHBOARD_READ_MODE==='central-read-only';
}

export function centralRoutingDecisionsEnabled(env: NodeJS.ProcessEnv = process.env) {
  return centralRoutingReadEnabled(env) && communicationWritesEnabled(env) && !masterManagementReadOnly(env);
}

export function agencyRegistrationEnabled(env: NodeJS.ProcessEnv = process.env) {
  return centralCommunicationEnabled(env) && !masterManagementReadOnly(env) &&
    env.PROBASHLINK_CENTRAL_WRITES_ENABLED==='true';
}

/** Master Meta triage decisions (bind/dismiss). Never in a restricted runtime. Under the
 * central-read-only dashboard mode they need the explicit production opt-in. */
export function metaTriageWritesEnabled(env: NodeJS.ProcessEnv = process.env) {
  if (restrictedRuntime(env)) return false;
  if (env.PROBASHLINK_DASHBOARD_READ_MODE!=='central-read-only') return true;
  return env.PROBASHLINK_META_TRIAGE_WRITES_ENABLED==='true' && env.VERCEL_ENV==='production' &&
    env.NODE_ENV==='production' && !env.ROUTING_FIXTURE_DATABASE;
}

/** Applies only to the Master directory's per-agency receiving setting. */
export function agencyIntakeWritesEnabled(env: NodeJS.ProcessEnv = process.env) {
  if (!centralCommunicationEnabled(env) || restrictedRuntime(env)) return false;
  const setting = env.PROBASHLINK_AGENCY_INTAKE_WRITES_ENABLED;
  if (env.PROBASHLINK_DASHBOARD_READ_MODE==='central-read-only') {
    return setting==='true' && env.VERCEL_ENV==='production' && env.NODE_ENV==='production' &&
      env.APP_ENV==='production' && !env.ROUTING_FIXTURE_DATABASE;
  }
  return setting === undefined ? communicationWritesEnabled(env) : setting === 'true';
}
