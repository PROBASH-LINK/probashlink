'use client';
import {useWorkspaceCompany} from './CompanyRuntime';
import {companies,companyLabels,companyDetails} from '@/lib/companies/catalog';
import type {ReactNode} from 'react';
import {usePathname,useSearchParams} from 'next/navigation';
import {useBusinessNavigationCounts} from '@/components/command-center/useBusinessNavigationCounts';
import {useThawabetLeadCenterCount} from './useThawabetLeadCenterCount';
import WorkspaceShell from '@/components/command-center/WorkspaceShell';
import CompanyAdminShell from '@/components/company-admin/CompanyAdminShell';
import AccountsShell from '@/components/accounts/AccountsShell';
import OperationsShell from '@/components/it-operations/OperationsShell';
import StaffShell from '@/components/staff-dashboard/StaffShell';
import {operationsWorkspaceSelected} from '@/components/it-operations/navigation';
import Navigation,{type ManagementProfile,type NavigationCounts} from './ThawabetNavigation';
import {moduleHref,visibleModules,activeModule,navigationGroups} from './thawabet-navigation';
import {mahmudaDashboardFontClass} from './mahmuda-dashboard-fonts';
const counts:NavigationCounts={unread:null,overdue:null,newLeads:null,groupUnread:null,total:null};
export default function ThawabetShell(props:{profile:ManagementProfile;onSignOut:()=>void;children:ReactNode}) {
 const company=useWorkspaceCompany();const companyHref=(suffix:string)=>moduleHref(suffix,company);
 const pathname=usePathname(),params=useSearchParams();
 const operationsView=props.profile.role==='Operations'||operationsWorkspaceSelected(company,props.profile.role,pathname,params);
 const visibleCounts=!operationsView&&props.profile.role!=='HR'&&props.profile.role!=='Staff';
 const business=useBusinessNavigationCounts(company,props.profile,visibleCounts);
 const leadCenterTotal=useThawabetLeadCenterCount(company,props.profile,visibleCounts);
 if(operationsView)return <OperationsShell {...props} company={company}/>;
 if(props.profile.role==='Admin')return <CompanyAdminShell {...props} company={company} counts={{...counts,...business,total:leadCenterTotal}}/>;
 if(props.profile.role==='HR')return <AccountsShell {...props} company={company}/>;
 if(props.profile.role==='Staff')return <StaffShell {...props} company={company}/>;
 return <WorkspaceShell {...props} counts={{...counts,...business,total:leadCenterTotal}} workspace={{
  key:company,brand:companyLabels[company],logo:companyDetails[company].logo,homeHref:companyHref(''),themeClassName:company==='mahmuda'||company==='ayman'?mahmudaDashboardFontClass:undefined,
  publicSiteHref:company==='mahmuda'?'/mahmuda':company==='ayman'?'https://flyayman.com':undefined,
  profileHref:companyHref('/profile'),alertsHref:companyHref('/follow-ups'),
  footer:<>{companyLabels[company]}{company==='mahmuda'||company==='ayman'?<> <i>·</i> {companyDetails[company].affiliation}</>:companies[company].license&&<> <i>·</i> {companies[company].license}</>}</>,organizationCrumb:<span>{companyLabels[company]}</span>,
  verificationLabel:'Verified company access',connectionEvent:`${company}-data-state`,initialConnection:'connected',
  currentModule:activeModule(pathname,params.get('module')),available:visibleModules(props.profile,company),
  groups:navigationGroups,href:companyHref,overview:!params.get('module'),Navigation,
 }}/>;
}
