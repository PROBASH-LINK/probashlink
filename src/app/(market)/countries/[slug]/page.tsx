import { notFound } from 'next/navigation';
import { CountryDetail } from '@/components/market/DiscoveryCountry';
import { countries } from '@/components/market/catalog';

type Props = { params: Promise<{ slug: string }> };
export async function generateMetadata({ params }: Props) {
  const { slug } = await params;
  const country = countries.find(row => row.id === slug);
  return country ? { title: country.bn + ' | দেশের তথ্য', alternates: { canonical: '/countries/' + country.id } } : {};
}
export default async function CountryPage({ params }: Props) {
  const { slug } = await params;
  const country = countries.find(row => row.id === slug);
  if (!country) notFound();
  return <CountryDetail country={country} />;
}
