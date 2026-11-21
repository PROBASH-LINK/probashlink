import { readWorkInbox, saveInquiryWork } from "./work-inbox";
import { centralCommunicationEnabled, communicationWritesEnabled } from '@/lib/lead-routing/communication-mode';
import { isCompanyId, type CompanyId } from "@/lib/companies/catalog";
import { requireCompanyAccess } from "@/lib/companies/access";
import {
  AccessError,
  accessFailure,
  requirePermission,
} from "@/lib/security/access";
import { authConfiguration } from "@/lib/security/auth-config";
import { isUuid } from "@/lib/security/policy";
import { privateHeaders, readJson, textField } from "@/lib/security/http";
import {
  projectRefs,
  serviceHeaders,
  workerCredentials,
} from "@/lib/lead-routing/project-refs.mjs";

export const dynamic = "force-dynamic";
type Context = { params: Promise<{ company: string }> };
type Grant = { id: string; agency: string; staff: string; version: string };
type Visible = { id: string; version: string };
type Message = {
  provider_event: string;
  occurred_at: string;
  body: string;
  kind: string;
};

function integerId(input: unknown): string {
  if (typeof input !== "string" || !/^([1-9]\d{0,17})$/.test(input))
    throw new AccessError(400, "INVALID_ID");
  return input;
}
async function destination<T>(
  company: CompanyId,
  action: string,
  params: Record<string, unknown>,
): Promise<T> {
  const key = workerCredentials(process.env).get(company);
  const result = await fetch(
    `https://${projectRefs[company]}.supabase.co/rest/v1/rpc/${action}`,
    {
      method: "POST",
      headers: serviceHeaders(key),
      body: JSON.stringify(params),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(10000),
    },
  );
  if (!result.ok) {
    // Postgres NO_DATA_FOUND means current destination membership/owner did not authorize this reply.
    const failure = await result.json().catch(() => null);
    if (failure?.code === "P0002")
      throw new AccessError(403, "ASSIGNED_STAFF_REQUIRED");
    if (failure?.code === "P0001") throw new AccessError(409, "REPLY_CONFLICT");
    throw new AccessError(503, "DESTINATION_UNAVAILABLE");
  }
  return result.json();
}
async function handle(request: Request, context: Context) {
  if (process.env.LEAD_ROUTING_STAFF_INBOX_ENABLED !== "true")
    return new Response(null, { status: 404, headers: privateHeaders });
  try {
    const { company } = await context.params;
    const central = centralCommunicationEnabled();
    const q = new URL(request.url).searchParams;
    if (!central && q.has("summary")) return new Response(null, {status: 404, headers: privateHeaders});
    if (central && !(await import("@/lib/security/workspace-origin")).workspaceSameOrigin(request,process.env.APP_ORIGIN))
      throw new AccessError(403,"INVALID_ORIGIN");
    if (central ? !/^[a-z0-9][a-z0-9_-]{0,79}$/.test(company) : !isCompanyId(company))
      throw new AccessError(404, "UNKNOWN_COMPANY");
    if (
      (await authConfiguration()).url !==
      `https://${projectRefs.alislah}.supabase.co`
    )
      throw new AccessError(503, "CENTRAL_AUTH_NOT_CONFIGURED");
    const actor = central ? null :
      company === "alislah"
        ? await requirePermission("portal.management", request)
        : (isCompanyId(company) && company!=='alislah') ? await requireCompanyAccess(company, request) : null;
    if (actor && "companyRole" in actor && actor.companyRole !== "staff")
      throw new AccessError(403, "ASSIGNED_STAFF_REQUIRED");
    const client = actor?.supabase ?? await (await import("@/utils/supabase/server")).createServerSupabase();
    if (central && !(await client.auth.getUser()).data.user) throw new AccessError(401,"SIGN_IN_REQUIRED");
    if (q.has("workflow")) {
      if (!central) throw new AccessError(404,"UNKNOWN_ACTION");
      const view=q.get("workflow");
      const allowed=view==="escalations"?["workflow","before"]:["workflow","id"];
      if ([...q.keys()].some(k=>!allowed.includes(k)||q.getAll(k).length!==1))
        throw new AccessError(400,"INVALID_QUERY");
      const args={p_agency:company};
      const answer=(data:unknown)=>Response.json(data,{headers:privateHeaders});
      const unavailable=(code?:string)=>new AccessError(code==="42501"?403:
        code==="40001"||code==="55000"?409:503,"WORKFLOW_UNAVAILABLE");
      if (view==="escalations"&&request.method==="GET") {
        const before=q.has("before")?integerId(q.get("before")):null;
        const {data,error}=await client.rpc("app_marketplace_agency_escalations",{...args,p_before:before});
        if(error)throw unavailable(error.code);
        return answer(data);
      }
      if(view!=="status"||!q.has("id"))throw new AccessError(400,"INVALID_QUERY");
      const inquiry={...args,p_id:integerId(q.get("id"))};
      if(request.method==="GET"){
        const [detail,operations]=await Promise.all([
          client.rpc("app_marketplace_communication_detail",inquiry),
          client.rpc("app_marketplace_operations",inquiry),
        ]);
        if(detail.error)throw unavailable(detail.error.code);
        return answer({detail:detail.data,operations:operations.error?null:operations.data});
      }
      if(request.method!=="PATCH")throw new AccessError(400,"INVALID_ACTION");
      if(!communicationWritesEnabled())throw new AccessError(403,"CENTRAL_WRITES_PAUSED");
      const body=await readJson(request,512);
      if(Object.keys(body).some(k=>!["action","version","revision"].includes(k))||
        !["accept_website","resolve"].includes(String(body.action))||
        typeof body.version!=="string"||!/^\d{1,18}$/.test(body.version)||
        typeof body.revision!=="string"||!/^[a-f0-9]{64}$/.test(body.revision))
        throw new AccessError(400,"INVALID_TRANSITION");
      const {data,error}=await client.rpc("app_marketplace_communication_action",{...inquiry,
        p_action:body.action,p_version:body.version,p_revision:body.revision});
      if(error)throw unavailable(error.code);
      return answer(data);
    }

    if (
      [...q.keys()].some(
        (k) =>
          !["id", "before", "beforeEvent", "beforeTime", ...(central ? ["scope", "profileBefore", "view", "status", "staff", "summary"] : [])].includes(k) ||
          q.getAll(k).length !== 1,
      )
    )
      throw new AccessError(400, "INVALID_QUERY");
    const followup = request.method === "PATCH";
    if (followup && !central) throw new AccessError(404,"UNKNOWN_ACTION");
    const mutation = request.method === "POST" || followup;
    if (central && mutation && !communicationWritesEnabled())
      throw new AccessError(403,"CENTRAL_WRITES_PAUSED");
    const body = mutation ? await readJson(request, 11000) : null;
    if (body) {
      let fields = ["id", "requestId", "text", ...(central ? ["channel", "version"] : [])];
      if (followup) {
        if (body.action === "save_work") fields = ["id", "action", "status", "due", "note", "expected", "version"];
        else if (body.action === "takeover") fields = ["id", "action"];
        else fields = ["id", "due", "expected"];
      }
      if (q.size || Object.keys(body).some(key => !fields.includes(key)))
        throw new AccessError(400, "INVALID_REPLY");
    }
    const id = body
      ? integerId(body.id)
      : q.has("id")
        ? integerId(q.get("id"))
        : null;
    const before = q.has("before") ? integerId(q.get("before")) : null;
    const beforeTime = q.get("beforeTime"),
      beforeEvent = q.get("beforeEvent");
    if (
      (id && before) ||
      Boolean(beforeTime) !== Boolean(beforeEvent) ||
      (beforeTime && (!id || !Number.isFinite(Date.parse(beforeTime)))) ||
      (beforeEvent && beforeEvent.length > 500)
    )
      throw new AccessError(400, "INVALID_CURSOR");
    const profileBefore = q.has("profileBefore") ? integerId(q.get("profileBefore")) : null;
    if (q.has("scope") && q.get("scope") !== "agency") throw new AccessError(400,"INVALID_SCOPE");
    if (profileBefore && !id) throw new AccessError(400, "INVALID_CURSOR");
    if (central && !mutation) {
      const inbox = await readWorkInbox(client, company, q, id, before, profileBefore);
      return Response.json(inbox, {headers: privateHeaders});
    }
    const scopeRpc = central ? "app_marketplace_staff_scope" : "routing_my_scope";
    const { data, error } = await client.rpc(scopeRpc, {
      p_agency: company,
      p_id: id,
      p_before: before,
    });
    if (error || !Array.isArray(data))
      throw new AccessError(503, "CENTRAL_ROUTING_UNAVAILABLE");
    const grants: Grant[] = data;
    if (grants.some((g) => g.agency !== company || (id && g.id !== id)))
      throw new AccessError(503, "INVALID_CENTRAL_SCOPE");
    const reply = (value: unknown) =>
      Response.json(value, { headers: privateHeaders });
    if (!grants.length) {
      if (id) throw new AccessError(403, "ASSIGNED_STAFF_REQUIRED");
      return reply({ assignments: [], nextBefore: null });
    }
    if (central) {
      if (!id || grants.length!==1) throw new AccessError(403,"ASSIGNED_STAFF_REQUIRED");
      if (body && followup) {
        if (body.action === "save_work") return reply(await saveInquiryWork(client, company, id, body));
        if(body.action==="takeover"){
          const {data:detail,error}=await client.rpc("app_marketplace_take_over",{p_agency:company,p_id:id});
          if(error || detail?.state!=="staff_active") throw new AccessError(error?.code==="42501"?403:error?.code==="55000"?409:503,"TAKEOVER_UNAVAILABLE");
          return reply({handover:detail});
        }
        const valid = (value:unknown) => value===null || (typeof value==="string" && value.length<60 && Number.isFinite(Date.parse(value)));
        if (!valid(body.due) || !valid(body.expected)) throw new AccessError(400,"INVALID_FOLLOWUP");
        const {data:activity,error}=await client.rpc("app_marketplace_set_followup",{
          p_agency:company,p_id:id,p_expected:body.expected,p_due:body.due,
        });
        if (error) throw new AccessError(error.code==="42501"?403:error.code==="40001"?409:error.code==="22023"?400:503,"FOLLOWUP_FAILED");
        return reply(activity);
      }
      if (body) {
        if (!isUuid(body.requestId)) throw new AccessError(400,"INVALID_REQUEST_ID");
        if (body.channel!==undefined && body.channel!=="linked_whatsapp") throw new AccessError(400,"INVALID_CHANNEL");
        if (typeof body.version!=="string" || body.version!==grants[0].version)
          throw new AccessError(409,"ASSIGNMENT_CHANGED");
        const {data:status,error:failure}=await client.rpc("app_marketplace_prepare_inbox_reply",{
          p_agency:company,p_id:id,p_key:body.requestId,p_body:textField(body.text,1900),
          p_version:body.version,p_linked:body.channel==="linked_whatsapp",
        });
        if (failure?.code==="55000" && failure.message==="CUSTOMER_CONTACT_STOPPED")
          throw new AccessError(409,"CUSTOMER_CONTACT_STOPPED");
        if (failure?.code==="55000" && failure.message==="WEBSITE_CONTACT_STOPPED")
          throw new AccessError(409,"WEBSITE_CONTACT_STOPPED");
        if (failure?.code==="55000" && ["CHANNEL_REPLY_NOT_READY","REPLY_ROUTE_UNAVAILABLE"].includes(failure.message))
          throw new AccessError(409,"REPLY_ROUTE_UNAVAILABLE");
        if (failure || !["website","queued","messenger","linked_whatsapp"].includes(status)) throw new AccessError(failure?.code==="23505"?409:403,"REPLY_NOT_CONFIRMED");
        return reply({status});
      }
      throw new AccessError(400, "INVALID_INBOX_ACTION");
    }
    if (!actor || !isCompanyId(company)) throw new AccessError(403,"ASSIGNED_STAFF_REQUIRED");
    const subject = { p_subject: actor.user.id, p_agency: company };
    const visible = await destination<Visible[]>(
      company,
      "routing_staff_visible",
      { ...subject, p_ids: grants.map((g) => g.id) },
    );
    if (!Array.isArray(visible))
      throw new AccessError(503, "DESTINATION_UNAVAILABLE");
    const allowed = grants.filter((g) =>
      visible.some((v) => v.id === g.id && v.version === g.version),
    );
    if (!id)
      return reply({
        assignments: allowed,
        nextBefore: grants.length === 50 ? grants.at(-1)!.id : null,
      });
    if (allowed.length !== 1)
      throw new AccessError(403, "ASSIGNED_STAFF_REQUIRED");
    const owner = { ...subject, p_id: id, p_version: allowed[0].version };
    if (body) {
      if (!isUuid(body.requestId))
        throw new AccessError(400, "INVALID_REQUEST_ID");
      if (
        (await destination(company, "routing_staff_request_reply", {
          ...owner,
          p_key: body.requestId,
          p_body: textField(body.text, 1900),
        })) !== true
      )
        throw new AccessError(503, "REPLY_NOT_CONFIRMED");
      return reply({ status: "queued" });
    }
    const messages = await destination<Message[]>(
      company,
      "routing_staff_messages",
      { ...owner, p_before_time: beforeTime, p_before_event: beforeEvent },
    );
    const last = messages.at(-1);
    return reply({
      messages,
      next:
        messages.length === 50 && last
          ? { beforeTime: last.occurred_at, beforeEvent: last.provider_event }
          : null,
    });
  } catch (error) {
    return accessFailure(error);
  }
}
export const GET = handle;
export const POST = handle;
export const PATCH = handle;
