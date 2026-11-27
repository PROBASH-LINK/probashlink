'use client';
import {useSyncExternalStore} from 'react';
import {Moon, Sun} from 'lucide-react';
import type {ThemePreference} from '@/components/theme/ThemeProvider';
import {publicThemeCookie, publicThemePreference, type PublicTheme} from './theme';
import {useMarket} from './navigation';

// The public site's theme store (owner, 27 Nov 2026): dark by default, light on request, remembered in a cookie for a
// year. The server passes the cookie's value as the initial theme, so the first client render matches the HTML.
const listeners=new Set<() => void>();
let current: PublicTheme|undefined;
function subscribe(listener: () => void){listeners.add(listener);return ()=>{listeners.delete(listener);};}
export function setPublicTheme(theme: PublicTheme){
  if(current===theme)return;
  current=theme;
  document.cookie=publicThemeCookie+'='+theme+'; Max-Age=31536000; Path=/; SameSite=Lax';
  for(const listener of listeners)listener();
}
export function usePublicTheme(initial: ThemePreference|PublicTheme): PublicTheme{
  const fallback=publicThemePreference(initial);
  return useSyncExternalStore(subscribe,()=>current??fallback,()=>fallback);
}

/** The switch itself: an icon button beside the language toggle, or a full row inside the drawer. */
export function MarketThemeControl({value, variant='icon'}: {value: PublicTheme; variant?: 'icon'|'row'}){
  const {t}=useMarket();
  const next: PublicTheme=value==='dark'?'light':'dark';
  const label=next==='light'?t('লাইট মোডে দেখুন','Switch to light mode'):t('ডার্ক মোডে দেখুন','Switch to dark mode');
  const Icon=next==='light'?Sun:Moon;
  if(variant==='row')return <button type="button" className="mk-theme-row" onClick={()=>setPublicTheme(next)}>
    <Icon size={20} aria-hidden="true"/>{label}</button>;
  return <button type="button" className="mk-icon-action mk-theme" aria-label={label} title={label} onClick={()=>setPublicTheme(next)}>
    <Icon size={20} aria-hidden="true"/></button>;
}
