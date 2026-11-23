import {masterManagementReadOnly} from '@/lib/lead-routing/agency-intake-policy';
import {redirect} from 'next/navigation';
import {requireMasterOwner} from '@/lib/security/master-owner';
import {AccessError} from '@/lib/security/access';
import OrganizationFactory from '@/components/organization-factory/OrganizationFactory';

export const dynamic='force-dynamic';
export const metadata={title:{absolute:'Organization review · Master Dashboard'},robots:{index:false,follow:false}};
export default async function Page(){
  try{await requireMasterOwner();}
  catch(error){if(error instanceof AccessError&&(error.status===401||error.status===403))redirect(error.status===401?'/login':'/management/dashboard');throw error;}
  return <OrganizationFactory registrationReadOnly={masterManagementReadOnly()||process.env.PROBASHLINK_CENTRAL_WRITES_ENABLED!=='true'}/>;
}
