'use client';

import {createContext, startTransition, useCallback, useContext, useEffect, useMemo, useSyncExternalStore, type ComponentPropsWithoutRef, type ReactNode} from 'react';
import {useRouter} from 'next/navigation';
import {Monitor, Moon, Sun} from 'lucide-react';
import {
  defaultEnterpriseTheme, enterpriseLanguageCookie, enterpriseText, enterpriseThemeCookie,
  type EnterpriseLanguage, type EnterpriseTheme, type ResolvedTheme, type Text,
} from '@/lib/enterprise-ui/preferences';
import {chosenSharedLanguage, readSharedLanguage, rememberLanguageCookie, subscribeSharedLanguage, writeSharedLanguage} from '@/lib/enterprise-ui/language-store';
import {chosenTheme, readTheme, rememberThemeCookie, subscribeTheme, writeTheme} from '@/lib/enterprise-ui/display-store';
import styles from './display-controls.module.css';

type Display = {
  language: EnterpriseLanguage;
  setLanguage: (language: EnterpriseLanguage) => void;
  theme: EnterpriseTheme;
  setTheme: (theme: EnterpriseTheme) => void;
  resolvedTheme: ResolvedTheme;
  t: Text;
};

/** The language the server rendered with; `useMasterLanguage` hydrates from it to avoid a flash. */
export const InitialLanguageContext = createContext<EnterpriseLanguage | undefined>(undefined);
const DisplayContext = createContext<Display | null>(null);

function subscribeMedia(callback: () => void) {
  const media = window.matchMedia('(prefers-color-scheme: dark)');
  media.addEventListener('change', callback);
  return () => media.removeEventListener('change', callback);
}
const systemDark = () => window.matchMedia('(prefers-color-scheme: dark)').matches;
const noMedia = () => false;

/**
 * Holds the viewer's language and colour theme for one enterprise surface.
 * Language is shared with every other dashboard through the existing storage key;
 * theme is remembered in a cookie so the next page paints correctly on the server.
 * Changing either never resets the route, selected agency, filters or form state.
 */
export function EnterpriseDisplayProvider({theme: initialTheme = defaultEnterpriseTheme, language: initialLanguage, children}: {
  theme?: EnterpriseTheme; language?: EnterpriseLanguage; children: ReactNode;
}) {
  const router = useRouter();
  const fallback = initialLanguage ?? 'en';
  const language = useSyncExternalStore(subscribeSharedLanguage, () => readSharedLanguage(fallback), () => fallback);
  const theme = useSyncExternalStore(subscribeTheme, () => readTheme(initialTheme), () => initialTheme);
  const dark = useSyncExternalStore(subscribeMedia, systemDark, noMedia);
  const resolvedTheme: ResolvedTheme = theme === 'system' ? (dark ? 'dark' : 'light') : theme;

  useEffect(() => {
    // Viewers who chose a language or theme before the cookies existed keep them on the next server render.
    // A page's own default is never promoted to a choice, so Bengali-first pages stay Bengali until the viewer picks.
    const chosenLanguage = chosenSharedLanguage(), chosen = chosenTheme();
    if (chosenLanguage && !document.cookie.includes(enterpriseLanguageCookie + '=')) rememberLanguageCookie(chosenLanguage);
    if (chosen && !document.cookie.includes(enterpriseThemeCookie + '=')) rememberThemeCookie(chosen);
  }, [language, theme]);

  // Client text re-renders in place (route, agency, filters and unsaved input stay put);
  // server-rendered text on the page follows through a soft refresh.
  const setLanguage = useCallback((next: EnterpriseLanguage) => {
    writeSharedLanguage(next);
    startTransition(() => router.refresh());
  }, [router]);
  const setTheme = useCallback((next: EnterpriseTheme) => writeTheme(next), []);
  const value = useMemo<Display>(() => ({language, setLanguage, theme, setTheme, resolvedTheme, t: enterpriseText(language)}),
    [language, setLanguage, theme, setTheme, resolvedTheme]);
  return <InitialLanguageContext.Provider value={initialLanguage}>
    <DisplayContext.Provider value={value}>{children}</DisplayContext.Provider>
  </InitialLanguageContext.Provider>;
}

const standalone: Display = {
  language: 'en', setLanguage: writeSharedLanguage, theme: 'light', setTheme: () => undefined, resolvedTheme: 'light', t: enterpriseText('en'),
};

/** Language, theme and the `t(en, bn)` helper for the current enterprise surface. */
export function useEnterpriseDisplay(): Display {
  const context = useContext(DisplayContext);
  const fallbackLanguage = useSyncExternalStore(subscribeSharedLanguage, () => readSharedLanguage('en'), () => 'en' as const);
  if (context) return context;
  return {...standalone, language: fallbackLanguage, t: enterpriseText(fallbackLanguage)};
}

/** Attributes that apply the current language and theme to a surface root. */
export function useEnterpriseSurface() {
  const {language, theme} = useEnterpriseDisplay();
  return {lang: language, 'data-enterprise-ui': '', 'data-natural-case': '', 'data-enterprise-theme': theme} as const;
}

/** A `<div>` surface root with the current language and theme applied. */
export function EnterpriseSurface(props: ComponentPropsWithoutRef<'div'>) {
  const surface = useEnterpriseSurface();
  return <div {...props} {...surface}/>;
}

const themes = [
  {id: 'light', Icon: Sun, en: 'Light', bn: 'লাইট'},
  {id: 'dark', Icon: Moon, en: 'Dark', bn: 'ডার্ক'},
  {id: 'system', Icon: Monitor, en: 'System', bn: 'সিস্টেম'},
] as const;

/** Language (বাংলা | English) and theme (Light, Dark, System) selectors; `show` picks a subset. */
export function EnterpriseDisplayControls({compact = false, className, show = 'all'}:
  {compact?: boolean; className?: string; show?: 'all' | 'language' | 'theme'}) {
  const {language, setLanguage, theme, setTheme, t} = useEnterpriseDisplay();
  return <div className={[styles.controls, className].filter(Boolean).join(' ')} data-compact={compact || undefined}>
    {show !== 'theme' && <div role="group" aria-label={t('Interface language', 'ইন্টারফেসের ভাষা')} className={styles.segment}>
      <button type="button" lang="bn" aria-pressed={language === 'bn'} onClick={() => setLanguage('bn')}>বাংলা</button>
      <button type="button" lang="en" aria-pressed={language === 'en'} onClick={() => setLanguage('en')}>English</button>
    </div>}
    {show !== 'language' && <div role="group" aria-label={t('Colour theme', 'রঙের থিম')} className={styles.segment + ' ' + styles.theme}>
      {themes.map(({id, Icon, en, bn}) => <button key={id} type="button" aria-pressed={theme === id}
        aria-label={t(en + ' theme', bn + ' থিম')} title={t(en + ' theme', bn + ' থিম')} onClick={() => setTheme(id)}>
        <Icon size={16} aria-hidden="true"/><span>{t(en, bn)}</span>
      </button>)}
    </div>}
  </div>;
}
