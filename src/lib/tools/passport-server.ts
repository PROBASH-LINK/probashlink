import 'server-only';
import { AccessError } from '@/lib/security/access';
import { readBody } from '@/lib/security/http';
import type { createDashboardReader } from '@/lib/security/dashboard-reader';
import { normalizePassportNumber, passportLookupNotice, type PassportLookup } from './passport';

type Reader = Awaited<ReturnType<typeof createDashboardReader>>;
export const passportLookupColumns = 'id,name,passport_no,age,category,country,target_country,medical_status,medical_date,medical_progress,is_medical_done,fit_card_status';

function storedText(value: unknown, maximum: number): string | null {
  if (value == null) return null;
  if (typeof value !== 'string' || value.length > maximum || /[\u0000-\u001f\u007f]/.test(value)) throw new AccessError(503, 'PASSPORT_DATA_UNAVAILABLE');
  return value.trim() || null;
}

function storedDate(value: unknown): string | null {
  const date = storedText(value, 10);
  if (date === null) return null;
  const time = Date.parse(`${date}T12:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(time) || new Date(time).toISOString().slice(0, 10) !== date) throw new AccessError(503, 'PASSPORT_DATA_UNAVAILABLE');
  return date;
}

/** Reader supplies authenticated RLS plus server-derived Staff scope. No service-role fallback. */
export async function lookupPassport(read: Reader, input: string, now = new Date()): Promise<PassportLookup> {
  const passportNumber = normalizePassportNumber(input);
  const response = await read('passport_list', new URLSearchParams({
    select: passportLookupColumns,
    // Literal ASCII alphanumerics only: case-insensitive exact match, no wildcards.
    passport_no: `ilike.${passportNumber}`,
    order: 'id.asc',
    limit: '2',
  }), new Headers({ Prefer: 'count=exact' }), 'GET');
  if (!response.ok) throw new AccessError(503, 'PASSPORT_DATA_UNAVAILABLE');
  const count = response.headers.get('content-range')?.split('/')[1];
  if (!count || !/^\d{1,8}$/.test(count)) throw new AccessError(503, 'PASSPORT_DATA_UNAVAILABLE');
  if (Number(count) > 1) {
    await response.body?.cancel();
    throw new AccessError(409, 'PASSPORT_AMBIGUOUS');
  }
  let bytes: Uint8Array;
  try {
    bytes = await readBody(new Request('http://passport-lookup.invalid', {
      method: 'POST', body: response.body, headers: response.headers, duplex: 'half',
    } as RequestInit), 16_384);
  } catch { throw new AccessError(503, 'PASSPORT_DATA_UNAVAILABLE'); }
  let rows: unknown;
  try { rows = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)); }
  catch { throw new AccessError(503, 'PASSPORT_DATA_UNAVAILABLE'); }
  if (!Array.isArray(rows) || rows.length !== Number(count)) throw new AccessError(503, 'PASSPORT_DATA_UNAVAILABLE');
  // An out-of-scope record and an absent record intentionally have the same response.
  if (rows.length === 0) throw new AccessError(404, 'PASSPORT_NOT_FOUND');
  return passportRecordLookup(rows[0], passportNumber, now);
}

export function passportRecordLookup(row: Record<string, unknown>, passportNumber: string, now = new Date()): PassportLookup {
  if (!row || typeof row !== 'object' || Array.isArray(row) || typeof row.id !== 'number' || !Number.isSafeInteger(row.id) || row.id <= 0) throw new AccessError(503, 'PASSPORT_DATA_UNAVAILABLE');
  const name = storedText(row.name, 200);
  const storedPassportNumber = storedText(row.passport_no, 24);
  if (!name || !storedPassportNumber || storedPassportNumber.trim().toUpperCase() !== passportNumber) throw new AccessError(503, 'PASSPORT_DATA_UNAVAILABLE');
  if (row.is_medical_done != null && typeof row.is_medical_done !== 'boolean') throw new AccessError(503, 'PASSPORT_DATA_UNAVAILABLE');
  const age = storedText(row.age, 40);
  return {
    passport: {
      id: row.id, name, passportNumber,
      age: age === '9999' ? null : age,
      trade: storedText(row.category, 200),
      destination: storedText(row.target_country, 100) || storedText(row.country, 100),
      medical: {
        status: storedText(row.medical_status, 100),
        issueDate: storedDate(row.medical_date),
        progress: storedText(row.medical_progress, 100),
        workflowComplete: row.is_medical_done ?? null,
        fitCardStatus: storedText(row.fit_card_status, 100),
        source: 'internal_record', externallyVerified: false,
      },
    },
    checkedAt: now.toISOString(),
    source: { label: 'অফিসের Passport Workflow', href: '/management/dashboard/passports/workflow' },
    notice: passportLookupNotice,
  };
}
