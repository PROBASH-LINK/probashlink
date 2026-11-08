'use client';
import type {ReactNode} from 'react';
import type {ManagementProfile} from './ManagementNavigation';
import {useNavigationCounts} from './useNavigationCounts';
import {useBusinessNavigationCounts} from './useBusinessNavigationCounts';
import WorkspaceShell from './WorkspaceShell';
import CompanyAdminShell from '@/components/company-admin/CompanyAdminShell';
import AccountsShell from '@/components/accounts/AccountsShell';
import OperationsShell from '@/components/it-operations/OperationsShell';
import StaffShell from '@/components/staff-dashboard/StaffShell';
import {operationsWorkspaceSelected} from '@/components/it-operations/navigation';
import {usePathname,useSearchParams} from 'next/navigation';
export default function CommandShell(props:{profile:ManagementProfile;onSignOut:()=>void;children:ReactNode}) {
  const pathname=usePathname(),params=useSearchParams();
  const operationsView=props.profile.role==='Operations'||operationsWorkspaceSelected('alislah',props.profile.role,pathname,params);
  const visibleBusinessCounts=!operationsView&&props.profile.role!=='HR'&&props.profile.role!=='Staff';
  // Keep the lead-count subscription: its chat sound is used even without badges.
  const counts=useNavigationCounts(props.profile.role==='Operations'?null:props.profile);
  const business=useBusinessNavigationCounts('alislah',props.profile,visibleBusinessCounts);
  if(operationsView)return <OperationsShell {...props} company="alislah"/>;
  if(props.profile.role==='Admin')return <CompanyAdminShell {...props} company="alislah" counts={{...counts,...business}}/>;
  if(props.profile.role==='HR')return <AccountsShell {...props} company="alislah"/>;
  if(props.profile.role==='Staff')return <StaffShell {...props} company="alislah" counts={{unread:counts.unread??undefined,groupUnread:counts.groupUnread??undefined}}/>;
  return <WorkspaceShell {...props} counts={{...counts,...business}}/>;
}
