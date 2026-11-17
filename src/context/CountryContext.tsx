// ফাইল পাথ: src/context/CountryContext.tsx
"use client";

import { createContext, useContext, useState, useSyncExternalStore, ReactNode } from "react";
import {DEFAULT_COUNTRY, normalizeCountry, restoreFinanceCountry} from '@/lib/finance/country-scope';

interface CountryContextType {
  selectedCountry: string;
  setSelectedCountry: (country: string) => void;
  ready: boolean;
  countryNotice: string;
}

const CountryContext = createContext<CountryContextType | undefined>(undefined);

function subscribeCountry(listener:()=>void) {
  window.addEventListener('storage',listener);
  window.addEventListener('probashlink-country-change',listener);
  return () => {window.removeEventListener('storage',listener);window.removeEventListener('probashlink-country-change',listener);};
}

export function CountryProvider({ children, storageKey = 'globalCountry', validated = false }: { children: ReactNode; storageKey?: string; validated?: boolean }) {
  const snapshot = useSyncExternalStore(
    subscribeCountry,
    () => {
      try { return JSON.stringify([localStorage.getItem(storageKey), localStorage.getItem('globalCountry')]); }
      catch { return 'unavailable'; }
    },
    () => 'server',
  );
  const [selection, setSelection] = useState<{key:string;validated:boolean;country:string;notice:string}|null>(null);
  const ready = snapshot !== 'server' || !validated;
  let selectedCountry: string = DEFAULT_COUNTRY;
  let countryNotice = '';
  if(snapshot === 'unavailable') countryNotice = 'দেশ সংরক্ষণ পড়া যায়নি। এই পৃষ্ঠায় দেশ নির্বাচন করতে পারবেন।';
  else if(snapshot !== 'server') {
    const [savedCountry, fallback] = JSON.parse(snapshot) as [string|null,string|null];
    if(validated) {
      const restored = restoreFinanceCountry(savedCountry,fallback);
      selectedCountry = restored.country;
      if(restored.invalid) countryNotice = 'আগের সংরক্ষিত দেশটি বৈধ নয়। Saudi Arabia দেখানো হচ্ছে; প্রয়োজন হলে দেশ নির্বাচন করুন।';
    } else if(savedCountry) selectedCountry = savedCountry;
  }
  if(selection?.key === storageKey && selection.validated === validated) {
    selectedCountry = selection.country; countryNotice = selection.notice;
  }
  const handleCountryChange = (country: string) => {
    const nextCountry = validated ? normalizeCountry(country) : country;
    if(!nextCountry) {
      setSelection({key:storageKey,validated,country:selectedCountry,notice:'তালিকা থেকে একটি বৈধ দেশ নির্বাচন করুন।'});
      return;
    }
    let notice = '';
    try { localStorage.setItem(storageKey,nextCountry); window.dispatchEvent(new Event('probashlink-country-change')); }
    catch { notice = 'দেশ এই পৃষ্ঠায় বদলেছে; ব্রাউজারে সংরক্ষণ করা যায়নি।'; }
    setSelection({key:storageKey,validated,country:nextCountry,notice});
  };

  return (
    <CountryContext.Provider value={{ selectedCountry, setSelectedCountry: handleCountryChange, ready, countryNotice }}>
      {children}
    </CountryContext.Provider>
  );
}

export function useCountry() {
  const context = useContext(CountryContext);
  if (context === undefined) {
    throw new Error("useCountry must be used within a CountryProvider");
  }
  return context;
}
