import { previewRuntime } from '@/lib/security/preview-write-policy';
import { centralCommunicationEnabled, communicationWritesEnabled } from './communication-mode';

export function masterManagementReadOnly(env: NodeJS.ProcessEnv = process.env) {
  return previewRuntime(env) || env.VERCEL_ENV==='preview' || env.APP_ENV==='localqa' ||
    env.PROBASHLINK_COMMUNICATION_DEMO==='true' || env.PROBASHLINK_DASHBOARD_READ_MODE==='central-read-only';
}

/** Applies only to the Master directory's per-agency receiving setting. */
export function agencyIntakeWritesEnabled(env: NodeJS.ProcessEnv = process.env) {
  if (!centralCommunicationEnabled(env) || masterManagementReadOnly(env)) return false;
  const setting = env.PROBASHLINK_AGENCY_INTAKE_WRITES_ENABLED;
  return setting === undefined ? communicationWritesEnabled(env) : setting === 'true';
}
