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

export function reportBalanceMatches(row: {amount?: unknown; paid?: unknown; due?: unknown}): boolean {
  const amount = reportAmountMinor(row.amount);
  const paid = reportAmountMinor(row.paid);
  const due = reportAmountMinor(row.due);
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
