import { notFound } from 'next/navigation';
import AgencyProfile from '@/components/market/AgencyProfile';
import { agencies } from '@/components/market/catalog';
import { readPublicAgency } from '@/components/market/public-catalog.server';

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props) {
  const { slug } = await params;
  const agency = agencies.find(item => item.id === slug);
  if (!agency) return {};
  return { title: agency.name, alternates: { canonical: '/agencies/' + slug } };
}

export default async function Page({ params }: Props) {
  const { slug } = await params;
  const profile = readPublicAgency(slug);
  if (!profile) notFound();
  return <AgencyProfile {...profile} />;
}
