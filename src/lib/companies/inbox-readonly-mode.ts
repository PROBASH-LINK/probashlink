import 'server-only';
import type {CompanyId} from './catalog';

export function isCompanyInboxReadOnly(company: CompanyId) {
  if (company === 'alislah') return false;
  const env = process.env;
  if (env.PROBASHLINK_DASHBOARD_READ_MODE !== undefined) return true;
  if (env.PROBASHLINK_DATABASE_MODE !== undefined) {
    return env.PROBASHLINK_DATABASE_MODE !== 'central' || env.PROBASHLINK_CENTRAL_WRITES_ENABLED !== 'true' ||
      env.VERCEL_ENV === 'preview' || env.APP_ENV === 'isolated' || env.UPGRADE_PREVIEW === 'true';
  }
  return company === 'thawabet' && env.THAWABET_INBOX_DATA_MODE !== undefined;
}

export function isCentralCompanyInbox(env: NodeJS.ProcessEnv = process.env) {
  return env.PROBASHLINK_DATABASE_MODE !== undefined || env.PROBASHLINK_DASHBOARD_READ_MODE !== undefined;
}

/** Independent text-only activation for the selected Central native inbox. */
export function nativeWhatsAppRepliesEnabled(company: CompanyId, env: NodeJS.ProcessEnv = process.env) {
  if (company === 'alislah' || env.COMPANY_MESSAGING_WRITES_ENABLED !== 'true' ||
      env.NEXT_PUBLIC_SUPABASE_URL !== 'https://qxuxaymcsrjpzjserwzd.supabase.co' ||
      env.VERCEL_ENV === 'preview' || env.APP_ENV === 'isolated' || env.APP_ENV === 'localqa' ||
      env.UPGRADE_PREVIEW === 'true' || env.PROBASHLINK_COMMUNICATION_DEMO === 'true') return false;
  const prefix = company.toUpperCase();
  if (env[prefix+'_NATIVE_WHATSAPP_REPLIES_ENABLED'] !== 'true' ||
      env[prefix+'_WORKSPACE_DATA_MODE'] !== undefined || env[prefix+'_INBOX_DATA_MODE'] !== undefined) return false;
  if (env.PROBASHLINK_DATABASE_MODE === undefined) {
    return env.PROBASHLINK_DASHBOARD_READ_MODE === 'central-read-only' &&
      (env[prefix+'_DATA_WRITES_ENABLED'] === undefined || env[prefix+'_DATA_WRITES_ENABLED'] === 'false');
  }
  return env.PROBASHLINK_DATABASE_MODE === 'central' && env.PROBASHLINK_CENTRAL_WRITES_ENABLED === 'true' &&
    env.PROBASHLINK_DASHBOARD_READ_MODE === undefined;
}

export function companyWhatsAppTextMode(company: CompanyId, env: NodeJS.ProcessEnv = process.env) {
  if (company === 'alislah' || !isCentralCompanyInbox(env)) return undefined;
  return nativeWhatsAppRepliesEnabled(company, env) ? 'native' : 'read-only';
}
