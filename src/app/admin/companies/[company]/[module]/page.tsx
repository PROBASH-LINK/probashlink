import {isConfiguredGrandMaster} from '@/lib/security/grand-master';
import {requireManagementWorkspace} from '@/lib/security/management-workspace';
import {canOpenManagementPath} from '@/lib/security/management-access';
import {canOpenCompanySection} from '@/lib/companies/module-access';
import {centralCommunicationEnabled} from '@/lib/lead-routing/communication-mode';
import AssignedInboxLink from '@/components/live-chat/AssignedInboxLink';
import WhatsAppInbox from '@/app/management/dashboard/whatsapp-chat/page';
import {isCompanyId} from '@/lib/companies/catalog';
import type {Metadata} from 'next';
import {mahmudaMetadata} from '@/lib/companies/mahmuda-branding';
import {aymanMetadata} from '@/lib/companies/ayman-branding';
import {notFound,redirect} from 'next/navigation';
import {AccessError} from '@/lib/security/access';
import {requireMasterOwner} from '@/lib/security/master-owner';
import {requireCompanyAccess} from '@/lib/companies/access';
import {requireCompanyWorkspaces} from '@/lib/companies/server-config';
import {masterModules} from '@/lib/master-dashboard/menu-routes';
import MasterDashboard from '@/components/master-dashboard/MasterDashboard';
import CompanyFinanceCenter from '@/components/company-finance/CompanyFinanceCenter';
import FinanceQueryProvider from '@/components/company-finance/FinanceQueryProvider';
import CompanySavingsWorkspace from '@/components/company-finance/CompanySavingsWorkspace';
import CompanyKsaWorkspace from '@/components/company-finance/CompanyKsaWorkspace';
import CompanyPaidServices from '@/components/company-finance/CompanyPaidServices';
import {isCompanyInboxReadOnly,companyWhatsAppTextMode} from '@/lib/companies/inbox-readonly-mode';
import CompanyWorkspace from '@/components/companies/CompanyWorkspace';
import LegacyWorkspace from '@/app/management/dashboard/LegacyWorkspace';
import Finance from '@/app/management/dashboard/finance-center/page';
import Visa from '@/app/management/dashboard/visa-apply/page';
import KsaExpenses from '@/components/ksa-expenses/KsaExpenses';
import Rider from '@/app/management/dashboard/rider-tasks/page';
import Work from '@/app/management/dashboard/work-center/page';
import Offices from '@/app/management/dashboard/office-categories/page';
import Tools from '@/app/management/dashboard/tools/page';
import FitCard from '@/app/management/dashboard/tools/fit-card/page';
import Reports from '@/components/reports/MasterDailyReports';
import Profile from '@/app/management/dashboard/profile/page';
import MasterWorkflowWorkspace from '@/components/master-dashboard/MasterWorkflowWorkspace';

export const dynamic='force-dynamic';
export async function generateMetadata({params}:{params:Promise<{company:string}>}):Promise<Metadata>{
 const {company}=await params;
 return {...(company==='mahmuda'?mahmudaMetadata('Mahmuda Global · Master Dashboard'):company==='ayman'?aymanMetadata('AYMAN TOURS & TRAVELS · Master Dashboard'):{title:{absolute:'Agency management · Master Dashboard'}}),robots:{index:false,follow:false}};
}
export default async function Page({params,searchParams}:{params:Promise<{company:string;module:string}>;searchParams:Promise<{tab?:string|string[];legacy?:string}>}){
 let master;
 try{master=await requireMasterOwner();}catch(error){
  if(error instanceof AccessError&&error.status===401)redirect('/login');
  if(error instanceof AccessError&&error.status===403)redirect('/management/dashboard');
  throw error;
 }
 const {company,module:requestedModule}=await params;
 if(!isCompanyId(company))notFound();
 // Existing company Visa bookmarks open the same authorized processing screen.
 const moduleId=company!=='alislah'&&requestedModule==='visa'?'workflow':requestedModule;
 const spec=masterModules.find(item=>item.id===moduleId);
 if(!spec||spec[company]==null)notFound();
 const actor=company==='alislah'?null:await (async()=>{
  requireCompanyWorkspaces();
  const member=await requireCompanyAccess(company);
  if(member.company!==company||member.user.id!==master.user.id||
     (member.profile.identityScope==='management'&&member.profile.organizationId!==master.organizationId)){
   throw new AccessError(403,'COMPANY_ACCESS_DENIED');
  }
  return member;
 })();
 const query=await searchParams;
 let content;
 if(moduleId==='paid-services')content=<CompanyPaidServices company={company}/>;
 else if(moduleId==='finance'&&query.tab==='savings'&&company!=='alislah')content=<CompanySavingsWorkspace company={company}/>;
 else if(moduleId==='finance'&&query.tab!=='savings'&&query.legacy!=='1')content=<CompanyFinanceCenter company={company}/>;
 else if(moduleId==='ksa'&&company!=='alislah')content=<CompanyKsaWorkspace company={company} tab={query.tab==='work'?'work':'visa'}/>;
 else if(company!=='alislah'&&actor){
  const inbox=moduleId==='crm';
  if(inbox||moduleId==='followups'){
   const {data:{session},error}=await actor.supabase.auth.getSession();
   if(error||!session||session.user.id!==master.user.id||!canOpenCompanySection(company,actor.companyRole,inbox?'leads':'followups'))notFound();
  }
  const assignedInboxLink=inbox&&['staff','admin','owner'].includes(actor.companyRole)
   ? <AssignedInboxLink supervisor={actor.companyRole!=='staff'} company={company}/> : null;
  const centralInquiryEnabled=company==='mahmuda'&&Boolean(assignedInboxLink)&&centralCommunicationEnabled()&&process.env.LEAD_ROUTING_STAFF_INBOX_ENABLED==='true';
  content=<CompanyWorkspace assignedInboxLink={assignedInboxLink} centralInquiryEnabled={centralInquiryEnabled} nativeWhatsAppMode={companyWhatsAppTextMode(company)} inboxReadOnly={isCompanyInboxReadOnly(company)} company={company} key={`${actor.user.id}:${company}:${moduleId}`} profile={{...actor.profile,authUserId:actor.user.id}} initialSection={spec[company]!} embedded/>;
  if(moduleId==='workflow')content=<MasterWorkflowWorkspace company={company}>{content}</MasterWorkflowWorkspace>;
 }else{
  switch(moduleId){
   case 'crm':{
    const member=await requireManagementWorkspace();
    if(member.organizationId!==master.organizationId||member.user.id!==master.user.id||!canOpenManagementPath(member.role,'/management/dashboard/whatsapp-chat'))notFound();
    content=<WhatsAppInbox/>;break;
   }
   case 'workflow':content=<MasterWorkflowWorkspace/>;break;
   case 'finance':content=<Finance searchParams={searchParams}/>;break;
   case 'visa':content=<Visa/>;break;
   case 'ksa':content=<KsaExpenses masterAlIslah activeTab={query.tab==='work'?'work':'visa'}/>;break;
   case 'rider':content=<Rider/>;break;
   case 'work':content=<Work searchParams={searchParams}/>;break;
   case 'offices':content=<Offices searchParams={searchParams}/>;break;
   case 'tools':content=<Tools/>;break;
   case 'fit-card':content=<FitCard/>;break;
   case 'reports':content=<Reports/>;break;
   case 'profile':content=<Profile/>;break;
   default:notFound();
  }
 }
 if(moduleId==='finance'||moduleId==='ksa'||(company!=='alislah'&&moduleId==='workflow')){
  const scope=[master.user.id,master.organizationId,company,moduleId].join(':');
  content=<FinanceQueryProvider key={scope}>{content}</FinanceQueryProvider>;
 }
 return <MasterDashboard verifiedAccount={master.user.email} grandMasterEligible={isConfiguredGrandMaster(master.user.id)} initialView={moduleId==='crm'||moduleId==='followups'?'inbox':company==='alislah'&&moduleId==='reports'?'reports':'overview'} moduleCompany={company} moduleId={moduleId}>{company==='alislah'?<LegacyWorkspace embedded>{content}</LegacyWorkspace>:content}</MasterDashboard>;
}
