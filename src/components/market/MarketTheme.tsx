'use client';

import { Moon, Sun } from 'lucide-react';
import { useSyncExternalStore } from 'react';
import type { ThemePreference } from '@/components/theme/ThemeProvider';
import { useMarket, useMarketReady } from './navigation';
import { publicThemeCookie, publicThemePreference } from './theme';

const changed = 'probashlink-market-theme-change';
let temporary: ThemePreference | undefined;

function readPreference() {
  if (temporary) return temporary;
  try {
    const item = document.cookie.split('; ').find(entry => entry.startsWith(publicThemeCookie + '='));
    return publicThemePreference(item?.slice(publicThemeCookie.length + 1));
  } catch { return 'light'; }
}

function subscribe(listener: () => void) {
  window.addEventListener(changed, listener);
  window.addEventListener('focus', listener);
  window.addEventListener('pageshow', listener);
  return () => {
    window.removeEventListener(changed, listener);
    window.removeEventListener('focus', listener);
    window.removeEventListener('pageshow', listener);
  };
}

export function usePublicTheme(initial: ThemePreference) {
  return useSyncExternalStore(subscribe, readPreference, () => initial);
}

function setPreference(value: ThemePreference) {
  // The server reads this non-sensitive, host-only preference on the next request.
  temporary = undefined;
  try {
    document.cookie = publicThemeCookie + '=' + value + '; Path=/; Max-Age=31536000; SameSite=Lax' + (location.protocol === 'https:' ? '; Secure' : '');
    if (readPreference() !== value) temporary = value;
  } catch { temporary = value; }
  window.dispatchEvent(new Event(changed));
}

const darkScheme = '(prefers-color-scheme: dark)';

function subscribeScheme(listener: () => void) {
  const media = window.matchMedia(darkScheme);
  media.addEventListener('change', listener);
  return () => media.removeEventListener('change', listener);
}

function systemPrefersDark() {
  try { return window.matchMedia(darkScheme).matches; } catch { return false; }
}

// Icon-only toggle: the light site shows a moon (switch to dark), the dark site shows a sun (switch to light).
// market.css picks the icon with the same selectors that set the colour scheme, so it is right before hydration
// too, including a stored "system" preference, which keeps following the OS until the visitor picks a theme here.
export function MarketThemeControl({ value }: { value: ThemePreference }) {
  const { t } = useMarket();
  const ready = useMarketReady();
  const systemDark = useSyncExternalStore(subscribeScheme, systemPrefersDark, () => false);
  const dark = value === 'dark' || (value === 'system' && systemDark);
  // The OS scheme is unknown before hydration, so a stored "system" preference gets a neutral name until then.
  const label = value === 'system' && !ready ? t('থিম বদলান', 'Change theme')
    : dark ? t('হালকা থিম চালু করুন', 'Switch to light theme') : t('গাঢ় থিম চালু করুন', 'Switch to dark theme');
  return <button type="button" className="mk-theme-control" aria-label={label} title={label} disabled={!ready}
    onClick={() => setPreference(dark ? 'light' : 'dark')}>
    <Moon className="mk-theme-moon" aria-hidden="true" size={20} strokeWidth={1.9} />
    <Sun className="mk-theme-sun" aria-hidden="true" size={20} strokeWidth={1.9} />
  </button>;
}
