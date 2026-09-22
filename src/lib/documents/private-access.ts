import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { StaffSession } from "@/lib/auth/server";

export type PrivateDocumentKind =
  | "remote-nid-front"
  | "remote-nid-back"
  | "interview-payment-proof"
  | "money-receipt-slip"
  | "passport-scan";

export type PrivateDocument = { bucket: string; path: string };

const MANAGER_ROLES = new Set(["admin", "hr", "manager"]);

function normalized(value: unknown): string {
  return typeof value === "string" ? value.trim().toLocaleLowerCase("en") : "";
}

function isManager(session: StaffSession): boolean {
  return session.source === "staff_list" && MANAGER_ROLES.has(normalized(session.role));
}

function isNamedStaff(session: StaffSession, owner: unknown): boolean {
  const expected = normalized(owner);
  return !!expected && (
    expected === normalized(session.name) ||
    (session.source === "staff_list" && expected === normalized(session.username))
  );
}

async function isUniqueStaffOwner(admin: SupabaseClient, session: StaffSession, owner: unknown): Promise<boolean> {
  if (session.source !== "staff_list" || !isNamedStaff(session, owner)) return false;

  const field = normalized(owner) === normalized(session.name) ? "name" : "username";
  const value = field === "name" ? session.name : session.username;
  const { data, error } = await admin.from("staff_list").select("id").eq(field, value).limit(2);
  return !error && data?.length === 1 && String(data[0].id) === session.id;
}

// Database URLs are untrusted until both the record and the bucket/path match.
// No caller can supply a bucket or path directly to the route.
export function pathFromStoredUrl(value: unknown, bucket: string): string | null {
  if (typeof value !== "string" || value.length > 2048) return null;

  try {
    const projectUrl = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL || "");
    const storedUrl = new URL(value);
    if (
      projectUrl.protocol !== "https:" ||
      storedUrl.protocol !== "https:" ||
      storedUrl.origin !== projectUrl.origin ||
      storedUrl.username || storedUrl.password ||
      storedUrl.search || storedUrl.hash
    ) return null;

    const prefix = `/storage/v1/object/public/${bucket}/`;
    if (!storedUrl.pathname.startsWith(prefix)) return null;

    const path = decodeURIComponent(storedUrl.pathname.slice(prefix.length));
    if (
      !path || path.length > 1024 ||
      path.split("/").some(part => !part || part === "." || part === "..") ||
      /[\\%\u0000-\u001f\u007f]/u.test(path)
    ) return null;

    return path;
  } catch {
    return null;
  }
}

export async function resolvePrivateDocument(
  admin: SupabaseClient,
  session: StaffSession,
  kind: PrivateDocumentKind,
  id: number
): Promise<PrivateDocument | null> {
  const manager = isManager(session);

  if (kind === "remote-nid-front" || kind === "remote-nid-back") {
    const { data, error } = await admin
      .from("remote_staff_list")
      .select("id,full_name,team_leader,nid_front_url,nid_back_url")
      .eq("id", id)
      .maybeSingle();
    if (error || !data) return null;

    const isSelf = session.source === "remote_staff_list" && String(data.id) === session.id;
    const isLeader = await isUniqueStaffOwner(admin, session, data.team_leader);
    if (!manager && !isSelf && !isLeader) return null;

    const url = kind === "remote-nid-front" ? data.nid_front_url : data.nid_back_url;
    const path = pathFromStoredUrl(url, "remote_docs");
    return path ? { bucket: "remote_docs", path } : null;
  }

  if (kind === "interview-payment-proof") {
    const { data, error } = await admin
      .from("interview_list")
      .select("id,staff_ref,payment_proof_url")
      .eq("id", id)
      .maybeSingle();
    if (error || !data) return null;

    let allowed = manager;
    if (!allowed && normalized(data.staff_ref)) {
      const { data: remote, error: remoteError } = await admin
        .from("remote_staff_list")
        .select("id,team_leader")
        .eq("full_name", data.staff_ref)
        .limit(2);
      // A duplicate staff name makes this relationship ambiguous, so deny it.
      if (!remoteError && remote?.length === 1) {
        allowed = (session.source === "remote_staff_list" && String(remote[0].id) === session.id) ||
          await isUniqueStaffOwner(admin, session, remote[0].team_leader);
      }
    }
    if (!allowed) return null;

    const path = pathFromStoredUrl(data.payment_proof_url, "payment_proofs");
    // Existing proof filenames include the interview ID. Prevent an owner of one
    // record from pointing its URL at another record's payment proof.
    if (!path || !new RegExp(`^proof_${id}_[^/]+$`, "u").test(path)) return null;
    return { bucket: "payment_proofs", path };
  }

  if (kind === "money-receipt-slip") {
    const { data, error } = await admin
      .from("money_receipts")
      .select("id,passport_id,attachment_url")
      .eq("id", id)
      .maybeSingle();
    if (error || !data || !data.passport_id) return null;

    if (!manager) {
      const { data: passport, error: passportError } = await admin
        .from("passport_list")
        .select("staff")
        .eq("id", data.passport_id)
        .maybeSingle();
      if (passportError || !passport || !await isUniqueStaffOwner(admin, session, passport.staff)) return null;
    }

    const path = pathFromStoredUrl(data.attachment_url, "receipts");
    return path ? { bucket: "receipts", path } : null;
  }

  if (kind === "passport-scan") {
    const { data, error } = await admin
      .from("passport_list")
      .select("id,staff,passport_scan")
      .eq("id", id)
      .maybeSingle();
    if (error || !data) return null;
    if (!manager && !await isUniqueStaffOwner(admin, session, data.staff)) return null;

    // Older scans are inline base64 in this table and need a separate migration.
    const path = pathFromStoredUrl(data.passport_scan, "tickets");
    return path ? { bucket: "tickets", path } : null;
  }

  return null;
}
