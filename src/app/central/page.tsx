import { notFound, redirect } from 'next/navigation';
import CentralDashboard from '@/components/central-dashboard/CentralDashboard';
import EnterpriseDisplay from '@/components/enterprise-ui/EnterpriseDisplay';
import { requireCentralContext } from '@/lib/central-dashboard/server';
import { AccessError } from '@/lib/security/access';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Central Admin · Probash Link', robots: { index: false, follow: false } };

export default async function CentralPage({ searchParams }: {
  searchParams: Promise<{ agency?: string | string[] }>
}) {
  const { agency } = await searchParams;
  let context;
  try {
    context = await requireCentralContext();
  } catch (error) {
    if (!(error instanceof AccessError)) throw error;
    if (error.status === 401) redirect('/login');
    if (error.status === 403 || error.status === 409) notFound();
    if (error.status !== 503) throw error;
    return <main className="mx-auto max-w-xl p-8"><h1>Central Admin</h1>
      <p role="status">এই মুহূর্তে অ্যাক্সেস যাচাই করা যায়নি।</p>
      <a href="/central" className="underline">আবার চেষ্টা করুন</a></main>;
  }
  if (agency !== undefined && (typeof agency !== 'string' || !context.assignments.some(row => row.agencyId === agency))) notFound();
  return <EnterpriseDisplay><CentralDashboard selectedAgency={agency} /></EnterpriseDisplay>;
}
