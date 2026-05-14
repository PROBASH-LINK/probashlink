// ফাইল পাথ: src/context/CountryContext.tsx
"use client";

import { createContext, useContext, useState, useEffect, ReactNode } from "react";

interface CountryContextType {
  selectedCountry: string;
  setSelectedCountry: (country: string) => void;
}

const CountryContext = createContext<CountryContextType | undefined>(undefined);

export function CountryProvider({ children }: { children: ReactNode }) {
  const [selectedCountry, setSelectedCountry] = useState<string>("Saudi Arabia");

  // পেজ রিলোড হলেও যেন দেশ সেভ থাকে, তাই localStorage ব্যবহার করা হলো
  useEffect(() => {
    const savedCountry = localStorage.getItem("globalCountry");
    if (savedCountry) {
      setSelectedCountry(savedCountry);
    }
  }, []);

  const handleCountryChange = (country: string) => {
    setSelectedCountry(country);
    localStorage.setItem("globalCountry", country);
  };

  return (
    <CountryContext.Provider value={{ selectedCountry, setSelectedCountry: handleCountryChange }}>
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