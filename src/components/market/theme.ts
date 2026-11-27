import type { ThemePreference } from '@/components/theme/ThemeProvider';

// Public-site theme (owner, 27 Nov 2026: a dark/light switch beside the language toggle). Two themes only; dark is the
// brand default. The choice lives in this cookie, so the server renders the chosen theme and nothing flashes.
export const publicThemeCookie = 'probashlink-market-theme';
export type PublicTheme = 'dark' | 'light';

export function publicThemePreference(value?: string): PublicTheme {
  return value === 'light' ? 'light' : 'dark';
}

// Kept for callers typed on the dashboard's preference: 'system' and unknown values mean the default.
export function publicThemeFromPreference(value: ThemePreference | string | undefined): PublicTheme {
  return publicThemePreference(value);
}
