import type { ThemePreference } from '@/components/theme/ThemeProvider';

export const publicThemeCookie = 'probashlink-market-theme';

export function publicThemePreference(value?: string): ThemePreference {
  return value === 'dark' || value === 'system' ? value : 'light';
}
