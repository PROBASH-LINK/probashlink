import { requirePermission, AccessError, accessFailure } from '@/lib/security/access';
import { authConfiguration } from '@/lib/security/auth-config';
import { createPreviewReader } from '@/lib/security/preview-reader';
import { normalizePhone } from '@/lib/phone';
import { privateHeaders } from '@/lib/security/http';
import { whatsappLoginAvailable } from '@/lib/security/whatsapp-login';

async function context(request: Request) {
  const actor = await requirePermission('portal.management', request);
  const config = await authConfiguration();
  const ready = whatsappLoginAvailable(config);
  if (request.method === 'POST' && !ready) throw new AccessError(503, 'WHATSAPP_AUTH_NOT_READY');
  const { data: mapping, error } = await actor.supabase.from('app_memberships').select('legacy_table,legacy_id').eq('user_id', actor.user.id).eq('organization_id', actor.organizationId).maybeSingle();
  if (error || mapping?.legacy_table !== 'staff_list') throw new AccessError(403, 'ACCESS_DENIED');
  let row;
  if (config.preview) {
    const read = await createPreviewReader(request);
    const response = await read('staff_list', new URLSearchParams({ select: 'id,phone', id: `eq.${mapping.legacy_id}` }));
    row = (await response.json())[0];
  } else {
    const result = await actor.supabase.from('staff_list').select('id,phone').eq('id', mapping.legacy_id).maybeSingle();
    if (result.error) throw new AccessError(503, 'PROFILE_UNAVAILABLE');
    row = result.data;
  }
  const phone = normalizePhone(String(row?.phone || ''));
  if (!/^[1-9][0-9]{7,14}$/.test(phone)) throw new AccessError(409, 'PHONE_NOT_CONFIGURED');
  return { actor, config, phone, ready };
}
export async function GET(request: Request) {
  try { const { actor, phone, ready } = await context(request); return Response.json({ phone: `+${phone}`, ready, confirmed: normalizePhone(actor.user.phone || '') === phone && Boolean(actor.user.phone_confirmed_at) }, { headers: privateHeaders }); }
  catch (error) { return accessFailure(error); }
}
export async function POST(request: Request) {
  try {
    const { actor, config, phone } = await context(request);
    const { data: { session } } = await actor.supabase.auth.getSession();
    if (!session || session.user.id !== actor.user.id) throw new AccessError(401, 'SIGN_IN_REQUIRED');
    // Supabase sends a phone-change OTP. No phone_confirm flag or admin bypass.
    const response = await fetch(`${config.url}/auth/v1/user`, { method: 'PUT', headers: { apikey: config.key, Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ phone: `+${phone}` }), redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(10000) });
    if (!response.ok) throw new AccessError(response.status === 429 ? 429 : 503, 'WHATSAPP_CODE_NOT_SENT');
    return Response.json({ success: true }, { headers: privateHeaders });
  } catch (error) { return accessFailure(error); }
}
