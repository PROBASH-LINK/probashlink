import { centralCommunicationEnabled } from '@/lib/lead-routing/communication-mode';
import { missingMasterRpc } from '@/lib/lead-routing/missing-master-rpc';
import { accessFailure } from "@/lib/security/access";
import { requireMasterOwner } from "@/lib/security/master-owner";
import { isCompanyId } from "@/lib/companies/catalog";
export const dynamic = "force-dynamic";
const noStore = { "Cache-Control": "private, no-store", Vary: "Cookie" };
const recordId = (value: unknown) => typeof value === "string" &&
  /^[1-9][0-9]{0,18}$/.test(value) && BigInt(value) <= 9223372036854775807n;
export async function GET(request: Request) {
  if (process.env.PROBASHLINK_MASTER_ROUTING_READ !== "enabled")
    return new Response(null, { status: 404, headers: noStore });
  const params = new URL(request.url).searchParams;
  const scope = params.get("scope") ?? "all",
    view = params.get("view") ?? "assignments",
    before = params.get("before");
  if (
    [...params.keys()].some((k) => !["scope", "view", "before"].includes(k) || params.getAll(k).length !== 1) ||
    (scope !== "all" && !isCompanyId(scope) && !(centralCommunicationEnabled() && scope.length <= 60 && /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(scope))) ||
    !["assignments", "unassigned", "history", "processing"].includes(view) ||
    (before !== null && !recordId(before))
  )
    return new Response(null, { status: 400, headers: noStore });
  try {
    const { supabase, organizationId } = await requireMasterOwner(request);
    const overview = centralCommunicationEnabled() ? "app_master_marketplace_routing_results" : "app_master_routing_overview";
    const args = {
      p_org: organizationId,
      p_agency: scope === "all" ? null : scope,
      p_view: view,
      p_before: before,
    };
    let {data,error}=await supabase.rpc(overview,args);
    let accountLedger=false;
    if(error && overview==='app_master_marketplace_routing_results' && missingMasterRpc(error,overview)) {
      ({data,error}=await supabase.rpc('app_master_routing_overview',args));
      accountLedger=true;
    }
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
    if(accountLedger) {
      if(!data || !Array.isArray(data.rows) || data.rows.length>25 || !data.counts || (data.next!==null && !recordId(data.next)) ||
        !['total','assigned','unassigned'].every(key=>Number.isSafeInteger(data.counts[key])&&data.counts[key]>=0) ||
        data.rows.some((row:{agency?:string|null;lead?:unknown}|null)=>!row || !recordId(row.lead) || (scope!=='all'&&row.agency!==scope)))
        return Response.json({error:'ROUTING_UNAVAILABLE'},{status:503,headers:noStore});
      return Response.json({...data,mode:'account-ledger'},{headers:noStore});
    }
    return Response.json(data, { headers: noStore });
  } catch (e) {
    return accessFailure(e);
  }
}
