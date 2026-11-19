import type { Metadata } from 'next';
import SupportHub from '@/components/market/SupportHub';

export const metadata: Metadata = {
  title: { absolute: 'তথ্য ব্যবহার ও গোপনীয়তা | PROBASH LINK' },
  alternates: { canonical: '/privacy' },
};

export default function Page() {
  return <SupportHub section="privacy"/>;
}
