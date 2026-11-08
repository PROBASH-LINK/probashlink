export type PassportBalanceInput = { amount?: unknown; paid?: unknown; due?: unknown };

// Unknown or malformed historical values must not become a fictitious zero payment.
function minor(value: unknown, signed = false): number | null {
  if (typeof value !== 'number' && typeof value !== 'string') return null;
  if (typeof value === 'string' && !/^-?\d+(?:\.\d{1,2})?$/.test(value.trim())) return null;
  const number = Number(value);
  const cents = Math.round(number * 100);
  if (!Number.isFinite(number) || (!signed && number < 0) || !Number.isSafeInteger(cents)
    || Math.abs(number * 100 - cents) > 0.00001) return null;
  return cents;
}

export function derivePassportBalance(input: PassportBalanceInput): {
  amount: number | null; paid: number | null; receivable: number | null;
  unallocatedReceived: number | null; mismatch: boolean; valid: boolean;
} {
  const amount = minor(input.amount);
  const paid = minor(input.paid);
  const due = minor(input.due, true);
  const valid = amount !== null && paid !== null;
  const receivable = valid ? Math.max(amount - paid, 0) : null;
  return {
    amount: amount === null ? null : amount / 100,
    paid: paid === null ? null : paid / 100,
    receivable: receivable === null ? null : receivable / 100,
    // A difference is not proof of a refund, credit, or additional service sale.
    unallocatedReceived: valid ? Math.max(paid - amount, 0) / 100 : null,
    mismatch: !valid || due === null || due !== receivable,
    valid,
  };
}
