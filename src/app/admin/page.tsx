import { centralCommunicationEnabled, communicationWritesEnabled } from '@/lib/lead-routing/communication-mode';
import { agencyIntakeWritesEnabled, masterManagementReadOnly } from '@/lib/lead-routing/agency-intake-policy';
import {isCompanyId} from '@/lib/companies/catalog';
import {isControlView} from '@/lib/master-dashboard/control-center';
import CentralAgencyRegistry from './lead-routing/CentralAgencyRegistry';
import MasterRoutingRead from './lead-routing/MasterRoutingRead';
import {notFound,redirect} from 'next/navigation';
import {AccessError} from '@/lib/security/access';
import {requireMasterOwner} from '@/lib/security/master-owner';
import MasterDashboard from '@/components/master-dashboard/MasterDashboard';
export const dynamic='force-dynamic';
export const metadata={title:{absolute:'Master Dashboard · PROBASHLINK'},robots:{index:false,follow:false},alternates:{canonical:'https://probashlink.com/admin'}};
export default async function Page({searchParams}:{searchParams:Promise<{routing?:string;view?:string;company?:string;scope?:string;app?:string|string[]}>}){
  const query=await searchParams;
  // Fixture previews run in the credential-free loopback harness only.
  if (query.routing === 'fixtures') notFound();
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
  // Preserve only the fixed native navigation hint. It grants no access and
  // cannot carry a caller-selected destination or an unverified company.
  if(enterThroughLogin)redirect(query.app==='probashlink'?'/login?app=probashlink':'/login');
  const {view,company}=query;
  const initialView=isControlView(view)?view:'overview';
  const scope=query.scope==='all'?'all':isCompanyId(company)?company:'all';
  const central = centralCommunicationEnabled();
  const routingPanel = initialView==='companies' && process.env.PROBASHLINK_MASTER_ROUTING_READ==='enabled'
    ? <MasterRoutingRead key={scope} scope={scope} central={central} canEdit={communicationWritesEnabled()&&!masterManagementReadOnly()}/>
    : undefined;
  const showDirectory = initialView==='companies' && central;
  const agencyIntake = showDirectory ? (agencyIntakeWritesEnabled() ? 'write' : 'read') : undefined;
  const registry = showDirectory && process.env.PROBASHLINK_CENTRAL_WRITES_ENABLED==='true' && !masterManagementReadOnly()
    ? <CentralAgencyRegistry/>
    : undefined;
  return <MasterDashboard leadRouting={routingPanel} agencyRegistry={registry} agencyIntake={agencyIntake} hasCentralRouting={central&&Boolean(routingPanel)} initialView={initialView} initialCompany={isCompanyId(company)?company:'alislah'} initialScope={scope}/>;
}
