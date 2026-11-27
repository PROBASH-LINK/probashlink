import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import SaudiHub from '@/components/market/SaudiHub';
import { medicalPreviewEnabled } from '@/lib/medical/foundation';
import { getLocalCustomerOffer } from '@/lib/medical/customer-pricing';

// The Saudi Hub page (owner, 27 Nov 2026). It shares the Medical portal's gate with the header's Saudi Hub menu and the
// /medical-booking page, so it exists only where the one open service can be booked.
async function hubOpen() {
  return medicalPreviewEnabled((await headers()).get('host') ?? '');
}

export async function generateMetadata(): Promise<Metadata> {
  if (!await hubOpen()) return {};
  return {
    title: { absolute: 'সৌদি হাব | PROBASH LINK' },
    alternates: { canonical: '/saudi-hub' },
    robots: { index: false, follow: false },
  };
}

export default async function Page() {
  if (!await hubOpen()) notFound();
  // The customer finance pages also need the local QA environment (src/app/medical/finance/layout.tsx).
  const payments = process.env.APP_ENV === 'localqa' && process.env.PROBASHLINK_LOCAL_READ_ONLY === 'true';
  return <SaudiHub medicalFromMinor={getLocalCustomerOffer().tiers.normal.totalMinor} payments={payments}/>;
}
