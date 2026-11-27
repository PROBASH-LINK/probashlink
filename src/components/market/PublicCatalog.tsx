'use client';

import {usePublishNavbarOfferings} from './PublicNavbarContext';
import { agencies as legacyAgencies, countries as legacyCountries, works as legacyWorks, catalogWorkOptions } from './catalog';
import { createContext, useContext } from 'react';
import type { Agency, Offering } from './catalog';

export type PublicCatalog = { mode: 'published' | 'demo'; offerings: Offering[]; agencies?: Agency[]; central?: boolean; messengerReady?: boolean };
const CatalogContext = createContext<PublicCatalog | null>(null);

export function PublicCatalogProvider({ catalog, children }: { catalog: PublicCatalog; children: React.ReactNode }) {
  usePublishNavbarOfferings(catalog.offerings);
  return <CatalogContext.Provider value={catalog}>{children}</CatalogContext.Provider>;
}

export function usePublicCatalog() {
  const catalog = useContext(CatalogContext);
  if (!catalog) throw new Error('Public catalog provider is required');
  const published = catalog.central;
  return { ...catalog, agencies: catalog.agencies ?? legacyAgencies,
    // Owner, 26 Nov 2026: always list the approved destinations by name, even before information is published.
    countries:legacyCountries,
    works:published ? catalogWorkOptions(catalog.offerings) : legacyWorks };
}

export function usePublicOfferings() {
  return usePublicCatalog().offerings;
}
