import {redirect} from 'next/navigation';
import {contractFinanceInitialTab} from '@/lib/company-finance/contract-enrollment';
import {AccessError} from '@/lib/security/access';
import {requireMasterOwner} from '@/lib/security/master-owner';
import MasterDashboard from '@/components/master-dashboard/MasterDashboard';
import AymanFinanceWorkspace from '@/components/ayman-finance/AymanFinanceWorkspace';
import {aymanMetadata} from '@/lib/companies/ayman-branding';
export const dynamic='force-dynamic';
export const metadata={...aymanMetadata('Ayman · সেবা ও আমার হিসাব'),robots:{index:false,follow:false}};
export default async function Page({searchParams}:{searchParams:Promise<{tab?:string|string[]}>}){
 try{await requireMasterOwner();}catch(error){
  if(error instanceof AccessError&&error.status===401)redirect('/login');
  if(error instanceof AccessError&&error.status===403)redirect('/management/dashboard');
  throw error;
 }
 const initialTab=contractFinanceInitialTab((await searchParams).tab);
 return <MasterDashboard moduleCompany="ayman" moduleId="finance"><AymanFinanceWorkspace masterView initialTab={initialTab}/></MasterDashboard>;
}
