import {decimal, storedMinor} from '@/lib/dashboard/overview';

const takaFormatters = {
  en: new Intl.NumberFormat('en-US', {maximumFractionDigits: 2}),
  bn: new Intl.NumberFormat('bn-BD', {maximumFractionDigits: 2}),
};

export function reportAmountMinor(value: unknown): bigint | null {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  try {
    return storedMinor(typeof value === 'string' ? value.trim() : value);
  } catch {
    return null;
  }
}

export function reportColumnTotal<Row>(rows: readonly Row[], key: keyof Row): bigint | null {
  let total = 0n;
  for (const row of rows) {
    const amount = reportAmountMinor(row[key]);
    if (amount === null) return null;
    total += amount;
  }
  return total;
}

export function reportBalanceMatches(row: {amount?: unknown; paid?: unknown; due?: unknown}, currency?: string | null): boolean {
  const parse = (value: unknown) => currency ? currencyMinor(value,currency) : reportAmountMinor(value);
  const amount = parse(row.amount);
  const paid = parse(row.paid);
  const due = parse(row.due);
  if (amount === null || paid === null || due === null || amount < 0n || paid < 0n) return false;
  const receivable = amount > paid ? amount - paid : 0n;
  return due === receivable;
}

export function reportTaka(minor: bigint | null, language: string, unavailable: string): string {
  if (minor === null) return unavailable;
  // Intl accepts decimal strings and preserves large balances down to the poisha.
  const value = decimal(minor) as `${number}`;
  return '৳' + takaFormatters[language === 'en' ? 'en' : 'bn'].format(value);
}

export type ReportCurrency = {currency: string | null; currencyStatus: 'verified' | 'unverified' | 'mixed'};
type CurrencyFields = {currency?: unknown; currency_code?: unknown};
const currencies = new Set<string>(typeof Intl.supportedValuesOf === 'function' ? Intl.supportedValuesOf('currency') : ['BDT','SAR']);
const digitsByCurrency = new Map<string,number>();

export function reportCurrency(header: CurrencyFields, rows: readonly CurrencyFields[]): ReportCurrency {
  const codes = new Set<string>();
  let invalid = false;
  function read(fields: CurrencyFields) {
    let declared = false;
    for (const raw of [fields.currency, fields.currency_code]) {
      if (raw == null || raw === '') continue;
      declared = true;
      const code = typeof raw === 'string' ? raw.trim().toUpperCase() : '';
      if (currencies.has(code)) codes.add(code);
      else invalid = true;
    }
    return declared;
  }
  const headerDeclared = read(header);
  for (const row of rows) {
    if (!read(row) && !headerDeclared) invalid = true;
  }
  if (codes.size > 1) return {currency: null, currencyStatus: 'mixed'};
  const [currency] = codes;
  return currency && !invalid ? {currency, currencyStatus: 'verified'} : {currency: null, currencyStatus: 'unverified'};
}

function fractionDigits(currency: string) {
  let digits = digitsByCurrency.get(currency);
  if (digits === undefined) {
    digits = new Intl.NumberFormat('en', {style:'currency', currency}).resolvedOptions().maximumFractionDigits ?? 2;
    digitsByCurrency.set(currency,digits);
  }
  return digits;
}

export function currencyMinor(value: unknown, currency: string): bigint | null {
  if (!currencies.has(currency) || (typeof value !== 'number' && typeof value !== 'string')) return null;
  const parts = /^(-?)(\d{1,30})(?:\.(\d{1,16}))?$/.exec(String(value).trim());
  if (!parts) return null;
  const digits = fractionDigits(currency);
  // Above this boundary, adjacent legal amounts can round to the same JSON Number.
  const firstAmbiguousMagnitude = 2 ** (53 - Math.ceil(Math.log2(10 ** digits)));
  if (typeof value === 'number' && Math.abs(value) >= firstAmbiguousMagnitude) return null;
  const fraction = (parts[3] ?? '').padEnd(digits, '0');
  if (/[1-9]/.test(fraction.slice(digits))) return null;
  const minor = BigInt(parts[2] + fraction.slice(0,digits));
  return parts[1] ? -minor : minor;
}

export function currencyTotal<Row>(rows: readonly Row[], key: keyof Row, currency: string | null) {
  if (!currency) return null;
  let total = 0n;
  for (const row of rows) {
    const amount = currencyMinor(row[key],currency);
    if (amount === null) return null;
    total += amount;
  }
  return total;
}

export function formatCurrencyMinor(minor: bigint, currency: string, language: string) {
  if (currency === 'BDT') return reportTaka(minor,language,'—') + ' BDT';
  const digits = fractionDigits(currency);
  const absolute = (minor < 0n ? -minor : minor).toString().padStart(digits+1,'0');
  const decimalValue = (minor < 0n ? '-' : '') + (digits ? absolute.slice(0,-digits)+'.'+absolute.slice(-digits) : absolute);
  const formatter = new Intl.NumberFormat(language === 'en' ? 'en-US' : 'bn-BD',{maximumFractionDigits:digits});
  return currency + ' ' + formatter.format(decimalValue as `${number}`);
}
