'use client';

import { createContext, useContext } from 'react';
import type { Offering } from './catalog';

export type PublicCatalog = { mode: 'published' | 'demo'; offerings: Offering[] };
const CatalogContext = createContext<PublicCatalog | null>(null);

export function PublicCatalogProvider({ catalog, children }: { catalog: PublicCatalog; children: React.ReactNode }) {
  return <CatalogContext.Provider value={catalog}>{children}</CatalogContext.Provider>;
}

export function usePublicCatalog() {
  const catalog = useContext(CatalogContext);
  if (!catalog) throw new Error('Public catalog provider is required');
  return catalog;
}

export function usePublicOfferings() {
  return usePublicCatalog().offerings;
}
