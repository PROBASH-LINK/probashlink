import {isCompanyInboxReadOnly,companyWhatsAppTextMode} from '@/lib/companies/inbox-readonly-mode';
import {centralCommunicationEnabled} from '@/lib/lead-routing/communication-mode';
import AssignedInboxLink from '@/components/live-chat/AssignedInboxLink';
import {canOpenCompanySection} from '@/lib/companies/module-access';
import {companyLabels,isIsolatedCompanyId} from '@/lib/companies/catalog';
import type {Metadata,Viewport} from 'next';
import {mahmudaMetadata} from '@/lib/companies/mahmuda-branding';
import {aymanMetadata} from '@/lib/companies/ayman-branding';
import {notFound,redirect} from 'next/navigation';
import {requireCompanyAccess} from '@/lib/companies/access';
import {requireCompanyWorkspaces} from '@/lib/companies/server-config';
import {isCompanyModule} from '@/lib/companies/modules';
import CompanyWorkspace from '@/components/companies/CompanyWorkspace';
import {AccessError,authenticationFailureStatus} from '@/lib/security/access';
import AccessUnavailable from '@/components/auth/AccessUnavailable';
export const viewport:Viewport={width:'device-width',initialScale:1,viewportFit:'cover',interactiveWidget:'resizes-content'};
export const dynamic='force-dynamic';
export async function generateMetadata({params}:{params:Promise<{company:string}>}):Promise<Metadata>{
 const {company}=await params;
 const title=isIsolatedCompanyId(company)?`${companyLabels[company]} · Agency Workspace`:'Agency Workspace';
 return {...(company==='mahmuda'?mahmudaMetadata(title):company==='ayman'?aymanMetadata(title):{title:{absolute:title}}),robots:{index:false,follow:false}};
}
export default async function Page({params:routeParams,searchParams}:{params:Promise<{company:string}>;searchParams:Promise<{module?:string}>}){
 const {company}=await routeParams;if(!isIsolatedCompanyId(company))notFound();const params=await searchParams;const initialSection=params.module==='account'?'account':params.module==='tools'?'tools':params.module==='fit-card'?'fit-card':params.module==='paid-services'?'paid-services':isCompanyModule(params.module)?params.module:params.module==='work-center'?'work-center':params.module==='office-categories'?'office-categories':params.module==='connections'?'connections':params.module==='reports'?'reports':'overview';
 try{requireCompanyWorkspaces();}catch{notFound();}
 let profile;let companyRole;
 try{const actor=await requireCompanyAccess(company);profile={...actor.profile,authUserId:actor.user.id};companyRole=actor.companyRole;const {data:{session},error}=await actor.supabase.auth.getSession();if(error){const status=authenticationFailureStatus(error);throw new AccessError(status,status===503?'AUTH_UNAVAILABLE':'SIGN_IN_REQUIRED');}if(!session||session.user.id!==actor.user.id)throw new AccessError(401,'SIGN_IN_REQUIRED');}catch(error){
  if(!(error instanceof AccessError)||error.status>=500)return <AccessUnavailable/>;
  redirect(error.code==='ACCOUNT_SETUP_REQUIRED'?'/reset-password':'/login');
 }
 let allowed=false;
 let accessCheckFailed=false;
 try{allowed=canOpenCompanySection(company,companyRole,initialSection);}catch{accessCheckFailed=true;}
 if(accessCheckFailed)return <main className="p-10"><h1>Workspace unavailable</h1><p>We could not verify your agency access. Please try again.</p><a href={`/management/companies/${company}`}>Try again</a></main>;
  if(!allowed)return <main className="p-10"><h1>Access unavailable</h1><a href={`/management/companies/${company}`}>Return to your dashboard</a></main>;
  const assignedInboxLink = initialSection==='leads' && ['staff','admin','owner'].includes(companyRole)
    ? <AssignedInboxLink supervisor={companyRole!=='staff'} company={company}/> : null;
  const centralInquiryEnabled=company==='mahmuda'&&Boolean(assignedInboxLink)&&centralCommunicationEnabled()&&process.env.LEAD_ROUTING_STAFF_INBOX_ENABLED==='true';
  return <CompanyWorkspace centralInquiryEnabled={centralInquiryEnabled} assignedInboxLink={assignedInboxLink} nativeWhatsAppMode={companyWhatsAppTextMode(company)} inboxReadOnly={isCompanyInboxReadOnly(company)} key={initialSection} profile={profile!} initialSection={initialSection} company={company}/>;
}
