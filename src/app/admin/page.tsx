import {isCompanyId} from '@/lib/companies/catalog';
import {isControlView} from '@/lib/master-dashboard/control-center';
import Link from 'next/link';
import {headers} from 'next/headers';
import {medicalPreviewEnabled} from '@/lib/medical/foundation';
import {notFound,redirect} from 'next/navigation';
import {AccessError} from '@/lib/security/access';
import {requireDashboardMaster} from '@/lib/access-control/master-dashboard';
import {isPlatformSection,platformSections} from '@/lib/master-dashboard/platform-sections';
import MasterPlatformWorkspace from '@/components/master-dashboard/MasterPlatformWorkspace';
import {requireMasterOwner} from '@/lib/security/master-owner';
import {isConfiguredGrandMaster} from '@/lib/security/grand-master';
import {canReviewLocalApplications} from '@/lib/marketplace/agency-application-reviewer';
import {isLocalIntakeEnvironment} from '@/lib/marketplace/local-partner-intake.mjs';
import MasterDashboard from '@/components/master-dashboard/MasterDashboard';
import CentralAgencyRegistry from './lead-routing/CentralAgencyRegistry';
import ProvisionAgencyForm from '@/components/workflow-engine/ProvisionAgencyForm';
import MasterRoutingRead from './lead-routing/MasterRoutingRead';
import {centralCommunicationEnabled,centralRoutingReadEnabled} from '@/lib/lead-routing/communication-mode';
import {agencyRegistrationEnabled,centralRoutingDecisionsEnabled} from '@/lib/lead-routing/agency-intake-policy';
export const dynamic='force-dynamic';
export const metadata={title:{absolute:'Master Dashboard · PROBASHLINK'},robots:{index:false,follow:false},alternates:{canonical:'https://probashlink.com/admin'}};
export default async function Page({searchParams}:{searchParams:Promise<{routing?:string;section?:string|string[];view?:string;company?:string;scope?:string;app?:string|string[]}>}){
  const query=await searchParams;
  // Fixture previews run in the credential-free loopback harness only.
  if (query.routing === 'fixtures') notFound();
  let enterThroughLogin=false;
  let foundationPending=false;
  try {await requireDashboardMaster();}
  catch(error){
    if(error instanceof AccessError && (error.status===401 || error.status===403))enterThroughLogin=true;
    else if(error instanceof AccessError && error.code==='ACCESS_FOUNDATION_NOT_INSTALLED')foundationPending=true;
    else throw error;
  }
  // /admin is the shared entry point, not a grant of Master access. The login
  // dispatcher checks the current session and profile before choosing that
  // account's company (including isolated-company and unfinished setup paths).
  // Never guess a legacy company from a denied Master guard.
  // Preserve only the fixed native navigation hint. It grants no access and
  // cannot carry a caller-selected destination or an unverified company.
  if(enterThroughLogin)redirect(query.app==='probashlink'?'/login?app=probashlink':'/login');
  if(foundationPending)return <main className="mx-auto max-w-xl p-8" role="status">
    <h1 className="text-xl font-semibold">Master Dashboard</h1>
    <p>এই পরিবেশে Master অ্যাক্সেস যাচাইয়ের ডেটাবেস মাইগ্রেশন এখনও প্রস্তুত নেই।</p>
  </main>;
  if(query.section!==undefined&&!isPlatformSection(query.section))notFound();
  let verifiedAccount: string | undefined;
  let reviewLink = false;
  let grandMasterEligible = false;
  const localIntake = isLocalIntakeEnvironment(process.env);
  const defaultLanding=!query.section&&!query.view&&!query.company&&!query.scope;
  let operationalMaster=false;
  if (defaultLanding || localIntake || process.env.PROBASHLINK_GRAND_MASTER_USER_ID) {
    try {
      const actor = await requireMasterOwner();
      operationalMaster = true;
      verifiedAccount = actor.user.email;
      grandMasterEligible = isConfiguredGrandMaster(actor.user.id);
      reviewLink = localIntake && canReviewLocalApplications(actor);
    } catch (error) {
      // The legacy reviewer is an independent grant. Its absence does not block platform access.
      if (!(error instanceof AccessError)) throw error;
    }
  }
  const reviewNavigation = reviewLink
    ? <Link href="/admin/agency-applications" className="underline">স্থানীয় এজেন্সির আবেদন</Link>
    : undefined;
  const showMedical = process.env.PL_MEDICAL_LOCAL_PREVIEW === '1' &&
    medicalPreviewEnabled((await headers()).get('host') ?? '');
  const agencyRegistry = showMedical
    ? <div className="grid gap-2">{reviewNavigation}<Link href="/medical" className="underline">Medical sector · স্থানীয় প্রিভিউ</Link><Link href="/admin/medical" className="underline">মেডিকেল নির্বাহী সারসংক্ষেপ</Link></div>
    : reviewNavigation;
  const section=query.section??(defaultLanding&&!operationalMaster?'overview':null);
  if(section) return <MasterDashboard grandMasterEligible={grandMasterEligible} verifiedAccount={verifiedAccount} initialScope="all" embeddedPage={platformSections[section]} platformWorkspace agencyRegistry={agencyRegistry}>
    <MasterPlatformWorkspace section={section}/>
  </MasterDashboard>;
  const {view,company}=query;
  const initialView=isControlView(view)?view:'overview';
  const scope=query.scope==='all'?'all':isCompanyId(query.scope)?query.scope:isCompanyId(company)?company:'all';
  const hasCentralRouting=initialView==='inbox'&&centralRoutingReadEnabled();
  return <MasterDashboard grandMasterEligible={grandMasterEligible} verifiedAccount={verifiedAccount} initialView={initialView} initialCompany={scope==='all'?undefined:scope} initialScope={scope}
    hasCentralRouting={hasCentralRouting} leadRouting={hasCentralRouting?<MasterRoutingRead key={scope} scope={scope} central canEdit={centralRoutingDecisionsEnabled()}/>:undefined}
    agencyIntake={centralCommunicationEnabled()?'read':undefined}
    agencyRegistry={<>{agencyRegistry}{agencyRegistrationEnabled()&&<CentralAgencyRegistry/>}{initialView==='companies'&&scope==='all'&&<ProvisionAgencyForm/>}</>}/>;
}
