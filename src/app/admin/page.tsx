import {isCompanyId} from '@/lib/companies/catalog';
import {isControlView} from '@/lib/master-dashboard/control-center';
import {redirect} from 'next/navigation';
import {AccessError} from '@/lib/security/access';
import {requireMasterOwner} from '@/lib/security/master-owner';
import MasterDashboard from '@/components/master-dashboard/MasterDashboard';
export const dynamic='force-dynamic';
export const metadata={title:{absolute:'Master Dashboard · PROBASHLINK'},robots:{index:false,follow:false},alternates:{canonical:'https://probashlink.com/admin'}};
export default async function Page({searchParams}:{searchParams:Promise<{view?:string;company?:string;scope?:string;app?:string|string[]}>}){
  let enterThroughLogin=false;
  try {await requireMasterOwner();}
  catch(error){
    if(error instanceof AccessError && (error.status===401 || error.status===403))enterThroughLogin=true;
    else throw error;
  }
  // /admin is the shared entry point, not a grant of Master access. The login
  // dispatcher checks the current session and profile before choosing that
  // account's company (including isolated-company and unfinished setup paths).
  // Never guess a legacy company from a denied Master guard.
  const query=await searchParams;
  // Preserve only the fixed native navigation hint. It grants no access and
  // cannot carry a caller-selected destination or an unverified company.
  if(enterThroughLogin)redirect(query.app==='probashlink'?'/login?app=probashlink':'/login');
  const {view,company}=query;
  const initialView=isControlView(view)?view:'overview';
  return <MasterDashboard initialView={initialView} initialCompany={isCompanyId(company)?company:'alislah'} initialScope={query.scope==='all'?'all':isCompanyId(company)?company:'all'}/>;
}
