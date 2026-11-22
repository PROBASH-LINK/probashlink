import {missingMasterRpc} from "@/lib/lead-routing/missing-master-rpc";
import {readRecordedInbox} from "./recorded-inbox";
import type { createServerSupabase } from "@/utils/supabase/server";
import { AccessError } from "@/lib/security/access";
import { inboxViews, workStatuses } from "@/lib/lead-routing/inbox-work";
import { communicationWritesEnabled } from "@/lib/lead-routing/communication-mode";
import { staffSendEnabled } from "@/lib/lead-routing/staff-send-gate";
import { textField } from "@/lib/security/http";

type Client = Awaited<ReturnType<typeof createServerSupabase>>;
type Scope = "agency" | "staff";

function fail(code: string | undefined, reason: string): never {
  const status = code === "42501" || code === "P0002" ? 403 :
    code === "40001" || code === "55000" ? 409 : code === "22023" ? 400 : 503;
  throw new AccessError(status, reason);
}

/** A supervisor may also hold the personal Staff grant for this exact assignment. */
async function canOpenAssignedReply(client: Client, agency: string, id: string, lead: {
  channel?: string; open?: boolean; staff?: string; version?: string;
}, linkedReply = false) {
  if (!communicationWritesEnabled() || !staffSendEnabled(process.env) || (lead.channel !== "whatsapp" && !linkedReply) ||
      lead.open !== true || typeof lead.staff !== "string" || !lead.staff ||
      typeof lead.version !== "string" || !/^(?:0|[1-9]\d{0,18})$/.test(lead.version)) return false;
  try {
    const {data, error} = await client.rpc("app_marketplace_staff_scope", {
      p_agency: agency, p_id: id, p_before: null,
    });
    const grant = Array.isArray(data) && data.length === 1 ? data[0] : null;
    return !error && grant?.id === id && grant.agency === agency &&
      grant.staff === lead.staff && grant.version === lead.version;
  } catch {
    return false;
  }
}

export async function readWorkInbox(client: Client, agency: string, query: URLSearchParams, id: string | null,
  before: string | null, profileBefore: string | null) {
  const scope: Scope = query.get("scope") === "agency" ? "agency" : "staff";
  const view = query.get("view") ?? "all";
  const status = query.get("status");
  const staff = query.get("staff");
  const countsOnly = query.has("summary");
  if (countsOnly && (scope !== "agency" || query.get("summary") !== "counts" || query.size !== 2)) {
    throw new AccessError(400, "INVALID_SUMMARY");
  }
  if (!inboxViews.some(item => item === view) ||
      (status !== null && !workStatuses.some(item => item === status)) ||
      (staff !== null && (scope !== "agency" || !staff.trim() || staff.length > 120)) ||
      (id && ["view", "staff", "status"].some(key => query.has(key)))) {
    throw new AccessError(400, "INVALID_INBOX_FILTER");
  }
  if (id) {
    const {data, error} = await client.rpc("app_marketplace_inbox_detail", {
      p_agency: agency, p_scope: scope, p_id: id, p_before_time: query.get("beforeTime"),
      p_before_event: query.get("beforeEvent"), p_profile_before: profileBefore,
    });
    if (error && missingMasterRpc(error,"app_marketplace_inbox_detail")) {
      return readRecordedInbox(client,agency,scope,query,id,before);
    }
    if (error || !data) fail(error?.code, "INQUIRY_UNAVAILABLE");
    if (data.lead?.id !== id || data.lead?.agency !== agency || !Array.isArray(data.messages)) {
      throw new AccessError(403, "INQUIRY_ACCESS_REQUIRED");
    }
    const routes: unknown = data.replyRoutes;
    if (routes !== undefined && (!Array.isArray(routes) || routes.some(route =>
      !["whatsapp","linked_whatsapp","website","messenger"].includes(route)))) fail(undefined,"INQUIRY_UNAVAILABLE");
    if (scope === "agency") {
      const linkedReply = data.linkedWhatsapp === true && Array.isArray(routes) && routes.includes("linked_whatsapp");
      return {...data, canOpenAssignedReply: await canOpenAssignedReply(client, agency, id, data.lead, linkedReply)};
    }
    return data;
  }
  const {data: page, error} = await client.rpc("app_marketplace_work_inbox", {
    p_agency: agency, p_scope: scope, p_staff: staff, p_view: view, p_status: status, p_before: before, p_id: id,
    p_counts_only: countsOnly,
  });
  if (error && missingMasterRpc(error,"app_marketplace_work_inbox")) {
    return readRecordedInbox(client,agency,scope,query,id,before);
  }
  if (error || !page) fail(error?.code, "INBOX_UNAVAILABLE");
  if (!inboxViews.every(key => Number.isSafeInteger(page.counts?.[key]) && page.counts[key] >= 0)) {
    fail(undefined, "INBOX_UNAVAILABLE");
  }
  if (countsOnly) return {counts: page.counts};
  if (!Array.isArray(page.assignments) || page.assignments.length > 50 ||
      page.assignments.some((row: {agency?: unknown} | null) => row?.agency !== agency)) {
    fail(undefined, "INBOX_UNAVAILABLE");
  }
  return page;
}

export async function saveInquiryWork(client: Client, agency: string, id: string, body: Record<string, unknown>) {
  const due = body.status === 'completed' ? null : body.due;
  if (!workStatuses.some(status => status === body.status) ||
      typeof body.expected !== "string" || !/^[a-f0-9]{64}$/.test(body.expected) ||
      typeof body.version !== "string" || !/^(?:0|[1-9]\d{0,17})$/.test(body.version) ||
      (due !== null && (typeof due !== "string" || due.length > 50 ||
        !/(?:Z|[+-]\d{2}:\d{2})$/i.test(due) || !Number.isFinite(Date.parse(due))))) {
    throw new AccessError(400, "INVALID_WORK_UPDATE");
  }
  const note = textField(body.note, 2000, false);
  const {data, error} = await client.rpc("app_marketplace_save_work", {
    p_agency: agency, p_id: id, p_status: body.status, p_due: due, p_note: note,
    p_expected: body.expected, p_version: body.version,
  });
  if (error || !data) fail(error?.code, "WORK_UPDATE_FAILED");
  return data;
}
