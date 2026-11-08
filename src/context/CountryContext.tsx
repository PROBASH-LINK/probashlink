// ফাইল পাথ: src/context/CountryContext.tsx
"use client";

import { createContext, useContext, useState, useEffect, ReactNode } from "react";
import {DEFAULT_COUNTRY, normalizeCountry, restoreFinanceCountry} from '@/lib/finance/country-scope';

interface CountryContextType {
  selectedCountry: string;
  setSelectedCountry: (country: string) => void;
  ready: boolean;
  countryNotice: string;
}

const CountryContext = createContext<CountryContextType | undefined>(undefined);

export function CountryProvider({ children, storageKey = 'globalCountry', validated = false }: { children: ReactNode; storageKey?: string; validated?: boolean }) {
  const [selectedCountry, setSelectedCountry] = useState<string>("Saudi Arabia");
  const [ready, setReady] = useState(!validated);
  const [countryNotice, setCountryNotice] = useState('');

  // পেজ রিলোড হলেও যেন দেশ সেভ থাকে, তাই localStorage ব্যবহার করা হলো
  useEffect(() => {
    try {
      const savedCountry = localStorage.getItem(storageKey);
      if (validated) {
        const restored = restoreFinanceCountry(savedCountry, localStorage.getItem('globalCountry'));
        setSelectedCountry(restored.country);
        if (restored.invalid) setCountryNotice('আগের সংরক্ষিত দেশটি বৈধ নয়। Saudi Arabia দেখানো হচ্ছে; প্রয়োজন হলে দেশ নির্বাচন করুন।');
      } else if (savedCountry) setSelectedCountry(savedCountry);
    } catch {
      setSelectedCountry(DEFAULT_COUNTRY);
      setCountryNotice('দেশ সংরক্ষণ পড়া যায়নি। এই পৃষ্ঠায় দেশ নির্বাচন করতে পারবেন।');
    } finally { setReady(true); }
  }, [storageKey, validated]);

  const handleCountryChange = (country: string) => {
    const nextCountry = validated ? normalizeCountry(country) : country;
    if (!nextCountry) { setCountryNotice('তালিকা থেকে একটি বৈধ দেশ নির্বাচন করুন।'); return; }
    setSelectedCountry(nextCountry);
    setCountryNotice('');
    try { localStorage.setItem(storageKey, nextCountry); }
    catch { setCountryNotice('দেশ এই পৃষ্ঠায় বদলেছে; ব্রাউজারে সংরক্ষণ করা যায়নি।'); }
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
