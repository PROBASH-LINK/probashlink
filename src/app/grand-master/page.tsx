import {notFound,redirect} from 'next/navigation';
import {AccessError} from '@/lib/security/access';
import {requireGrandMasterOwner} from '@/lib/security/grand-master';
import {isCompanyScope,isFounderView} from '@/lib/master-dashboard/control-center';
import GrandMasterDashboard from '@/components/master-dashboard/GrandMasterDashboard';
import AccessUnavailable from '@/components/auth/AccessUnavailable';
import CentralAgencyRegistry from '../admin/lead-routing/CentralAgencyRegistry';
import MasterRoutingRead from '../admin/lead-routing/MasterRoutingRead';
import {centralCommunicationEnabled,centralRoutingReadEnabled} from '@/lib/lead-routing/communication-mode';
import {agencyRegistrationEnabled,centralRoutingDecisionsEnabled} from '@/lib/lead-routing/agency-intake-policy';
import EnterpriseDisplay from '@/components/enterprise-ui/EnterpriseDisplay';

export const dynamic='force-dynamic';
export const metadata={title:{absolute:'Grand Master · PROBASH LINK'},robots:{index:false,follow:false}};

export default async function GrandMasterPage({searchParams}:PageProps<'/grand-master'>){
  try{await requireGrandMasterOwner();}
  catch(error){
    if(error instanceof AccessError&&(error.status===401||error.code==='ORGANIZATION_REQUIRED'))redirect('/login?workspace=grand-master');
    if(error instanceof AccessError&&error.status===403)notFound();
    if(error instanceof AccessError&&error.status===503)return <AccessUnavailable/>;
    throw error;
  }
  const query=await searchParams;
  const view=isFounderView(query.view)?query.view:'overview';
  const scope=isCompanyScope(query.scope)?query.scope:'all';
  const hasCentralRouting=view==='inbox'&&centralRoutingReadEnabled();
  return <EnterpriseDisplay><GrandMasterDashboard view={view} scope={scope} centralRegistry={centralCommunicationEnabled()}
    hasCentralRouting={hasCentralRouting} leadRouting={hasCentralRouting?<MasterRoutingRead key={scope} scope={scope} central canEdit={centralRoutingDecisionsEnabled()}/>:undefined}
    agencyRegistry={agencyRegistrationEnabled()?<CentralAgencyRegistry/>:undefined}/></EnterpriseDisplay>;
}
