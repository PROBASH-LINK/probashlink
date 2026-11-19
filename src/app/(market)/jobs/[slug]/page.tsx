import { notFound } from 'next/navigation';
import DiscoveryService from '@/components/market/DiscoveryService';
import { loadMarketplaceDirectory } from '@/components/market/central-catalog.server';

type Props = { params: Promise<{ slug: string }> };
export async function generateMetadata({ params }: Props) {
  const { slug } = await params;
  const offer = (await loadMarketplaceDirectory()).offerings.find(row => row.id === slug);
  return offer ? { title: offer.bn, alternates: { canonical: '/jobs/' + offer.id } } : {};
}
export default async function JobPage({ params }: Props) {
  const { slug } = await params;
  const offer = (await loadMarketplaceDirectory()).offerings.find(row => row.id === slug);
  if (!offer) notFound();
  return <DiscoveryService offer={offer} />;
}
