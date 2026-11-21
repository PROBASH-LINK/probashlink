import { previewRuntime } from '@/lib/security/preview-write-policy';
import { centralCommunicationEnabled, communicationWritesEnabled } from './communication-mode';

function restrictedRuntime(env: NodeJS.ProcessEnv) {
  return previewRuntime(env) || env.VERCEL_ENV==='preview' || env.APP_ENV==='localqa' ||
    env.PROBASHLINK_COMMUNICATION_DEMO==='true';
}

export function masterManagementReadOnly(env: NodeJS.ProcessEnv = process.env) {
  return restrictedRuntime(env) || env.PROBASHLINK_DASHBOARD_READ_MODE==='central-read-only';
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
