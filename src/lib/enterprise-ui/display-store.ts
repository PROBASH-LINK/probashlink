'use client';
// Browser-side stores for the theme preference and the navigation rail state.
// Both are external to React (localStorage + cookie), read through useSyncExternalStore.
import {enterpriseThemeCookie, parseEnterpriseTheme, type EnterpriseTheme} from './preferences';

const themeListeners = new Set<() => void>();
let memoryTheme: EnterpriseTheme | undefined;

export function readTheme(fallback: EnterpriseTheme): EnterpriseTheme {
  if (memoryTheme) return memoryTheme;
  try { return parseEnterpriseTheme(localStorage.getItem(enterpriseThemeCookie)) ?? fallback; } catch { return fallback; }
}
/** The theme the viewer explicitly chose, if any (never a page default). */
export function chosenTheme(): EnterpriseTheme | undefined {
  if (memoryTheme) return memoryTheme;
  try { return parseEnterpriseTheme(localStorage.getItem(enterpriseThemeCookie)); } catch { return undefined; }
}
export function subscribeTheme(callback: () => void) {
  themeListeners.add(callback);
  const storage = (event: StorageEvent) => { if (event.key === enterpriseThemeCookie || event.key === null) { memoryTheme = undefined; callback(); } };
  window.addEventListener('storage', storage);
  return () => { themeListeners.delete(callback); window.removeEventListener('storage', storage); };
}
export function rememberThemeCookie(value: EnterpriseTheme) {
  try { document.cookie = `${enterpriseThemeCookie}=${value}; path=/; max-age=31536000; samesite=lax`; } catch { /* optional */ }
}
export function writeTheme(next: EnterpriseTheme) {
  memoryTheme = next;
  try { localStorage.setItem(enterpriseThemeCookie, next); memoryTheme = undefined; } catch { /* keep the in-memory value for this tab */ }
  rememberThemeCookie(next);
  themeListeners.forEach(listener => listener());
}

const railKey = 'probashlink-enterprise-rail';
const railListeners = new Set<() => void>();
let memoryRail: boolean | undefined;
export function readRailCollapsed(): boolean {
  if (memoryRail !== undefined) return memoryRail;
  try { return localStorage.getItem(railKey) === 'collapsed'; } catch { return false; }
}
export const railCollapsedOnServer = () => false;
export function subscribeRail(callback: () => void) { railListeners.add(callback); return () => { railListeners.delete(callback); }; }
export function writeRailCollapsed(next: boolean) {
  memoryRail = next;
  try { localStorage.setItem(railKey, next ? 'collapsed' : 'open'); memoryRail = undefined; } catch { /* optional */ }
  railListeners.forEach(listener => listener());
}
