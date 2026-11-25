import 'server-only';
import {cookies} from 'next/headers';
import {
  defaultEnterpriseTheme, enterpriseLanguageCookie, enterpriseThemeCookie,
  parseEnterpriseLanguage, parseEnterpriseTheme, type EnterpriseLanguage, type EnterpriseTheme,
} from './preferences';

export type EnterpriseDisplay = {theme: EnterpriseTheme; language: EnterpriseLanguage | undefined};

/** The viewer's saved display preferences, so the first paint already uses them. */
export async function readEnterpriseDisplay(): Promise<EnterpriseDisplay> {
  const jar = await cookies();
  return {
    theme: parseEnterpriseTheme(jar.get(enterpriseThemeCookie)?.value) ?? defaultEnterpriseTheme,
    language: parseEnterpriseLanguage(jar.get(enterpriseLanguageCookie)?.value),
  };
}
