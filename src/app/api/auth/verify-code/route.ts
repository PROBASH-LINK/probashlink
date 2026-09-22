import { NextRequest, NextResponse } from "next/server";
import { loadStaffById, normalizeBdPhone, type StaffSource } from "@/lib/auth/directory";
import { hashStaffOtp } from "@/lib/auth/otp";
import {
  createStaffSessionToken,
  staffSessionCookieOptions,
  STAFF_SESSION_COOKIE,
} from "@/lib/auth/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

export const runtime = "nodejs";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(request: NextRequest) {
  if (request.headers.get("origin") !== request.nextUrl.origin) {
    return NextResponse.json({ error: "Invalid request" }, { status: 403 });
  }
  if (Number(request.headers.get("content-length") || 0) > 2048) {
    return NextResponse.json({ error: "Invalid request" }, { status: 413 });
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
  const phone = normalizeBdPhone(body.phone);
  const code = body.code;
  const challengeId = body.challengeId;
  if (!phone || typeof code !== "string" || !/^\d{6}$/.test(code)
      || typeof challengeId !== "string" || !uuidPattern.test(challengeId)) {
    return NextResponse.json({ error: "Invalid or expired code" }, { status: 400 });
  }

  try {
    const admin = getSupabaseAdmin();
    const { data, error } = await admin.rpc("consume_staff_login_challenge", {
      p_phone: phone,
      p_challenge_id: challengeId,
      p_otp_hash: hashStaffOtp(phone, code),
    });
    if (error) throw error;
    if (!data || data.ok !== true
        || typeof data.subject_id !== "string"
        || (data.subject_source !== "staff_list" && data.subject_source !== "remote_staff_list")) {
      return NextResponse.json(
        { error: "Invalid or expired code" },
        { status: 401, headers: { "Cache-Control": "no-store" } },
      );
    }

    const user = await loadStaffById(data.subject_source as StaffSource, data.subject_id);
    if (!user || user.phone !== phone) {
      return NextResponse.json({ error: "Account is no longer available" }, { status: 401 });
    }

    const sessionToken = createStaffSessionToken(user);
    const response = NextResponse.json(
      { ok: true, user },
      { headers: { "Cache-Control": "no-store" } },
    );
    response.cookies.set(STAFF_SESSION_COOKIE, sessionToken, staffSessionCookieOptions);
    return response;
  } catch {
    return NextResponse.json(
      { error: "Login is temporarily unavailable" },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
