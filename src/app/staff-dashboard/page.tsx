import { notFound, redirect } from 'next/navigation';
import StaffDashboard from '@/components/staff-dashboard/UnifiedStaffDashboard';
import EnterpriseDisplay from '@/components/enterprise-ui/EnterpriseDisplay';
import { isStaffRole } from '@/lib/access-control/registry';
import { AccessError } from '@/lib/security/access';
import { isStaffSection } from '@/lib/staff-dashboard/contract';
import { requireStaffAccess, requireStaffAuthority } from '@/lib/staff-dashboard/server';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Staff Dashboard · Probash Link', robots: { index: false, follow: false } };

export default async function StaffPage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = await searchParams;
  const { role, agency, section } = query;
  if (Object.keys(query).some(key => !['role', 'agency', 'section'].includes(key)) ||
      (role === undefined) !== (agency === undefined) ||
      (role !== undefined && !isStaffRole(role)) ||
      (agency !== undefined && (typeof agency !== 'string' || !agency.trim() || agency.length > 128)) ||
      (section !== undefined && !isStaffSection(section))) notFound();
  try {
    if (role !== undefined && agency !== undefined) await requireStaffAuthority(role, agency);
    else await requireStaffAccess();
  } catch (error) {
    if (!(error instanceof AccessError)) throw error;
    if (error.status === 401) redirect('/login');
    if (error.status === 403 || error.status === 409) notFound();
    if (error.status !== 503) throw error;
    return <main className="mx-auto max-w-xl p-8"><h1>Staff Dashboard</h1>
      <p role="status">এখন স্টাফের অনুমতি যাচাই করা যাচ্ছে না।</p>
      <a href="/staff-dashboard" className="underline">আবার চেষ্টা করুন</a></main>;
  }
  return <EnterpriseDisplay><StaffDashboard selectedRole={role} selectedAgency={agency} initialSection={section} /></EnterpriseDisplay>;
}
