import AssignedInboxLink from '@/components/live-chat/AssignedInboxLink';
import type {Viewport} from 'next';
import {canOpenCompanySection} from '@/lib/companies/module-access';
import {companyLabels} from '@/lib/companies/catalog';
import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import {requireThawabetAccess} from '@/lib/companies/access';
import {requireCompanyWorkspaces} from '@/lib/companies/server-config';
import {isCompanyModule} from '@/lib/companies/modules';
import {isCompanyInboxReadOnly,companyWhatsAppTextMode} from '@/lib/companies/inbox-readonly-mode';
import CompanyWorkspace from '@/components/companies/CompanyWorkspace';
import {AccessError,authenticationFailureStatus} from '@/lib/security/access';
import AccessUnavailable from '@/components/auth/AccessUnavailable';
export const viewport:Viewport={width:'device-width',initialScale:1,viewportFit:'cover',interactiveWidget:'resizes-content'};
export const dynamic='force-dynamic';
export const metadata={title:{absolute:`${companyLabels.thawabet} · Agency Workspace`},robots:{index:false,follow:false}};
export default async function Page({searchParams}:{searchParams:Promise<{module?:string}>}){
 const params=await searchParams;const initialSection=params.module==='account'?'account':params.module==='tools'?'tools':params.module==='fit-card'?'fit-card':params.module==='paid-services'?'paid-services':isCompanyModule(params.module)?params.module:params.module==='work-center'?'work-center':params.module==='office-categories'?'office-categories':params.module==='connections'?'connections':params.module==='reports'?'reports':'overview';
 try{requireCompanyWorkspaces();}catch{notFound();}
 let profile;let companyRole;
 try{const actor=await requireThawabetAccess();profile={...actor.profile,authUserId:actor.user.id};companyRole=actor.companyRole;const {data:{session},error}=await actor.supabase.auth.getSession();if(error){const status=authenticationFailureStatus(error);throw new AccessError(status,status===503?'AUTH_UNAVAILABLE':'SIGN_IN_REQUIRED');}if(!session||session.user.id!==actor.user.id)throw new AccessError(401,'SIGN_IN_REQUIRED');}catch(error){
  if(!(error instanceof AccessError)||error.status>=500)return <AccessUnavailable/>;
  redirect(error.code==='ACCOUNT_SETUP_REQUIRED'?'/reset-password':'/login');
 }
 let allowed=false;
 let accessCheckFailed=false;
 try{allowed=canOpenCompanySection('thawabet',companyRole,initialSection);}catch{accessCheckFailed=true;}
 if(accessCheckFailed)return <main className="p-10"><h1>Workspace unavailable</h1><p>We could not verify your Thawabet access. Please try again.</p><Link href="/management/companies/thawabet">Try again</Link> · <Link href="/management/dashboard">Return to AL ISLAH</Link></main>;
  if(!allowed)return <main className="p-10"><h1>Access unavailable</h1><Link href="/management/companies/thawabet">Return to your dashboard</Link></main>;
  const assignedInboxLink = initialSection==='leads' && ['staff','admin','owner'].includes(companyRole)
    ? <AssignedInboxLink supervisor={companyRole!=='staff'} company="thawabet"/> : null;
  return <CompanyWorkspace assignedInboxLink={assignedInboxLink} nativeWhatsAppMode={companyWhatsAppTextMode('thawabet')} inboxReadOnly={isCompanyInboxReadOnly('thawabet')} company="thawabet" key={initialSection} profile={profile!} initialSection={initialSection}/>;
}
