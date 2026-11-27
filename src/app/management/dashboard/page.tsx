import type { Metadata } from 'next';
import CompanyAdminHome from '@/components/company-admin/CompanyAdminHome';
import Link from 'next/link';
import {requireManagementWorkspace} from '@/lib/security/management-workspace';
import {availableSpecialistDesks,specialistDesks} from '@/lib/security/management-access';
export const metadata: Metadata = { title: 'Business Command Center | AL ISLAH', robots: { index: false, follow: false } };
export default async function ManagementDashboard() {
 const actor=await requireManagementWorkspace().catch(()=>null);
 const desks=actor?availableSpecialistDesks(actor.role,actor.membership.permissions):[];
 return <>{desks.length>0&&<nav aria-label="Delegated workspaces" className="flex flex-wrap gap-3 px-4 py-3">{desks.map(desk=><Link key={desk} href={`/management/dashboard/specialists/${desk}`} prefetch={false} className="inline-flex min-h-11 items-center rounded-md border px-4">{specialistDesks[desk].bn}</Link>)}</nav>}<CompanyAdminHome/></>;
}
