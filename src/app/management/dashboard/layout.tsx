import { redirect } from "next/navigation";
import {headers} from 'next/headers';
import {AccessError} from "@/lib/security/access";
import {canOpenManagementPath,canUseSpecialistDesk,isManagementDashboardPath,managementPathHeader,specialistDeskFromPath,specialistDesks} from '@/lib/security/management-access';
import {requireManagementWorkspace} from '@/lib/security/management-workspace';
import LegacyWorkspace from "./LegacyWorkspace";
import { authConfiguration } from '@/lib/security/auth-config';
import PreviewDataStatus from '@/components/auth/PreviewDataStatus';
import AccessUnavailable from '@/components/auth/AccessUnavailable';
import WorkspaceAccessDenied from '@/components/auth/WorkspaceAccessDenied';
export const dynamic = "force-dynamic";
export default async function Layout({ children }: { children: React.ReactNode }) {
  let actor;
  try { actor=await requireManagementWorkspace(); } catch(error) {
    if(!(error instanceof AccessError)||error.status>=500)return <AccessUnavailable/>;
    redirect(error.code==='ACCOUNT_SETUP_REQUIRED'?'/reset-password':'/login');
  }
  const path=(await headers()).get(managementPathHeader);
  if(!path||!isManagementDashboardPath(path))return <AccessUnavailable/>;
  const desk=specialistDeskFromPath(path);
  if(desk&&!canUseSpecialistDesk(desk,actor.role,actor.membership.permissions)){
    return <WorkspaceAccessDenied home="/management/dashboard" workspace={specialistDesks[desk].en}/>;
  }
  if(!canOpenManagementPath(actor.role,path))redirect('/management/dashboard');
  const {preview}=await authConfiguration();
  return <LegacyWorkspace>{preview&&<PreviewDataStatus />}{children}</LegacyWorkspace>;
}
