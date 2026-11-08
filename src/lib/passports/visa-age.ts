/** Signed elapsed time, not a destination-specific visa validity rule. */
export type VisaAge = { state: 'valid' | 'future' | 'invalid' | 'missing'; elapsedDays: number | null };
const DAY_MS = 86_400_000;
export const VISA_REVIEW_DAYS = 75;

export function visaAge(value: unknown, now: number = Date.now()): VisaAge {
  if (value === null || value === undefined || value === '') return { state: 'missing', elapsedDays: null };
  if (typeof value !== 'string' || !Number.isFinite(now)) return { state: 'invalid', elapsedDays: null };
  // DB timestamps have an explicit offset. Date-only input means Dhaka midnight;
  // reject ambiguous local timestamps so the browser timezone cannot change it.
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:[T ]([0-2]\d):([0-5]\d):([0-5]\d)(?:\.\d{1,6})?(Z|[+-]\d{2}:\d{2}))?$/.exec(value);
  if (!match) return { state: 'invalid', elapsedDays: null };
  const [, year, month, day, hour] = match;
  const date = new Date(`${year}-${month}-${day}T00:00:00Z`);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== `${year}-${month}-${day}` || (hour !== undefined && Number(hour) > 23)) return { state: 'invalid', elapsedDays: null };
  const issued = Date.parse(match[4] === undefined ? `${value}T00:00:00+06:00` : value.replace(' ', 'T'));
  if (!Number.isFinite(issued)) return { state: 'invalid', elapsedDays: null };
  const elapsedDays = Math.floor((now - issued) / DAY_MS);
  return { state: issued > now ? 'future' : 'valid', elapsedDays };
}

export function visaAgeLabel(age: VisaAge): string {
  if (age.state === 'future') return 'Future issue date · Review date';
  if (age.state === 'invalid') return 'Invalid issue date · Review date';
  if (age.state === 'missing') return 'Issue date unavailable';
  return `${age.elapsedDays} days since issue`;
}

export function visaAgeNeedsReview(age: VisaAge): boolean {
  return age.state === 'valid' && age.elapsedDays !== null && age.elapsedDays >= VISA_REVIEW_DAYS;
}
