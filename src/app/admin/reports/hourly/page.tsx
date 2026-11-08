import {redirect} from 'next/navigation';
import {AccessError} from '@/lib/security/access';
import {requireMasterOwner} from '@/lib/security/master-owner';
import {isCompanyId} from '@/lib/companies/catalog';
import MasterDashboard from '@/components/master-dashboard/MasterDashboard';
import HourlyAssignmentReport from '@/components/reports/HourlyAssignmentReport';

export const dynamic='force-dynamic';
export const metadata={title:{absolute:'Hourly staff assignments · Master Dashboard'},robots:{index:false,follow:false}};

export default async function Page({searchParams}:{searchParams:Promise<{company?:string}>}) {
  try {await requireMasterOwner();}
  catch(error){
    if(error instanceof AccessError&&error.status===401)redirect('/login');
    if(error instanceof AccessError&&error.status===403)redirect('/management/dashboard');
    throw error;
  }
  const {company}=await searchParams;
  const scope=isCompanyId(company)?company:'all';
  return <MasterDashboard initialView="reports" initialScope={scope} hourlyReport>
    <HourlyAssignmentReport key={scope} initialCompany={scope}/>
  </MasterDashboard>;
}
