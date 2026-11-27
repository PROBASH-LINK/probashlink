import {isCompanyId} from '@/lib/companies/catalog';
import {redirect,notFound} from 'next/navigation';
import {AccessError} from '@/lib/security/access';
import {requireMasterOwner} from '@/lib/security/master-owner';
import MasterDashboard from '@/components/master-dashboard/MasterDashboard';
export const dynamic='force-dynamic';
export const metadata={title:{absolute:'Staff Management · Master Dashboard'},robots:{index:false,follow:false}};
export default async function Page({searchParams}:{searchParams:Promise<{company?:string}>}){
 const actor=await requireMasterOwner().catch(error=>{if(error instanceof AccessError)redirect(error.status===401?'/login':'/management/dashboard');throw error;});
 const {company}=await searchParams;
 if(company&&!isCompanyId(company))notFound();
 return <MasterDashboard initialView="staff" initialScope={isCompanyId(company)?company:'all'} verifiedAccount={actor.user.email}/>;
}
