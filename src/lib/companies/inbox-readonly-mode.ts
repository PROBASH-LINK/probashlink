import 'server-only';
import type {CompanyId} from './catalog';

export function isCompanyInboxReadOnly(company: CompanyId) {
  return company !== 'alislah' && process.env.PROBASHLINK_DASHBOARD_READ_MODE === 'central-read-only';
}
