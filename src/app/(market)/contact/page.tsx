import type { Metadata } from 'next';
import SupportContact from '@/components/market/SupportContact';

export const metadata: Metadata = {
  title: { absolute: 'আলোচনা শুরু | PROBASH LINK' },
  alternates: { canonical: '/contact' },
};

export default function Page() {
  return <SupportContact/>;
}
