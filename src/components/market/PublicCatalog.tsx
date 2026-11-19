'use client';

import { agencies as legacyAgencies } from './catalog';
import { createContext, useContext } from 'react';
import type { Agency, Offering } from './catalog';

export type PublicCatalog = { mode: 'published' | 'demo'; offerings: Offering[]; agencies?: Agency[]; central?: boolean; messengerReady?: boolean };
const CatalogContext = createContext<PublicCatalog | null>(null);

export function PublicCatalogProvider({ catalog, children }: { catalog: PublicCatalog; children: React.ReactNode }) {
  return <CatalogContext.Provider value={catalog}>{children}</CatalogContext.Provider>;
}

export function usePublicCatalog() {
  const catalog = useContext(CatalogContext);
  if (!catalog) throw new Error('Public catalog provider is required');
  return { ...catalog, agencies: catalog.agencies ?? legacyAgencies };
}

export function usePublicOfferings() {
  return usePublicCatalog().offerings;
}
