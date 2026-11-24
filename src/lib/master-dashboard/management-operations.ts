import { decimal, dhakaDay, storedMinor } from '../dashboard/overview';
import type { AgencyOperations } from './operational-summary';

type Read = (table: string, query: URLSearchParams, headers: Headers, method: 'GET' | 'HEAD') => Promise<Response>;
const exactHeaders = () => new Headers({ Prefer: 'count=exact' });
function exactTotal(response: Response) {
  const raw = response.headers.get('content-range')?.split('/')[1];
  if (!response.ok || !raw || !/^\d+$/.test(raw) || !Number.isSafeInteger(Number(raw))) throw Error('INCOMPLETE_REPORT');
  return Number(raw);
}
async function exactCount(read: Read, table: string, filters: Record<string, string> = {}) {
  return exactTotal(await read(table, new URLSearchParams({ ...filters, select: 'id', limit: '1' }), exactHeaders(), 'HEAD'));
}

// Limit projections to the amount and stable ordering key of approved receipts.
async function approvedReceipts(read: Read) {
  let total: number | undefined, received = 0n;
  const ids = new Set<string>();
  do {
    const query = new URLSearchParams({ select: 'id,amount', status: 'eq.Approved', order: 'id.asc', limit: '1000', offset: String(ids.size) });
    const response = await read('money_receipts', query, exactHeaders(), 'GET');
    const size = exactTotal(response);
    if (size > 20_000 || (total !== undefined && total !== size)) throw Error('INCOMPLETE_RECEIPT_REPORT');
    total = size;
    const page: unknown = await response.json();
    if (!Array.isArray(page) || page.length > 1000 || (!page.length && ids.size < total)) throw Error('INCOMPLETE_RECEIPT_REPORT');
    for (const row of page) {
      if (!row || !/^[1-9]\d{0,18}$/.test(String(row.id)) || ids.has(String(row.id))) throw Error('INVALID_RECEIPT_REPORT');
      ids.add(String(row.id));
      received += storedMinor(row.amount);
    }
    if (ids.size > total) throw Error('INCOMPLETE_RECEIPT_REPORT');
  } while (ids.size < total);
  return decimal(received);
}

export async function managementOperations(read: Read): Promise<AgencyOperations> {
  const today = dhakaDay(new Date());
  // Failure to read a single table must not suppress independently available sources.
  const [staff, passports, medical, visas, flights, overdue, pendingReceipts, approvedBDT] = await Promise.all([
    exactCount(read, 'staff_list').catch(() => null), exactCount(read, 'passport_list').catch(() => null),
    exactCount(read, 'passport_list', { medical_status: 'eq.FIT' }).catch(() => null),
    exactCount(read, 'passport_list', { visa_status: 'eq.DONE' }).catch(() => null),
    exactCount(read, 'passport_list', { status: 'eq.Flight Confirmed' }).catch(() => null),
    exactCount(read, 'leads', { next_followup_date: 'lt.' + today, status: 'in.(New,Contacted,Interested,Will Visit Office)' }).catch(() => null),
    exactCount(read, 'money_receipts', { status: 'eq.Pending' }).catch(() => null), approvedReceipts(read).catch(() => null),
  ]);
  if ([staff, passports, medical, visas, flights, overdue, pendingReceipts, approvedBDT].every(value => value === null))
    throw Error('MANAGEMENT_REPORT_UNAVAILABLE');
  return { agency: 'alislah', asOf: new Date().toISOString(), source: 'management', staff, passports, medical, visas, flights, overdue, pendingReceipts, approvedBDT };
}
