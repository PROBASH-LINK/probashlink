import {moneyMinor} from '../receipt-accounts/model';

export type ReceiptStatusFilter = 'all' | 'Pending' | 'Approved' | 'Rejected' | 'Reversed' | 'legacy';
export function receiptStatus(value: unknown) {
  if (value === 'Pending' || value === 'Approved' || value === 'Rejected' || value === 'Reversed') return value;
  return value == null || value === '' ? 'legacy' : 'unknown';
}

export function matchesReceipt(row: {passport_id: unknown; status: unknown}, passportId: number | null, status: ReceiptStatusFilter) {
  return (passportId === null || Number(row.passport_id) === passportId) &&
    (status === 'all' || receiptStatus(row.status) === status);
}

export function receiptSearchTerm(input: string) {
  return input.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 80);
}

export function receiptSearchFilter(term: string) {
  const pattern = JSON.stringify('%' + term.replace(/[\\%_]/g, '\\$&').replaceAll('*', '\\%') + '%');
  return ['voucher_no', 'passport_name', 'passport_no', 'transaction_id'].map(field => `${field}.ilike.${pattern}`).join(',');
}

export function receiptAmounts(gross: string, charge: string) {
  try {
    const grossMinor = moneyMinor(gross);
    const chargeMinor = moneyMinor(charge.trim() || '0', true);
    return grossMinor > chargeMinor ? {gross: grossMinor / 100, charge: chargeMinor / 100, net: (grossMinor - chargeMinor) / 100} : null;
  } catch {
    return null;
  }
}

/** Display the recorded due for the selected passport, including an actual zero. */
export function recordedPassportDue(value: unknown) {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  try {
    return moneyMinor(String(value), true) / 100;
  } catch {
    return null;
  }
}

export function matchesReceiptPassport(row: {id: unknown; country: unknown}, id: number, country: string) {
  return Number(row.id) === id && row.country === country;
}

export type LegacyReceiptDraft = {
  voucher_no: string; passport_id: number; country: string; date: string; method: string;
  purpose: string; amount: number; gross_amount: number; charge_amount: number;
  transaction_id: string; note: string; attachment_url: string | null;
};

export type PendingReceiptSubmission =
  | {kind: 'legacy'; draft: LegacyReceiptDraft}
  | {kind: 'agency'; company: string; requestId: string; input: Record<string, unknown>};

export function receiptCreationAcknowledged(value: unknown, company: string, passportId: unknown) {
  if (!value || typeof value !== 'object') return false;
  const row = value as Record<string, unknown>;
  if (row.company !== company || (row.passport_id != null && Number(row.passport_id) !== passportId)) return false;
  const state = typeof row.status === 'string' ? row.status.toLowerCase() : '';
  if (['pending', 'approved', 'rejected'].includes(state)) return true;
  const id = Number(row.id);
  return (!state || state === 'saved') && Number.isSafeInteger(id) && id > 0;
}

export function definitiveReceiptFailure(error: unknown) {
  if (!(error instanceof Error) || !error.cause || typeof error.cause !== 'object') return false;
  const {status, code} = error.cause as {status?: number; code?: string};
  return (status === 400 || status === 403 || status === 409) && [
    'INVALID_INPUT', 'OVERPAYMENT', 'INVALID_AMOUNT_OR_OVERPAYMENT', 'LEDGER_CLOSED_OR_INVALID_DATE',
    'BALANCE_REQUIRES_REVIEW', 'COMPANY_ACCESS_DENIED', 'ACCESS_DENIED', 'DUPLICATE_RECORD', 'REFERRAL_REQUIRES_REVIEW',
  ].includes(code ?? '');
}

export function matchesSavedLegacyReceipt(row: Record<string, unknown>, draft: LegacyReceiptDraft) {
  return row.voucher_no === draft.voucher_no && Number(row.passport_id) === draft.passport_id &&
    row.country === draft.country && row.date === draft.date && row.method === draft.method && row.purpose === draft.purpose &&
    [row.amount, row.gross_amount, row.charge_amount].every((value, index) =>
      recordedPassportDue(value) === [draft.amount, draft.gross_amount, draft.charge_amount][index]) &&
    (row.transaction_id ?? '') === draft.transaction_id && (row.note ?? '') === draft.note &&
    (row.attachment_url ?? null) === draft.attachment_url;
}
