import {redirect} from 'next/navigation';
import {AccessError} from '@/lib/security/access';
import {requireMasterOwner} from '@/lib/security/master-owner';
import MasterDashboard from '@/components/master-dashboard/MasterDashboard';
import MetaTriage from '@/components/master-dashboard/MetaTriage';

export const dynamic='force-dynamic';
export const metadata={title:{absolute:'Meta triage · Master Dashboard'},robots:{index:false,follow:false}};

export default async function Page() {
 try {await requireMasterOwner();}
 catch(error){
  if(error instanceof AccessError&&error.status===401)redirect('/login');
  if(error instanceof AccessError&&error.status===403)redirect('/management/dashboard');
  throw error;
 }
 return <MasterDashboard initialView="inbox" embeddedPage={{bn:'Meta triage · অমীমাংসিত বার্তা',en:'Meta triage · unbound messages'}}>
  <MetaTriage/>
 </MasterDashboard>;
}
