import { notFound, redirect } from 'next/navigation';
import AgencyDashboard from '@/components/agency-dashboard/AgencyDashboard';
import EnterpriseDisplay from '@/components/enterprise-ui/EnterpriseDisplay';
import { requireAgencyAdminPage } from '@/lib/agency-dashboard/server';
import { AccessError } from '@/lib/security/access';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Agency Admin · Probash Link', robots: { index: false, follow: false } };

const sections = ['overview', 'staff', 'recruitment', 'finance', 'tasks', 'communications', 'reports', 'settings'];

export default async function AgencyPage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = await searchParams;
  const { agency, section } = query;
  if (Object.keys(query).some(key => key !== 'agency' && key !== 'section') ||
      (agency !== undefined && typeof agency !== 'string') ||
      (section !== undefined && (typeof section !== 'string' || !sections.includes(section)))) notFound();
  try {
    await requireAgencyAdminPage(agency);
  } catch (error) {
    if (!(error instanceof AccessError)) throw error;
    if (error.status === 401) redirect('/login');
    if (error.status === 403 || error.status === 409) notFound();
    if (error.status !== 503) throw error;
    return <main className="mx-auto max-w-xl p-8"><h1>Agency Admin</h1>
      <p role="status">এই মুহূর্তে এজেন্সির অনুমতি যাচাই করা যায়নি।</p>
      <a href="/agency-admin" className="underline">আবার চেষ্টা করুন</a></main>;
  }
  return <EnterpriseDisplay><AgencyDashboard selectedAgency={agency} initialSection={section} /></EnterpriseDisplay>;
}
