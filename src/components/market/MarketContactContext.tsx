'use client';

import { createContext, useContext, type ReactNode } from 'react';
import type { PublicContact } from './contact-settings';

const ContactConfig = createContext<PublicContact | null>(null);

export function MarketContactProvider({ value, children }: { value: PublicContact | null; children: ReactNode }) {
  return <ContactConfig.Provider value={value}>{children}</ContactConfig.Provider>;
}

export function useMarketContact() {
  return useContext(ContactConfig);
}
