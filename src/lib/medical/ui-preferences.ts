// Display preferences shared by every Medical surface. They change only how the
// interface is presented (language and colour theme); they never alter stored
// records, permissions or the business data shown.

export type MedicalLanguage = 'bn' | 'en';
export type MedicalTheme = 'light' | 'dark' | 'system';

export const medicalLanguageCookie = 'probashlink-medical-language';
export const medicalThemeCookie = 'probashlink-medical-theme';
/** The language key already used by the Medical payment workspaces. */
export const sharedLanguageStorageKey = 'probashlink-master-language';

export const defaultMedicalLanguage: MedicalLanguage = 'bn';
export const defaultMedicalTheme: MedicalTheme = 'light';

export function parseMedicalLanguage(value: unknown): MedicalLanguage | undefined {
  return value === 'bn' || value === 'en' ? value : undefined;
}

export function parseMedicalTheme(value: unknown): MedicalTheme | undefined {
  return value === 'light' || value === 'dark' || value === 'system' ? value : undefined;
}

/** Interface text helper. English first, Bengali second, matching `txt(en, bn)`. */
export type MedicalText = (en: string, bn: string) => string;

export function medicalText(language: MedicalLanguage): MedicalText {
  return (en, bn) => (language === 'bn' ? bn : en);
}

/** Bengali digits for interface numbers; identifiers stay unchanged. */
export function localizeDigits(value: string | number, language: MedicalLanguage) {
  const text = String(value);
  if (language !== 'bn') return text;
  return text.replace(/[0-9]/g, (digit) => '০১২৩৪৫৬৭৮৯'[Number(digit)]);
}
