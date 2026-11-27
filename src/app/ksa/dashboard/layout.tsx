import { redirect } from "next/navigation";
import AccessUnavailable from '@/components/auth/AccessUnavailable';
import WorkspaceAccessDenied from '@/components/auth/WorkspaceAccessDenied';
import WorkspaceSessionBoundary from '@/components/auth/WorkspaceSessionBoundary';
import { AccessError } from "@/lib/security/access";
import { requireKsaWorkspace } from '@/lib/security/ksa-workspace';
import LegacyWorkspace from "./LegacyWorkspace";
export const dynamic = "force-dynamic";
export default async function Layout({ children }: { children: React.ReactNode }) {
  let actor;
  try {actor=await requireKsaWorkspace();} catch(error) {
    if(error instanceof AccessError){
      if(error.status===401)redirect('/login');
      if(error.code==='ACCOUNT_SETUP_REQUIRED')redirect('/reset-password');
      if(error.status===403)return <WorkspaceAccessDenied home="/" workspace="International Representative"/>;
    }
    return <AccessUnavailable/>;
  }
  return <WorkspaceSessionBoundary scope="ksa"><LegacyWorkspace profile={actor.profile}>{children}</LegacyWorkspace></WorkspaceSessionBoundary>;
}
