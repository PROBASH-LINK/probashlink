import type { Metadata } from 'next';
import SupportGuide from '@/components/market/SupportGuide';

export const metadata: Metadata = {
  title: { absolute: 'যেভাবে কাজ করে | PROBASH LINK' },
  alternates: { canonical: '/how-it-works' },
};

export default function Page() {
  return <SupportGuide/>;
}
