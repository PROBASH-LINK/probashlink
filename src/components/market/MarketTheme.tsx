'use client';

import { Monitor, Moon, Sun } from 'lucide-react';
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

export function MarketThemeControl({ value }: { value: ThemePreference }) {
  const { t } = useMarket();
  const ready = useMarketReady();
  const label = t('পাবলিক সাইটের থিম', 'Public site theme');
  const choices = {
    light: t('হালকা', 'Light'), dark: t('গাঢ়', 'Dark'), system: t('সিস্টেম', 'System'),
  };
  const Icon = value === 'dark' ? Moon : value === 'system' ? Monitor : Sun;
  return <label className="mk-theme-control" title={label + ' · ' + choices[value]}>
    <Icon aria-hidden="true" size={19} strokeWidth={1.9} />
    <span aria-hidden="true">{choices[value]}</span>
    <select aria-label={label} disabled={!ready} value={value} onChange={e => setPreference(publicThemePreference(e.target.value))}>
      {(Object.keys(choices) as ThemePreference[]).map(choice => <option key={choice} value={choice}>{choices[choice]}</option>)}
    </select>
  </label>;
}
