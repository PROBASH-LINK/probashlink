import { randomInt, randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { findStaffByPhone, normalizeBdPhone } from "@/lib/auth/directory";
import { hashStaffOtp, sendStaffOtpViaWhatsApp } from "@/lib/auth/otp";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

export const runtime = "nodejs";

function sameOrigin(request: NextRequest): boolean {
  return request.headers.get("origin") === request.nextUrl.origin;
}

function genericResponse() {
  return NextResponse.json(
    { ok: true, challengeId: randomUUID() },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) {
    return NextResponse.json({ error: "Invalid request" }, { status: 403 });
  }
  if (Number(request.headers.get("content-length") || 0) > 2048) {
    return NextResponse.json({ error: "Invalid request" }, { status: 413 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
  const phone = normalizeBdPhone(
    body && typeof body === "object" && "phone" in body ? body.phone : null,
  );
  if (!phone) {
    return NextResponse.json({ error: "Enter a valid Bangladeshi mobile number" }, { status: 400 });
  }

  try {
    const admin = getSupabaseAdmin();
    // Check every required setting before issuing or sending a code.
    hashStaffOtp(phone, "000000");
    if (!process.env.ULTRAMSG_INSTANCE_ID || !process.env.ULTRAMSG_TOKEN) {
      throw new Error("WhatsApp sender is not configured");
    }

    const user = await findStaffByPhone(phone);
    if (!user) return genericResponse();

    const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
    const { data: challengeId, error } = await admin.rpc("reserve_staff_login_challenge", {
      p_phone: phone,
      p_subject_id: user.id,
      p_subject_source: user.source,
      p_otp_hash: hashStaffOtp(phone, code),
    });
    if (error) throw error;
    if (typeof challengeId !== "string") return genericResponse();

    try {
      await sendStaffOtpViaWhatsApp(phone, code);
      const { data: marked, error: markError } = await admin.rpc(
        "mark_staff_login_challenge_sent",
        { p_phone: phone, p_challenge_id: challengeId },
      );
      if (markError || marked !== true) throw markError || new Error("Challenge expired");
    } catch {
      await admin.rpc("cancel_staff_login_challenge", {
        p_phone: phone,
        p_challenge_id: challengeId,
      });
      return genericResponse();
    }

    return NextResponse.json(
      { ok: true, challengeId },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return NextResponse.json(
      { error: "Login is temporarily unavailable" },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
