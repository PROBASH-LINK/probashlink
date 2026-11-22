import { cookies } from 'next/headers';
import { loadMarketplaceDirectory } from './central-catalog.server';
import { PublicCatalogProvider } from './PublicCatalog';
import MarketShell from './MarketShell';
import { publicThemeCookie, publicThemePreference } from './theme';

export default async function PublicMarketLayout({ children }: { children: React.ReactNode }) {
  const preference = publicThemePreference((await cookies()).get(publicThemeCookie)?.value);
  const { mode, offerings, agencies, central } = await loadMarketplaceDirectory();
  return (
    <PublicCatalogProvider catalog={{ mode, offerings, agencies, central }}>
      <MarketShell initialTheme={preference}>{children}</MarketShell>
    </PublicCatalogProvider>
  );
}
