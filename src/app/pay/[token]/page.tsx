import type {Metadata} from 'next';
import {notFound} from 'next/navigation';
import BkashPayPage from '@/components/bkash/BkashPayPage';
export const dynamic = 'force-dynamic';
export const metadata: Metadata = {title: {absolute: 'bKash Payment | PROBASH LINK'}, robots: {index: false, follow: false}, referrer: 'no-referrer'};
export default async function Page({params}: {params: Promise<{token: string}>}) {
  const {token} = await params;
  if (!/^[a-f0-9]{64}$/.test(token)) notFound();
  return <BkashPayPage token={token}/>;
}
