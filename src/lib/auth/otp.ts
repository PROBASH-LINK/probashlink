import "server-only";
import { createHmac } from "node:crypto";

export function hashStaffOtp(phone: string, code: string): string {
  const secret = process.env.STAFF_SESSION_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("Staff session secret is not configured");
  }
  return createHmac("sha256", secret)
    .update(`staff-otp-v1:${phone}:${code}`)
    .digest("hex");
}

export async function sendStaffOtpViaWhatsApp(phone: string, code: string): Promise<void> {
  const instanceId = process.env.ULTRAMSG_INSTANCE_ID;
  const token = process.env.ULTRAMSG_TOKEN;
  if (!instanceId || !/^instance\d+$/.test(instanceId) || !token) {
    throw new Error("WhatsApp sender is not configured");
  }

  const response = await fetch(`https://api.ultramsg.com/${instanceId}/messages/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      token,
      to: `+${phone}`,
      body: `AL ISLAH INTERNATIONAL login code: ${code}\nValid for 5 minutes. Do not share this code.`,
    }),
    signal: AbortSignal.timeout(10000),
    cache: "no-store",
    redirect: "error",
  });

  let result: { error?: unknown; sent?: unknown };
  try {
    result = await response.json();
  } catch {
    throw new Error("WhatsApp sender returned an invalid response");
  }
  if (!response.ok || result.error || result.sent === false || result.sent === "false") {
    throw new Error("WhatsApp sender did not accept the login code");
  }
}
