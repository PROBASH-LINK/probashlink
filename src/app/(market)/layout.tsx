import { connection } from 'next/server';
import PublicMarketLayout from '@/components/market/PublicMarketLayout';
export { marketMetadata as metadata } from '@/components/market/metadata';

export default async function MarketplaceLayout({ children }: { children: React.ReactNode }) {
  await connection();
  return <PublicMarketLayout>{children}</PublicMarketLayout>;
}
