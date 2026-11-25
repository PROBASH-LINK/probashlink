'use client';
// One browser-side language store for every enterprise surface. The Master shell,
// the Batch 02 dashboards and Medical all read the same localStorage key, so a
// change made on one dashboard follows the viewer to the next.
import {enterpriseLanguageCookie, sharedLanguageStorageKey, type EnterpriseLanguage} from './preferences';

let memoryLanguage: EnterpriseLanguage | undefined;

export function readSharedLanguage(fallback: EnterpriseLanguage = 'en'): EnterpriseLanguage {
  if (memoryLanguage) return memoryLanguage;
  try {
    const stored = localStorage.getItem(sharedLanguageStorageKey);
    return stored === 'bn' ? 'bn' : stored === 'en' ? 'en' : fallback;
  } catch { return fallback; }
}

/** The language the viewer explicitly chose on some dashboard, if any (never a page default). */
export function chosenSharedLanguage(): EnterpriseLanguage | undefined {
  try {
    const stored = memoryLanguage ?? localStorage.getItem(sharedLanguageStorageKey);
    return stored === 'bn' || stored === 'en' ? stored : undefined;
  } catch { return memoryLanguage; }
}

export function subscribeSharedLanguage(callback: () => void) {
  const storage = (event: StorageEvent) => {
    if (event.key === sharedLanguageStorageKey || event.key === null) { memoryLanguage = undefined; callback(); }
  };
  window.addEventListener(sharedLanguageStorageKey, callback);
  window.addEventListener('storage', storage);
  return () => {
    window.removeEventListener(sharedLanguageStorageKey, callback);
    window.removeEventListener('storage', storage);
  };
}

export function rememberLanguageCookie(value: EnterpriseLanguage) {
  try { document.cookie = `${enterpriseLanguageCookie}=${value}; path=/; max-age=31536000; samesite=lax`; }
  catch { /* Cookies are optional for the in-tab preference. */ }
}

export function writeSharedLanguage(next: EnterpriseLanguage) {
  if (next !== 'bn' && next !== 'en') return;
  memoryLanguage = next;
  try { localStorage.setItem(sharedLanguageStorageKey, next); memoryLanguage = undefined; }
  catch { /* Keep this tab's preference when storage is unavailable. */ }
  rememberLanguageCookie(next);
  window.dispatchEvent(new Event(sharedLanguageStorageKey));
}
