import DiscoveryJobs from '@/components/market/DiscoveryJobs';
import { loadMarketplaceDirectory } from '@/components/market/central-catalog.server';
import { jobArtwork } from '@/components/market/visual-assets';
export const metadata = { title: 'কাজ ও সেবার তথ্য', alternates: { canonical: '/jobs' } };
// Row thumbnails use the provenance-tracked work artwork; `loadMarketplaceDirectory` is cached per request.
export default async function JobsPage() {
  const { offerings } = await loadMarketplaceDirectory();
  return <DiscoveryJobs artwork={Object.fromEntries(offerings.map(o => [o.work, jobArtwork(o.work, o.image)]))} />;
}
