'use client';

import { createContext, useContext, useEffect, useSyncExternalStore, type ReactNode } from 'react';

export type ThemePreference = 'light' | 'dark' | 'system';
const key = 'alislah-dashboard-theme';
const changed = 'alislah-theme';
let memoryPreference: ThemePreference | undefined;
function preference(): ThemePreference {
  if (memoryPreference) return memoryPreference;
  try { const saved = localStorage.getItem(key); if (saved === 'light' || saved === 'dark') return saved; } catch { /* Private browsing can deny storage. */ }
  return 'system';
}
function resolved(): 'light' | 'dark' {
  const saved = preference();
  return saved === 'system' ? (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : saved;
}
function subscribe(callback: () => void) {
  const media = window.matchMedia('(prefers-color-scheme: dark)');
  const storage = (event: StorageEvent) => { if (event.key === key || event.key === null) { memoryPreference = undefined; callback(); } };
  window.addEventListener(changed, callback); window.addEventListener('storage', storage); media.addEventListener('change', callback);
  return () => { window.removeEventListener(changed, callback); window.removeEventListener('storage', storage); media.removeEventListener('change', callback); };
}
function snapshot() { return `${preference()}:${resolved()}`; }
function setPreference(value: ThemePreference) {
  memoryPreference = value;
  try { localStorage.setItem(key, value); memoryPreference = undefined; } catch { /* Still apply the choice for this tab. */ }
  document.documentElement.dataset.theme = resolved();
  window.dispatchEvent(new Event(changed));
}
const ThemeContext = createContext({ theme: 'light' as 'light' | 'dark', preference: 'system' as ThemePreference, setPreference });
export function useTheme() { return useContext(ThemeContext); }

export default function ThemeProvider({ children }: { children: ReactNode }) {
  const value = useSyncExternalStore(subscribe, snapshot, () => 'system:light');
  const [saved, theme] = value.split(':') as [ThemePreference, 'light' | 'dark'];
  // Resolve the browser preference again on hydration; the server's light
  // snapshot must not overwrite the pre-paint script's dark selection.
  useEffect(() => { document.documentElement.dataset.theme = resolved(); }, [theme]);
  return <ThemeContext.Provider value={{ theme, preference: saved, setPreference }}>{children}</ThemeContext.Provider>;
}
