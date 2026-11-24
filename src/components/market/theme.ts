import type { ThemePreference } from '@/components/theme/ThemeProvider';

export const publicThemeCookie = 'probashlink-market-theme';

export function publicThemePreference(_value?: string): ThemePreference {
  void _value;
  return 'dark';
}
