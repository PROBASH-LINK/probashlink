import {notFound, redirect} from 'next/navigation';
import {AccessError, requirePermission} from '@/lib/security/access';
import {requireCompanyAccess} from '@/lib/companies/access';
import {isCompanyId} from '@/lib/companies/catalog';
import {canOpenCompanySection} from '@/lib/companies/module-access';
import InternalStaffGroup from '@/components/live-chat/InternalStaffGroup';

export const dynamic = 'force-dynamic';

export default async function Page({params}: {params: Promise<{company: string}>}) {
  const {company} = await params;
  if (!isCompanyId(company)) notFound();
  try {
    if (company === 'alislah') {
      await requirePermission('portal.management');
    } else {
      const {companyRole} = await requireCompanyAccess(company);
      if (!canOpenCompanySection(company, companyRole, 'leads')) notFound();
    }
  } catch (error) {
    if (error instanceof AccessError && error.status === 401) redirect('/login');
    throw error;
  }
  return <InternalStaffGroup company={company} />;
}
