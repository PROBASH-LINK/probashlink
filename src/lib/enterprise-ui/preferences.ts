// Display preferences shared by the Batch 01 & 02 enterprise surfaces (Master,
// Central, Agency, Staff, Marketing, Audit, Workflow, Login and access pages).
// They change only how the interface is presented (language and colour theme);
// they never alter stored records, permissions or the business data shown.

export type EnterpriseLanguage = 'bn' | 'en';
export type EnterpriseTheme = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';

export const enterpriseThemeCookie = 'probashlink-enterprise-theme';
export const enterpriseLanguageCookie = 'probashlink-enterprise-language';
/** The language key the Master shell, every Batch 02 dashboard and Medical already share. */
export const sharedLanguageStorageKey = 'probashlink-master-language';

export const defaultEnterpriseTheme: EnterpriseTheme = 'light';
export const defaultEnterpriseLanguage: EnterpriseLanguage = 'en';

export function parseEnterpriseTheme(value: unknown): EnterpriseTheme | undefined {
  return value === 'light' || value === 'dark' || value === 'system' ? value : undefined;
}
export function parseEnterpriseLanguage(value: unknown): EnterpriseLanguage | undefined {
  return value === 'bn' || value === 'en' ? value : undefined;
}

/** `[english, bengali]` copy pairs, matching the convention of the existing dashboards. */
export type Copy = readonly [en: string, bn: string];
export function pick(language: EnterpriseLanguage, copy: Copy) { return copy[language === 'bn' ? 1 : 0]; }
/** `t(english, bengali)` helper bound to one language. */
export type Text = (en: string, bn: string) => string;
export function enterpriseText(language: EnterpriseLanguage): Text {
  return (en, bn) => (language === 'bn' ? bn : en);
}

/** Bengali digits for interface numbers; identifiers, references and receipt numbers stay unchanged. */
export function localizeDigits(value: string | number, language: EnterpriseLanguage) {
  const text = String(value);
  if (language !== 'bn') return text;
  return text.replace(/[0-9]/g, digit => '০১২৩৪৫৬৭৮৯'[Number(digit)]);
}
export function formatCount(value: number | null | undefined, language: EnterpriseLanguage) {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  return value.toLocaleString(language === 'bn' ? 'bn-BD' : 'en-IN');
}
/** Readable BDT presentation (lakh/crore grouping). Calculations never happen here. */
export function formatBDT(amount: number | null | undefined, language: EnterpriseLanguage, fraction = 0) {
  if (amount === null || amount === undefined || !Number.isFinite(amount)) return '—';
  const digits = amount.toLocaleString(language === 'bn' ? 'bn-BD' : 'en-IN', {minimumFractionDigits: fraction, maximumFractionDigits: fraction});
  return '৳ ' + digits;
}
export function formatDhakaTime(value: string | number | Date, language: EnterpriseLanguage, style: 'date' | 'datetime' = 'datetime') {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return '—';
  return date.toLocaleString(language === 'bn' ? 'bn-BD' : 'en-GB',
    style === 'date' ? {dateStyle: 'medium', timeZone: 'Asia/Dhaka'} : {dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Dhaka'});
}
