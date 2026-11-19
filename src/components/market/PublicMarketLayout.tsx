import { cookies } from 'next/headers';
import MarketContactConfig from './MarketContactConfig';
import { loadMarketplaceDirectory } from './central-catalog.server';
import { PublicCatalogProvider } from './PublicCatalog';
import MarketShell from './MarketShell';
import { publicThemeCookie, publicThemePreference } from './theme';

export default async function PublicMarketLayout({ children }: { children: React.ReactNode }) {
  const preference = publicThemePreference((await cookies()).get(publicThemeCookie)?.value);
  const { mode, offerings, agencies, central, whatsappReady } = await loadMarketplaceDirectory();
  return <MarketContactConfig whatsappReady={whatsappReady}>
    <PublicCatalogProvider catalog={{ mode, offerings, agencies, central, messengerReady:central && process.env.PROBASHLINK_MARKETPLACE_PAGE_ENTRY==='enabled' }}>
      <MarketShell initialTheme={preference}>{children}</MarketShell>
    </PublicCatalogProvider>
  </MarketContactConfig>;
}
