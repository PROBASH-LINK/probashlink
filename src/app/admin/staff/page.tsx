import {isCompanyId} from '@/lib/companies/catalog';
import {redirect,notFound} from 'next/navigation';
import {AccessError} from '@/lib/security/access';
import {requireMasterOwner} from '@/lib/security/master-owner';
import MasterDashboard from '@/components/master-dashboard/MasterDashboard';
export const dynamic='force-dynamic';
export const metadata={title:{absolute:'Staff Management · Master Dashboard'},robots:{index:false,follow:false}};
export default async function Page({searchParams}:{searchParams:Promise<{company?:string}>}){
 try{await requireMasterOwner();}catch(e){if(e instanceof AccessError)redirect(e.status===401?'/login':'/management/dashboard');throw e;}
 const {company}=await searchParams;
 if(company&&!isCompanyId(company))notFound();
 return <MasterDashboard initialView="staff" initialCompany={isCompanyId(company)?company:'alislah'}/>;
}
