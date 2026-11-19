import { notFound } from 'next/navigation';
import AgencyProfile from '@/components/market/AgencyProfile';
import { loadMarketplaceDirectory } from '@/components/market/central-catalog.server';

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props) {
  const { slug } = await params;
  const agency = (await loadMarketplaceDirectory()).agencies.find(item => item.id === slug);
  if (!agency) return {};
  return { title: agency.name, alternates: { canonical: '/agencies/' + slug } };
}

export default async function Page({ params }: Props) {
  const { slug } = await params;
  const profile = (await loadMarketplaceDirectory()).profiles.find(row => row.id === slug);
  if (!profile) notFound();
  return <AgencyProfile {...profile} />;
}
