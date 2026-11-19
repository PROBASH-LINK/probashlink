'use client';

import { agencies as legacyAgencies, countries as legacyCountries, works as legacyWorks, catalogWorkOptions } from './catalog';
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
  const published = catalog.central && catalog.offerings.length>0;
  return { ...catalog, agencies: catalog.agencies ?? legacyAgencies,
    countries:published ? legacyCountries.filter(c=>catalog.offerings.some(o=>o.country===c.id)) : legacyCountries,
    works:published ? catalogWorkOptions(catalog.offerings) : legacyWorks };
}

export function usePublicOfferings() {
  return usePublicCatalog().offerings;
}
