import { cookies, headers } from 'next/headers';
import { medicalPreviewEnabled } from '@/lib/medical/foundation';
import { getLocalCustomerOffer } from '@/lib/medical/customer-pricing';
import { loadMarketplaceDirectory } from './central-catalog.server';
import { PublicCatalogProvider } from './PublicCatalog';
import MarketShell from './MarketShell';
import MarketLoadError from './MarketLoadError';
import { publicThemeCookie, publicThemePreference } from './theme';

export default async function PublicMarketLayout({ children }: { children: React.ReactNode }) {
  const preference = publicThemePreference((await cookies()).get(publicThemeCookie)?.value);
  // Owner, 26 Nov 2026: the Medical entries use the Medical portal's own gate (today the local preview only), so the
  // public site never links to a closed page. Hosted Medical Activation changes that gate, and these follow it.
  const medicalBooking = medicalPreviewEnabled((await headers()).get('host') ?? '');
  // The diagnostic-partner pages also need the local QA environment (src/app/medical/partners/layout.tsx).
  const medicalPartners = medicalBooking && process.env.APP_ENV === 'localqa';
  // The Saudi Hub menu (owner, 27 Nov 2026) quotes the Medical service's lowest total, read where the Medical pages are open.
  const medicalFromMinor = medicalBooking ? getLocalCustomerOffer().tiers.normal.totalMinor : undefined;
  const { mode, offerings, agencies, central, unavailable } = await loadMarketplaceDirectory();
  return (
    <PublicCatalogProvider catalog={{ mode, offerings, agencies, central }}>
      <MarketShell initialTheme={preference} medicalBooking={medicalBooking} medicalPartners={medicalPartners} medicalFromMinor={medicalFromMinor}>{unavailable ? <MarketLoadError /> : children}</MarketShell>
    </PublicCatalogProvider>
  );
}
