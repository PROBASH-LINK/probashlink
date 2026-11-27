import {isCompanyId, type CompanyId} from '@/lib/companies/catalog';

// Direct bKash Tokenized Checkout (owner decision, 27 Nov 2026): no aggregator between PROBASH LINK and bKash.
// An intent is the ledger row the customer pays against. Money is in poisha (minor units) as safe integers.
export const bkashPurposes = {
  medical: {bn: 'মেডিকেল ফি', en: 'Medical fee'},
  registration: {bn: 'রেজিস্ট্রেশন ফি', en: 'Registration fee'},
  takamol: {bn: 'তাকামুল ফি', en: 'Takamol fee'},
  police_clearance: {bn: 'পুলিশ ক্লিয়ারেন্স ফি', en: 'Police clearance fee'},
  mofa: {bn: 'মোফা ও ফিঙ্গার', en: 'MOFA & fingerprint'},
  service: {bn: 'সার্ভিস চার্জ', en: 'Service charge'},
} as const;
export type BkashPurpose = keyof typeof bkashPurposes;
export const bkashStatuses = ['created', 'checkout_created', 'paid', 'failed', 'cancelled', 'expired'] as const;
export type BkashStatus = (typeof bkashStatuses)[number];
export const bkashMinAmountMinor = 1_00; // ৳1
export const bkashMaxAmountMinor = 5_00_000_00; // ৳5,00,000 per intent
export const bkashLinkHours = 72;

export type BkashIntent = {
  id: string; company: CompanyId; purpose: BkashPurpose; customerName: string; passportNo: string | null; mobile: string | null;
  amountMinor: number; currency: 'BDT'; status: BkashStatus; paymentId: string | null; trxId: string | null; payerReference: string | null;
  receiptRef: string | null; note: string | null; createdBy: string; createdAt: string; updatedAt: string; expiresAt: string; paidAt: string | null;
};
export type BkashIntentPublic = Pick<BkashIntent, 'id' | 'company' | 'purpose' | 'customerName' | 'amountMinor' | 'currency' | 'status' | 'trxId' | 'paidAt' | 'expiresAt'> & {passportMasked: string | null};

export function isBkashPurpose(value: unknown): value is BkashPurpose {return typeof value === 'string' && Object.hasOwn(bkashPurposes, value);}
export function isBkashStatus(value: unknown): value is BkashStatus {return typeof value === 'string' && (bkashStatuses as readonly string[]).includes(value);}
export function validIntentId(value: unknown): value is string {return typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);}
/** The customer link token: 64 hex characters, never stored in clear (its SHA-256 is). */
export function validLinkToken(value: unknown): value is string {return typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);}
/** bKash paymentID: opaque alphanumeric, observed up to ~40 characters in sandbox. */
export function validPaymentId(value: unknown): value is string {return typeof value === 'string' && /^[A-Za-z0-9]{8,64}$/.test(value);}
export function validTrxId(value: unknown): value is string {return typeof value === 'string' && /^[A-Za-z0-9]{6,32}$/.test(value);}

export function takaToMinor(value: unknown): number {
  const text = typeof value === 'number' ? String(value) : typeof value === 'string' ? value.trim() : '';
  if (!/^\d{1,7}(?:\.\d{1,2})?$/.test(text)) throw Error('INVALID_AMOUNT');
  const [whole, decimal = ''] = text.split('.');
  const minor = Number(whole) * 100 + Number(decimal.padEnd(2, '0'));
  if (minor < bkashMinAmountMinor || minor > bkashMaxAmountMinor) throw Error('AMOUNT_OUT_OF_RANGE');
  return minor;
}
/** bKash wants a decimal string with two places, e.g. "1500.00". */
export function minorToTaka(minor: number): string {
  if (!Number.isSafeInteger(minor) || minor < 0) throw Error('INVALID_AMOUNT');
  return `${Math.floor(minor / 100)}.${String(minor % 100).padStart(2, '0')}`;
}
export function formatTaka(minor: number, locale: 'bn' | 'en' = 'bn'): string {
  const taka = minor / 100;
  return new Intl.NumberFormat(locale === 'bn' ? 'bn-BD' : 'en-BD', {maximumFractionDigits: 2}).format(taka) + ' ৳';
}
export function maskPassport(value: string | null): string | null {
  if (!value) return null;
  return value.length <= 4 ? value : value.slice(0, 2) + '•'.repeat(Math.max(2, value.length - 4)) + value.slice(-2);
}

const text = (value: unknown, min: number, max: number) => typeof value === 'string' && value.trim().length >= min && value.trim().length <= max && !/[\u0000-\u001f]/.test(value) ? value.trim() : null;

export type CreateIntentInput = {company: CompanyId; purpose: BkashPurpose; customerName: string; passportNo: string | null; mobile: string | null; amountMinor: number; note: string | null};
/** Staff input for a new intent. Throws plain error codes; routes map them to 400. */
export function createIntentInput(value: unknown): CreateIntentInput {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('INVALID_INTENT');
  const v = value as Record<string, unknown>;
  for (const key of Object.keys(v)) if (!['company', 'purpose', 'customerName', 'passportNo', 'mobile', 'amount', 'note'].includes(key)) throw Error('INVALID_INTENT');
  if (!isCompanyId(v.company)) throw Error('INVALID_COMPANY');
  if (!isBkashPurpose(v.purpose)) throw Error('INVALID_PURPOSE');
  const customerName = text(v.customerName, 2, 120); if (!customerName) throw Error('CUSTOMER_NAME_REQUIRED');
  let passportNo: string | null = null;
  if (v.passportNo !== undefined && v.passportNo !== null && v.passportNo !== '') {
    passportNo = String(v.passportNo).trim().toUpperCase();
    if (!/^[A-Z0-9-]{4,24}$/.test(passportNo)) throw Error('INVALID_PASSPORT_NUMBER');
  }
  let mobile: string | null = null;
  if (v.mobile !== undefined && v.mobile !== null && v.mobile !== '') {
    mobile = String(v.mobile).replace(/[\s-]/g, '');
    if (/^\+?880\d{10}$/.test(mobile)) mobile = '0' + mobile.slice(-10);
    if (!/^01[3-9]\d{8}$/.test(mobile)) throw Error('INVALID_MOBILE');
  }
  const amountMinor = takaToMinor(v.amount);
  const note = v.note === undefined || v.note === null || v.note === '' ? null : text(v.note, 1, 300);
  if (v.note && note === null) throw Error('INVALID_NOTE');
  return {company: v.company, purpose: v.purpose, customerName, passportNo, mobile, amountMinor, note};
}

export function publicIntent(intent: BkashIntent): BkashIntentPublic {
  return {id: intent.id, company: intent.company, purpose: intent.purpose, customerName: intent.customerName, amountMinor: intent.amountMinor, currency: intent.currency,
    status: intent.status, trxId: intent.trxId, paidAt: intent.paidAt, expiresAt: intent.expiresAt, passportMasked: maskPassport(intent.passportNo)};
}
export function payHref(token: string): string {return '/pay/' + token;}
/** Status words shown to staff and customers. */
export const statusLabels: Record<BkashStatus, {bn: string; en: string}> = {
  created: {bn: 'লিংক তৈরি', en: 'Link created'},
  checkout_created: {bn: 'bKash-এ পেমেন্ট চলছে', en: 'Payment in progress'},
  paid: {bn: 'পেমেন্ট সম্পন্ন', en: 'Paid'},
  failed: {bn: 'ব্যর্থ', en: 'Failed'},
  cancelled: {bn: 'বাতিল', en: 'Cancelled'},
  expired: {bn: 'মেয়াদ শেষ', en: 'Expired'},
};
