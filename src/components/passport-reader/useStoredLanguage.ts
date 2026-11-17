'use client';
import {useState, useSyncExternalStore} from 'react';
const events = ['storage', 'probashlink-master-language', 'probashlink-staff-language', 'probashlink-accounts-language', 'probashlink-operations-language', 'probashlink-company-admin-language', 'probashlink-operations-language-changed', 'probashlink-company-admin-language-changed'];
function subscribe(listener: () => void) {
  events.forEach(event => window.addEventListener(event, listener));
  return () => events.forEach(event => window.removeEventListener(event, listener));
}
const serverLanguage = () => 'bn' as const;
/** Reads an external preference without an extra effect render; toggles remain local to the form. */
export function useStoredLanguage(key: string) {
  const saved = useSyncExternalStore(subscribe, () => {try {return localStorage.getItem(key) === 'en' ? 'en' : 'bn';} catch {return 'bn';}}, serverLanguage);
  const [choice, setChoice] = useState<{key: string; language: 'bn' | 'en'} | null>(null);
  return {language: choice?.key === key ? choice.language : saved, setLanguage: (language: 'bn' | 'en') => setChoice({key, language})};
}
