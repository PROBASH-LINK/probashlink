import { joiningEvent } from '@/lib/operations/joining-events';
import { notificationServiceClient } from '@/lib/operations/meta-login';
import { queueOfficialNotification } from '@/lib/operations/official-notifications';
import { normalizePhone } from '@/lib/phone';
import { equalSecret } from '@/lib/security/secrets';
import { readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export async function POST(request: Request) {
  const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
  if (process.env.JOINING_NOTIFICATIONS_ENABLED !== 'true' || process.env.APP_ENV === 'isolated') return json({ error: 'JOINING_NOTIFICATIONS_DISABLED' }, 503);
  const secret = process.env.JOINING_WEBHOOK_SECRET;
  if (!secret || secret.length < 32 || !equalSecret(request.headers.get('authorization'), `Bearer ${secret}`)) return json({ error: 'UNAUTHORIZED' }, 401);
  try {
    const event = joiningEvent(await readJson(request));
    if (!event) return json({ ignored: true });
    const client = notificationServiceClient();
    const { data, error } = await client.from(event.table).select('status,whatsapp_number,mobile_number').eq('id', event.id).maybeSingle();
    if (error) return json({ error: 'EVENT_LOOKUP_UNAVAILABLE' }, 503);
    if (!data || data.status !== event.status || normalizePhone(data.whatsapp_number || data.mobile_number || '') !== normalizePhone(event.phone)) return json({ ignored: true });
    const result = await queueOfficialNotification(event.kind, data.whatsapp_number || data.mobile_number, event.eventKey);
    return json(result, result.queued ? 202 : 503);
  } catch { return json({ error: 'JOINING_NOTIFICATION_UNAVAILABLE' }, 503); }
}
