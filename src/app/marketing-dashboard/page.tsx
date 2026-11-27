import {headers} from 'next/headers';
import {medicalMarketingEnabled} from '@/lib/medical/marketing-preview';
import { notFound, redirect } from 'next/navigation';
import MarketingDashboard from '@/components/marketing-dashboard/MarketingDashboard';
import EnterpriseDisplay from '@/components/enterprise-ui/EnterpriseDisplay';
import { isMarketingSection } from '@/lib/marketing-dashboard/contract';
import { requireMarketingAccess, requireMarketingAuthority } from '@/lib/marketing-dashboard/server';
import { AccessError } from '@/lib/security/access';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Marketing Dashboard · Probash Link', robots: { index: false, follow: false } };

export default async function MarketingPage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = await searchParams;
  const { agency, section } = query;
  if (Object.keys(query).some(key => key !== 'agency' && key !== 'section')
      || (agency !== undefined && (typeof agency !== 'string' || !agency.trim() || agency.length > 128))
      || (section !== undefined && !isMarketingSection(section))) notFound();

  try {
    if (agency === undefined) await requireMarketingAccess();
    else await requireMarketingAuthority(agency);
  } catch (error) {
    if (!(error instanceof AccessError)) throw error;
    if (error.status === 401) redirect('/login');
    if (error.status === 403 || error.status === 409) notFound();
    if (error.status !== 503) throw error;
    return <main className="mx-auto max-w-xl p-8"><h1>Marketing Dashboard</h1>
      <p role="status">এখন মার্কেটিং অ্যাক্সেস যাচাই করা যাচ্ছে না।</p>
      <a href="/marketing-dashboard" className="underline">আবার চেষ্টা করুন</a></main>;
  }
  return <EnterpriseDisplay><MarketingDashboard selectedAgency={agency} initialSection={section} medicalPreview={medicalMarketingEnabled((await headers()).get('host')??'')} /></EnterpriseDisplay>;
}
