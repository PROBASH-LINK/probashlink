import "server-only";

import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "private, no-store, max-age=0",
  "X-Content-Type-Options": "nosniff",
};

type StageState = "pending" | "in_progress" | "completed" | "attention";

const statusFields = [
  "medical_status", "police_status", "mofa_status", "tasheer_status",
  "fit_card_status", "visa_status", "bmet_status", "ticket_status",
] as const;

type StatusField = (typeof statusFields)[number];

function publicStage(value: unknown): StageState {
  if (typeof value !== "string") return "pending";
  const status = value.trim().toUpperCase();
  // Database status fields can contain dates or free text. Return only these fixed labels.
  const base = status.split("|", 1)[0];
  if (["FIT", "DONE", "YES", "UPDATED", "COMPLETE", "COMPLETED", "ISSUE", "PASSED", "SELECTED", "FLIGHT CONFIRMED", "RECEIVED"].includes(base)) return "completed";
  if (["UNFIT", "FAILED", "MISSED", "NO", "REJECTED", "RETURNED", "CANCELLED"].includes(base)) return "attention";
  if (["IN-PROGRESS", "IN PROGRESS", "PROCESSING", "UNDER REVIEW", "BOOKING", "SCHEDULED"].includes(base)) return "in_progress";
  return "pending";
}

function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: NO_STORE_HEADERS });
}

export async function POST(request: Request) {
  if (request.headers.get("content-type")?.split(";", 1)[0].trim().toLowerCase() !== "application/json") {
    return json({ error: "Invalid request." }, 415);
  }

  const contentLength = Number(request.headers.get("content-length") || 0);
  if (contentLength > 256) return json({ error: "Invalid request." }, 413);

  let passport: string;
  try {
    const body: unknown = await request.json();
    const rawPassport = typeof body === "object" && body !== null && "passport" in body
      ? (body as { passport: unknown }).passport
      : null;
    if (typeof rawPassport !== "string") return json({ error: "Invalid passport number." }, 400);
    passport = rawPassport.trim().toUpperCase();
  } catch {
    return json({ error: "Invalid request." }, 400);
  }

  // Reject SQL wildcard characters as well as spaces and punctuation before using ilike.
  if (!/^[A-Z0-9]{6,15}$/.test(passport)) {
    return json({ error: "Invalid passport number." }, 400);
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceRoleKey) return json({ error: "Tracking is unavailable." }, 503);

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  try {
    const [passportResult, interviewResult, afterKsaResult, returnResult] = await Promise.all([
      supabase.from("passport_list")
        .select(statusFields.join(","))
        .ilike("passport_no", passport).limit(1).maybeSingle(),
      supabase.from("interview_list").select("id").ilike("passport", passport).limit(1).maybeSingle(),
      supabase.from("after_ksa_list").select("id").ilike("passport_no", passport).limit(1).maybeSingle(),
      supabase.from("passport_return_list").select("id").ilike("passport_no", passport).limit(1).maybeSingle(),
    ]);

    if (passportResult.error || interviewResult.error || afterKsaResult.error || returnResult.error) {
      return json({ error: "Tracking is unavailable." }, 503);
    }

    const source = passportResult.data as Record<StatusField, unknown> | null;
    const visa = source ? Object.fromEntries(
      statusFields.map((field) => [field, publicStage(source[field])]),
    ) as Record<StatusField, StageState> : null;

    return json({
      found: Boolean(source || interviewResult.data || afterKsaResult.data || returnResult.data),
      visa,
      interview: Boolean(interviewResult.data),
      afterKsa: Boolean(afterKsaResult.data),
      passportReturned: Boolean(returnResult.data),
    });
  } catch {
    return json({ error: "Tracking is unavailable." }, 503);
  }
}
