/** Navigation only. The destination and enrollment command still require Master authorization. */
export function contractEnrollmentHref(company: string, context: {isMaster: boolean; enrolledCount: number; legacyCount: number}): string | null {
  if (!['mahmuda', 'ayman'].includes(company) || context.isMaster !== true) return null;
  if (context.enrolledCount !== 0 || !Number.isSafeInteger(context.legacyCount) || context.legacyCount < 1) return null;
  return `/admin/${company}-finance?tab=overview`;
}
/** Only the reconciliation overview is deep-linkable; do not accept arbitrary private tab names. */
export function contractFinanceInitialTab(value: unknown): 'overview' | 'private' {
  return value === 'overview' ? 'overview' : 'private';
}
