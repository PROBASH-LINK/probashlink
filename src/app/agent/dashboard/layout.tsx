import { redirect } from "next/navigation";
import { requirePermission } from "@/lib/security/access";
import LegacyWorkspace from "./LegacyWorkspace";
export const dynamic = "force-dynamic";
export default async function Layout({ children }: { children: React.ReactNode }) {
  try { await requirePermission("portal.agent"); } catch { redirect("/login"); }
  return <LegacyWorkspace>{children}</LegacyWorkspace>;
}
