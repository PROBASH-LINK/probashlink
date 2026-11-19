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
    if (!isCompanyId(company)) throw new AccessError(404, "UNKNOWN_COMPANY");
    if (
      (await authConfiguration()).url !==
      `https://${projectRefs.alislah}.supabase.co`
    )
      throw new AccessError(503, "CENTRAL_AUTH_NOT_CONFIGURED");
    const actor =
      company === "alislah"
        ? await requirePermission("portal.management", request)
        : await requireCompanyAccess(company, request);
    if ("companyRole" in actor && actor.companyRole !== "staff")
      throw new AccessError(403, "ASSIGNED_STAFF_REQUIRED");
    const q = new URL(request.url).searchParams;
    if (
      [...q.keys()].some(
        (k) =>
          !["id", "before", "beforeEvent", "beforeTime"].includes(k) ||
          q.getAll(k).length !== 1,
      )
    )
      throw new AccessError(400, "INVALID_QUERY");
    const mutation = request.method === "POST";
    const body = mutation ? await readJson(request, 11000) : null;
    if (
      body &&
      ([...q.keys()].length ||
        Object.keys(body).some((k) => !["id", "requestId", "text"].includes(k)))
    )
      throw new AccessError(400, "INVALID_REPLY");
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
    const { data, error } = await actor.supabase.rpc("routing_my_scope", {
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
