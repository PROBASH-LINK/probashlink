'use client';

import { useSyncExternalStore } from 'react';
import { useSearchParams } from 'next/navigation';

const subscribeHydration = () => () => {};
const clientSnapshot = () => true;
const serverSnapshot = () => false;

// URL-driven controls can accept changes once their navigation handlers are attached.
export function useMarketReady() {
  return useSyncExternalStore(subscribeHydration, clientSnapshot, serverSnapshot);
}

export function useMarket() {
  const params = useSearchParams();
  const lang = params.get('lang') === 'en' ? 'en' as const : 'bn' as const;
  const t = (bn: string, en: string) => lang === 'bn' ? bn : en;
  function href(path: string, updates: Record<string, string | undefined> = {}) {
    const query = new URLSearchParams();
    if (lang === 'en') query.set('lang', 'en');
    for (const [key, value] of Object.entries(updates)) {
      if (value) query.set(key, value);
      else query.delete(key);
    }
    const suffix = query.toString();
    return suffix ? path + '?' + suffix : path;
  }
  return { lang, t, params, href };
}
