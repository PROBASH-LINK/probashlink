import AgencyDirectory from '@/components/market/AgencyDirectory';

import { agencies } from '@/components/market/catalog';
import { readPublicAgency } from '@/components/market/public-catalog.server';

export const metadata = {
  title: 'এজেন্সি ডিরেক্টরি',
  alternates: { canonical: '/agencies' },
};

export default function Page() {
  const legalNames = Object.fromEntries(agencies.map(agency => [agency.id, readPublicAgency(agency.id)?.legalName || agency.name]));
  return <AgencyDirectory legalNames={legalNames} />;
}
