import {notFound,redirect} from 'next/navigation';
import {AccessError} from '@/lib/security/access';
import {requireGrandMasterOwner} from '@/lib/security/grand-master';
import MasterDashboard from '@/components/master-dashboard/MasterDashboard';
import EnterpriseDisplay from '@/components/enterprise-ui/EnterpriseDisplay';

export const dynamic='force-dynamic';
export const metadata={title:{absolute:'Grand Master · PROBASH LINK'},robots:{index:false,follow:false}};

/** Founder workspace reuses the protected Master data/operations rather than
 * introducing a second CRM, database connection, or permission model. */
export default async function GrandMasterPage(){
  try{await requireGrandMasterOwner();}
  catch(error){
    if(error instanceof AccessError&&error.status===401)redirect('/login');
    if(error instanceof AccessError&&error.status===403)notFound();
    throw error;
  }
  return <EnterpriseDisplay><MasterDashboard grandMaster grandMasterEligible initialView="overview" initialScope="all"/></EnterpriseDisplay>;
}
