// Exact destinations already present in AL ISLAH records. Display filters do not grant access.
export const DEFAULT_COUNTRY = 'Saudi Arabia';
export const FINANCE_REPORT_STORAGE_KEY = 'alislah:finance-report-country:v1';
export const REPORT_COUNTRIES = [
  'Saudi Arabia', 'Malaysia', 'Europe Country', 'Italy', 'Romania', 'Kuwait',
  'Poland', 'Qatar', 'Maldives', 'Dubai (UAE)', 'Singapore', 'MAURITIUS',
  'Oman', 'South Korea', 'UAE', 'Laos', 'Brunei', 'CROATIA', 'Bahrain',
] as const;
// Owner decision (26 Nov 2026): report filters only OFFER the approved destinations, in the
// owner's priority order. REPORT_COUNTRIES stays complete so existing records keep resolving.
export const VISIBLE_REPORT_COUNTRIES = [
  'Saudi Arabia', 'Singapore', 'Maldives', 'Kuwait', 'Qatar', 'Italy', 'Brunei',
] as const satisfies readonly typeof REPORT_COUNTRIES[number][];
// Existing Work Categories configuration; report destinations do not enable new services.
export const FINANCE_COUNTRIES = ['Saudi Arabia', 'Malaysia'] as const;
export function isSupportedCountry(value: unknown): value is typeof REPORT_COUNTRIES[number] {
  return typeof value === 'string' && (REPORT_COUNTRIES as readonly string[]).includes(value);
}
export function isFinanceCountry(value: unknown): boolean {
  return typeof value === 'string' && (FINANCE_COUNTRIES as readonly string[]).includes(value);
}
export function normalizeCountry(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  return REPORT_COUNTRIES.find(country => country.toLowerCase() === value.trim().toLowerCase()) ?? null;
}
export function restoreFinanceCountry(saved: unknown, legacy: unknown) {
  const raw = saved ?? legacy;
  const country = normalizeCountry(raw);
  return {country: country ?? DEFAULT_COUNTRY, invalid: raw != null && country === null};
}
