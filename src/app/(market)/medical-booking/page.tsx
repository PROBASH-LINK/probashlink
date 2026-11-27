import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import MedicalBooking from '@/components/market/MedicalBooking';
import { medicalPreviewEnabled } from '@/lib/medical/foundation';
import { getLocalCustomerOffer } from '@/lib/medical/customer-pricing';

// Public explainer for the Saudi medical service (owner, 26 Nov 2026). It uses the Medical portal's own gate, so it
// exists only where /medical/customer (the one booking flow, which this page links to) is open.
async function medicalOpen() {
  return medicalPreviewEnabled((await headers()).get('host') ?? '');
}

export async function generateMetadata(): Promise<Metadata> {
  if (!await medicalOpen()) return {};
  return {
    title: { absolute: 'মেডিকেল বুকিং | PROBASH LINK' },
    alternates: { canonical: '/medical-booking' },
    robots: { index: false, follow: false },
  };
}

export default async function Page() {
  if (!await medicalOpen()) notFound();
  // The customer finance pages also need the local QA environment (src/app/medical/finance/layout.tsx).
  const payments = process.env.APP_ENV === 'localqa' && process.env.PROBASHLINK_LOCAL_READ_ONLY === 'true';
  const { packageMinor, estimatedMedicalMinor, estimatedAppointmentMinor, tiers } = getLocalCustomerOffer();
  return <MedicalBooking offer={{ packageMinor, estimatedMedicalMinor, estimatedAppointmentMinor, tiers }} payments={payments}/>;
}
