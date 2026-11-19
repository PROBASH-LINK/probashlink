import { notFound } from 'next/navigation';
import DiscoveryService from '@/components/market/DiscoveryService';
import { readPublicCatalog } from '@/components/market/public-catalog.server';

type Props = { params: Promise<{ slug: string }> };
export async function generateMetadata({ params }: Props) {
  const { slug } = await params;
  const offer = readPublicCatalog().offerings.find(row => row.id === slug);
  return offer ? { title: offer.bn, alternates: { canonical: '/jobs/' + offer.id } } : {};
}
export default async function JobPage({ params }: Props) {
  const { slug } = await params;
  const offer = readPublicCatalog().offerings.find(row => row.id === slug);
  if (!offer) notFound();
  return <DiscoveryService offer={offer} />;
}
