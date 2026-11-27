import { readBody } from '@/lib/security/http';
import { validAuthHook } from '@/lib/security/auth-hook-signature';
import { assertLoginRecipient, deliverLoginCode, loginHookFields } from '@/lib/operations/meta-login';
import { otpFailureCategory } from '@/lib/security/otp-diagnostics';
import { whatsappLoginAvailable } from '@/lib/security/whatsapp-login';

export const runtime = 'nodejs';
export async function POST(request: Request) {
  const started = Date.now();
  const fail = (status: number) => Response.json({ error: { http_code: status, message: 'WhatsApp verification is unavailable.' } }, { status, headers: { 'Cache-Control': 'no-store' } });
  if (!whatsappLoginAvailable({ preview: false })) return fail(503);
  try {
    // Supabase HTTP Auth hooks must complete within five seconds.
    const signal = AbortSignal.timeout(4200);
    const raw = await readBody(request, 32_768);
    if (!validAuthHook(raw, request.headers, process.env.SUPABASE_SEND_SMS_HOOK_SECRET)) return fail(401);
    const { userId, phone, otp } = loginHookFields(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(raw)));
    await assertLoginRecipient(userId, phone, signal);
    await deliverLoginCode(phone, otp, signal);
    return Response.json({}, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.warn(JSON.stringify({ event: 'whatsapp_auth_hook_failed', code: otpFailureCategory(error), duration_ms: Date.now() - started }));
    return fail(503);
  }
}
