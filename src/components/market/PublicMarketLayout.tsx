import { cookies } from 'next/headers';
import MarketContactConfig from './MarketContactConfig';
import { readPublicCatalog } from './public-catalog.server';
import { PublicCatalogProvider } from './PublicCatalog';
import MarketShell from './MarketShell';
import { publicThemeCookie, publicThemePreference } from './theme';

export default async function PublicMarketLayout({ children }: { children: React.ReactNode }) {
  const preference = publicThemePreference((await cookies()).get(publicThemeCookie)?.value);
  return <MarketContactConfig>
    <PublicCatalogProvider catalog={readPublicCatalog()}>
      <MarketShell initialTheme={preference}>{children}</MarketShell>
    </PublicCatalogProvider>
  </MarketContactConfig>;
}
