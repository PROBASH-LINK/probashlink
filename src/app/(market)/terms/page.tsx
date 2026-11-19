import type { Metadata } from 'next';
import SupportHub from '@/components/market/SupportHub';

export const metadata: Metadata = {
  title: { absolute: 'দায়িত্ব ও শর্ত | PROBASH LINK' },
  alternates: { canonical: '/terms' },
};

export default function Page() {
  return <SupportHub section="terms"/>;
}
