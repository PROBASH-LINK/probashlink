import { centralCommunicationEnabled } from '@/lib/lead-routing/communication-mode';
import { accessFailure } from "@/lib/security/access";
import { requireMasterOwner } from "@/lib/security/master-owner";
import { isCompanyId } from "@/lib/companies/catalog";
export const dynamic = "force-dynamic";
const noStore = { "Cache-Control": "private, no-store", Vary: "Cookie" };
export async function GET(request: Request) {
  if (process.env.PROBASHLINK_MASTER_ROUTING_READ !== "enabled")
    return new Response(null, { status: 404, headers: noStore });
  const params = new URL(request.url).searchParams;
  const scope = params.get("scope") ?? "all",
    view = params.get("view") ?? "assignments",
    before = params.get("before");
  if (
    [...params.keys()].some((k) => !["scope", "view", "before"].includes(k)) ||
    (scope !== "all" && !isCompanyId(scope) && !(centralCommunicationEnabled() && scope.length <= 60 && /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(scope))) ||
    !["assignments", "unassigned", "history", "processing"].includes(view) ||
    (before !== null &&
      (!/^[1-9][0-9]{0,18}$/.test(before) ||
        BigInt(before) > 9223372036854775807n))
  )
    return new Response(null, { status: 400, headers: noStore });
  try {
    const { supabase, organizationId } = await requireMasterOwner(request);
    const { data, error } = await supabase.rpc("app_master_routing_overview", {
      p_org: organizationId,
      p_agency: scope === "all" ? null : scope,
      p_view: view,
      p_before: before,
    });
    if (error)
      return Response.json(
        {
          error:
            error.code === "42501"
              ? "ROUTING_ACCESS_DENIED"
              : "ROUTING_UNAVAILABLE",
        },
        { status: error.code === "42501" ? 403 : error.code === "22023" ? 400 : 503, headers: noStore },
      );
    return Response.json(data, { headers: noStore });
  } catch (e) {
    return accessFailure(e);
  }
}
