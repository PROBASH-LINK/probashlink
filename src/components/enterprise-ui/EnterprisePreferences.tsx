'use client';

import {createContext, startTransition, useCallback, useContext, useEffect, useMemo, useSyncExternalStore, type ComponentPropsWithoutRef, type ReactNode} from 'react';
import {useRouter} from 'next/navigation';
import {
  defaultEnterpriseTheme, enterpriseLanguageCookie, enterpriseText,
  type EnterpriseLanguage, type EnterpriseTheme, type ResolvedTheme, type Text,
} from '@/lib/enterprise-ui/preferences';
import {chosenSharedLanguage, readSharedLanguage, rememberLanguageCookie, subscribeSharedLanguage, writeSharedLanguage} from '@/lib/enterprise-ui/language-store';
import styles from './display-controls.module.css';

type Display = {
  language: EnterpriseLanguage;
  setLanguage: (language: EnterpriseLanguage) => void;
  theme: EnterpriseTheme;
  resolvedTheme: ResolvedTheme;
  t: Text;
};

/** The language the server rendered with; `useMasterLanguage` hydrates from it to avoid a flash. */
export const InitialLanguageContext = createContext<EnterpriseLanguage | undefined>(undefined);
const DisplayContext = createContext<Display | null>(null);

/** Share language changes across operational screens without losing form state. */
export function EnterpriseDisplayProvider({language: initialLanguage, children}: {
  theme?: EnterpriseTheme; language?: EnterpriseLanguage; children: ReactNode;
}) {
  const router = useRouter();
  const fallback = initialLanguage ?? 'en';
  const language = useSyncExternalStore(subscribeSharedLanguage, () => readSharedLanguage(fallback), () => fallback);
  useEffect(() => {
    const chosenLanguage = chosenSharedLanguage();
    if (chosenLanguage && !document.cookie.includes(enterpriseLanguageCookie + '=')) rememberLanguageCookie(chosenLanguage);
  }, [language]);

  // Client text re-renders in place (route, agency, filters and unsaved input stay put);
  // server-rendered text on the page follows through a soft refresh.
  const setLanguage = useCallback((next: EnterpriseLanguage) => {
    writeSharedLanguage(next);
    startTransition(() => router.refresh());
  }, [router]);
  const value = useMemo<Display>(() => ({language, setLanguage, theme: defaultEnterpriseTheme, resolvedTheme: 'dark', t: enterpriseText(language)}),
    [language, setLanguage]);
  return <InitialLanguageContext.Provider value={initialLanguage}>
    <DisplayContext.Provider value={value}>{children}</DisplayContext.Provider>
  </InitialLanguageContext.Provider>;
}

const standalone: Display = {
  language: 'en', setLanguage: writeSharedLanguage, theme: defaultEnterpriseTheme, resolvedTheme: 'dark', t: enterpriseText('en'),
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

export function EnterpriseDisplayControls({compact = false, className}:
  {compact?: boolean; className?: string}) {
  const {language, setLanguage, t} = useEnterpriseDisplay();
  return <div className={[styles.controls, className].filter(Boolean).join(' ')} data-compact={compact || undefined}>
    <div role="group" aria-label={t('Interface language', 'ইন্টারফেসের ভাষা')} className={styles.segment}>
      <button type="button" lang="bn" aria-pressed={language === 'bn'} onClick={() => setLanguage('bn')}>বাংলা</button>
      <button type="button" lang="en" aria-pressed={language === 'en'} onClick={() => setLanguage('en')}>English</button>
    </div>
  </div>;
}
