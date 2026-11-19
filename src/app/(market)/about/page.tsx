import type { Metadata } from 'next';
import SupportHub from '@/components/market/SupportHub';

export const metadata: Metadata = {
  title: { absolute: 'আমাদের পরিচিতি | PROBASH LINK' },
  alternates: { canonical: '/about' },
};

export default function Page() {
  return <SupportHub section="about"/>;
}
