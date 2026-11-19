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
