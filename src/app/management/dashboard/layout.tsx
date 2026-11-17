import { redirect } from "next/navigation";
import { requirePermission, AccessError } from "@/lib/security/access";
import LegacyWorkspace from "./LegacyWorkspace";
import { authConfiguration } from '@/lib/security/auth-config';
import PreviewDataStatus from '@/components/auth/PreviewDataStatus';
import AccessUnavailable from '@/components/auth/AccessUnavailable';
export const dynamic = "force-dynamic";
export default async function Layout({ children }: { children: React.ReactNode }) {
  try { await requirePermission("portal.management"); } catch(error) {
    if(!(error instanceof AccessError)||error.status>=500)return <AccessUnavailable/>;
    redirect(error.code==='ACCOUNT_SETUP_REQUIRED'?'/reset-password':'/login');
  }
  const {preview}=await authConfiguration();
  return <LegacyWorkspace>{preview&&<PreviewDataStatus />}{children}</LegacyWorkspace>;
}
