"use client";
import { useEffect, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { loadVerifiedProfile, signOut } from "@/lib/security/browser-session";
import {ReadFailure} from '@/lib/dashboard/read-json';
import CommandShell from "@/components/command-center/CommandShell";
import type { ManagementProfile } from "@/components/command-center/ManagementNavigation";
import { canOpenManagementPath, specialistDeskFromPath, specialistDesks } from "@/lib/security/management-access";
import WorkspaceAccessDenied from '@/components/auth/WorkspaceAccessDenied';
import BrandLogo from '@/components/branding/BrandLogo';

export default function LegacyWorkspace({ children, embedded=false }: { children: ReactNode; embedded?:boolean }) {
  const [profile, setProfile] = useState<ManagementProfile | null>(null);
  const [loadError,setLoadError]=useState(false),[revision,setRevision]=useState(0);
  const router = useRouter();
  const pathname = usePathname();
  const desk=specialistDeskFromPath(pathname);
  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    loadVerifiedProfile('management', { workspace: true, signal: controller.signal }).then(value => {
      if (!active) return;
      if (!desk&&!canOpenManagementPath(value.role, pathname)) {
        router.replace('/management/dashboard');
        return;
      }
      setLoadError(false);
      setProfile(value);
    }).catch(error=>{if(!active)return;if(error instanceof ReadFailure&&[401,403].includes(error.status)){setProfile(null);router.replace('/login');}else setLoadError(true);});
    return () => { active = false; controller.abort(); };
  }, [desk, pathname, router, revision]);
  if(loadError)return <div role="alert" className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-surface-white text-ink-slate-700"><p>Could not verify your connection. Please try again.</p><button onClick={()=>{setLoadError(false);setRevision(value=>value+1);}}>Try again</button></div>;
  if (profile&&desk&&!canOpenManagementPath(profile.role,pathname))return <WorkspaceAccessDenied home="/management/dashboard" workspace={specialistDesks[desk].en}/>;
  if (!profile || !canOpenManagementPath(profile.role, pathname)) return <div role="status" className="flex min-h-dvh items-center justify-center gap-3 bg-surface-white text-sm font-semibold text-ink-slate-700"><BrandLogo mode="mark" decorative/>Verifying access…</div>;
  if (embedded) return <>{children}</>;
  // Inbox now uses the existing role workspace shell rather than a second standalone CRM frame.
  return <CommandShell profile={profile} onSignOut={() => { void signOut(); }}>{children}</CommandShell>;
}
