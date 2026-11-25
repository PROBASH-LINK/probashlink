'use client';

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  useTransition,
  type ComponentPropsWithoutRef,
  type ReactNode,
} from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Monitor, Moon, Sun } from 'lucide-react';
import {
  medicalLanguageCookie,
  medicalText,
  medicalThemeCookie,
  sharedLanguageStorageKey,
  type MedicalLanguage,
  type MedicalText,
  type MedicalTheme,
} from '@/lib/medical/ui-preferences';
import styles from './display-controls.module.css';

type Preferences = {
  lang: MedicalLanguage;
  theme: MedicalTheme;
  t: MedicalText;
  setLanguage: (lang: MedicalLanguage) => void;
  setTheme: (theme: MedicalTheme) => void;
  pending: boolean;
};

const fallback: Preferences = {
  lang: 'bn',
  theme: 'light',
  t: medicalText('bn'),
  setLanguage: () => undefined,
  setTheme: () => undefined,
  pending: false,
};
const Context = createContext<Preferences>(fallback);

function remember(name: string, value: string) {
  document.cookie = `${name}=${value}; path=/; max-age=31536000; samesite=lax`;
}

/**
 * Holds the viewer's language and theme for one Medical surface. Changing either
 * re-renders client text in place (so filters, selections and unsaved form input
 * stay put) and then refreshes server-rendered text without a full reload.
 */
export function MedicalPreferencesProvider({
  lang: initialLang,
  theme: initialTheme,
  children,
}: {
  lang: MedicalLanguage;
  theme: MedicalTheme;
  children: ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();
  const [pending, startTransition] = useTransition();
  const [chosenLang, setChosenLang] = useState<MedicalLanguage>();
  const [chosenTheme, setChosenTheme] = useState<MedicalTheme>();
  const lang = chosenLang ?? initialLang;
  const theme = chosenTheme ?? initialTheme;

  const setLanguage = useCallback(
    (next: MedicalLanguage) => {
      setChosenLang(next);
      remember(medicalLanguageCookie, next);
      try {
        localStorage.setItem(sharedLanguageStorageKey, next);
        window.dispatchEvent(new Event(sharedLanguageStorageKey));
      } catch {
        /* The cookie alone keeps the preference when storage is unavailable. */
      }
      startTransition(() => {
        if (search.has('lang')) {
          const query = new URLSearchParams(search.toString());
          query.set('lang', next);
          router.replace(pathname + '?' + query.toString(), { scroll: false });
        } else {
          router.refresh();
        }
      });
    },
    [pathname, router, search],
  );

  const setTheme = useCallback((next: MedicalTheme) => {
    setChosenTheme(next);
    remember(medicalThemeCookie, next);
  }, []);

  const value = useMemo(
    () => ({ lang, theme, t: medicalText(lang), setLanguage, setTheme, pending }),
    [lang, theme, setLanguage, setTheme, pending],
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useMedicalPreferences() {
  return useContext(Context);
}

/** `t(english, bengali)` for the current Medical interface language. */
export function useMedicalText() {
  return useContext(Context).t;
}

/** Attributes that apply the current language and theme to a surface root. */
export function useMedicalSurface() {
  const { lang, theme } = useContext(Context);
  return {
    lang,
    'data-medical-ui': '',
    'data-natural-case': '',
    'data-medical-theme': theme,
  } as const;
}

/** The Medical `<main>` root with the current language and theme applied. */
export function MedicalMain(props: ComponentPropsWithoutRef<'main'>) {
  const surface = useMedicalSurface();
  return <main {...props} {...surface} />;
}

/** Provider plus `<main>` for server-rendered Medical layouts. */
export function MedicalSurface({
  lang,
  theme,
  ...props
}: ComponentPropsWithoutRef<'main'> & { lang: MedicalLanguage; theme: MedicalTheme }) {
  return (
    <MedicalPreferencesProvider lang={lang} theme={theme}>
      <MedicalMain {...props} />
    </MedicalPreferencesProvider>
  );
}

const themes = [
  { id: 'light', Icon: Sun, en: 'Light', bn: 'লাইট' },
  { id: 'dark', Icon: Moon, en: 'Dark', bn: 'ডার্ক' },
  { id: 'system', Icon: Monitor, en: 'System', bn: 'সিস্টেম' },
] as const;

/** Language (বাংলা | English) and theme (Light, Dark, System) selectors. */
export function MedicalDisplayControls({ compact = false }: { compact?: boolean }) {
  const { lang, theme, t, setLanguage, setTheme, pending } = useMedicalPreferences();
  return (
    <div className={styles.controls} data-compact={compact || undefined} aria-busy={pending || undefined}>
      <div role="group" aria-label={t('Interface language', 'ইন্টারফেসের ভাষা')} className={styles.segment}>
        <button type="button" lang="bn" aria-pressed={lang === 'bn'} onClick={() => setLanguage('bn')}>
          বাংলা
        </button>
        <button type="button" lang="en" aria-pressed={lang === 'en'} onClick={() => setLanguage('en')}>
          English
        </button>
      </div>
      <div role="group" aria-label={t('Colour theme', 'রঙের থিম')} className={styles.segment + ' ' + styles.theme}>
        {themes.map(({ id, Icon, en, bn }) => (
          <button
            key={id}
            type="button"
            aria-pressed={theme === id}
            aria-label={t(en + ' theme', bn + ' থিম')}
            title={t(en + ' theme', bn + ' থিম')}
            onClick={() => setTheme(id)}
          >
            <Icon size={16} aria-hidden="true" />
            <span>{t(en, bn)}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
