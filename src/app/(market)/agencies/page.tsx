import AgencyDirectory from '@/components/market/AgencyDirectory';

import { loadMarketplaceDirectory } from '@/components/market/central-catalog.server';

export const metadata = {
  title: 'এজেন্সি ডিরেক্টরি',
  alternates: { canonical: '/agencies' },
};

export default async function Page() {
  const { profiles } = await loadMarketplaceDirectory();
  const legalNames = Object.fromEntries(profiles.map(agency => [agency.id, agency.legalName]));
  return <AgencyDirectory legalNames={legalNames} />;
}
