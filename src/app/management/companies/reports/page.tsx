import {notFound,redirect} from 'next/navigation';
import {requireCompanyWorkspaces} from '@/lib/companies/server-config';
import {requirePermission} from '@/lib/security/access';
import CombinedCompanyReport from '@/components/companies/CombinedCompanyReport';
export const dynamic='force-dynamic';
export const metadata={title:{absolute:'Combined report · Company Workspace'},robots:{index:false,follow:false}};
export default async function Page(){try{requireCompanyWorkspaces();}catch{notFound();}try{await requirePermission('portal.management');}catch{redirect('/login');}return <CombinedCompanyReport/>;}
