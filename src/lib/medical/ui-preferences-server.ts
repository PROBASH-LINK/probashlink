import 'server-only';
import { cookies } from 'next/headers';
import {
  defaultMedicalLanguage,
  defaultMedicalTheme,
  medicalLanguageCookie,
  medicalText,
  medicalThemeCookie,
  parseMedicalLanguage,
  parseMedicalTheme,
  type MedicalLanguage,
  type MedicalTheme,
} from './ui-preferences';

/**
 * Reads the viewer's Medical display preferences. An explicit `?lang=` link wins
 * over the saved preference so shared links keep their language; new visitors
 * see Bengali.
 */
export async function readMedicalPreferences(requested?: unknown): Promise<{
  lang: MedicalLanguage;
  theme: MedicalTheme;
  t: ReturnType<typeof medicalText>;
}> {
  const store = await cookies();
  const lang =
    parseMedicalLanguage(requested) ??
    parseMedicalLanguage(store.get(medicalLanguageCookie)?.value) ??
    defaultMedicalLanguage;
  const theme = parseMedicalTheme(store.get(medicalThemeCookie)?.value) ?? defaultMedicalTheme;
  return { lang, theme, t: medicalText(lang) };
}
