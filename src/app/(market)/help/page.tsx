import type { Metadata } from 'next';
import SupportHub from '@/components/market/SupportHub';

export const metadata: Metadata = {
  title: { absolute: 'সহায়তা | PROBASH LINK' },
  alternates: { canonical: '/help' },
};

export default function Page() {
  return <SupportHub section="help"/>;
}
