import type {IsolatedCompanyId} from '@/lib/companies/catalog';
import type {TrackingRow} from '@/lib/passports/tracking';

export const staffWorkflowPageSize = 21;

/** The existing API owns tenant authorization. Reject any unexpectedly broad response. */
export function parseStaffWorkflowPage(value: unknown, company: IsolatedCompanyId, page: number, staff: readonly string[]) {
  if (!value || typeof value !== 'object' || !staff.length) throw Error('WORKFLOW_SCOPE_UNVERIFIED');
  const data = value as {company?:unknown;page?:unknown;total?:unknown;rows?:unknown};
  if (data.company !== company || data.page !== page || typeof data.total !== 'number' ||
      !Number.isSafeInteger(data.total) || data.total < 0 || !Array.isArray(data.rows) ||
      data.rows.length > staffWorkflowPageSize || data.rows.length > data.total ||
      (data.rows.length && data.total < page * staffWorkflowPageSize + data.rows.length) ||
      (!data.rows.length && data.total > page * staffWorkflowPageSize)) throw Error('WORKFLOW_SCOPE_UNVERIFIED');
  const ids = new Set<string>();
  for (const row of data.rows) {
    if (!row || typeof row !== 'object' || !/^[1-9]\d{0,15}$/.test(String(row.id)) ||
      !Number.isSafeInteger(Number(row.id)) || ids.has(String(row.id)) || !staff.includes(row.staff)) {
      throw Error('WORKFLOW_SCOPE_UNVERIFIED');
    }
    ids.add(String(row.id));
  }
  return {rows:data.rows as TrackingRow[], total:data.total};
}
