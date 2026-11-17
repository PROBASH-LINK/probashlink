/** Match a saved numeric package amount, never a category label or payment. */
export function isCommissionRate390000(amount: unknown): boolean {
  if (typeof amount === 'number') return Number.isFinite(amount) && amount === 390000;
  return typeof amount === 'string' && /^390000(?:\.0+)?$/.test(amount);
}

export function openingCommissionAmount(amount: unknown, category: unknown, company = 'alislah'): number {
  if (company === 'alislah' && isCommissionRate390000(amount)) return 20000;
  const freeVisa = typeof category === 'string' &&
    (category.toLowerCase().includes('free visa') || category.includes('ফ্রি ভিসা'));
  return freeVisa ? 10000 : 30000;
}

/** Preserve the existing missing-row fallback for every other package/company. */
export function missingCommissionAmount(amount: unknown, company = 'alislah'): number {
  return company === 'alislah' && isCommissionRate390000(amount) ? 20000 : 30000;
}

/** A stored commission, including a paid one, always wins over generation rules. */
export function displayedCommissionAmount(
  commission: {amount: unknown} | null | undefined,
  packageAmount: unknown,
  company = 'alislah',
): number {
  return commission ? Number(commission.amount) : missingCommissionAmount(packageAmount, company);
}
