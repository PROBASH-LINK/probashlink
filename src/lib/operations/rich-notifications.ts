import 'server-only';
import { createHash } from 'node:crypto';
import { normalizePhone } from '@/lib/phone';
import { notificationServiceClient } from './meta-login';
import { notificationParts, validateNotificationPayload, type RichNotification } from './notification-payload';

export async function queueRichNotification(kind: string, phone: string, eventKey: string, payload: RichNotification) {
  if (process.env.MESSAGING_ENABLED !== 'true' || process.env.RICH_NOTIFICATIONS_ENABLED !== 'true' || process.env.APP_ENV === 'isolated') return { queued: false, error: 'RICH_NOTIFICATIONS_DISABLED' } as const;
  if (!['lead_alert', 'followup', 'report', 'receipt', 'workflow'].includes(kind)) return { queued: false, error: 'INVALID_NOTIFICATION_KIND' } as const;
  const normalized = normalizePhone(phone);
  if (phone.includes('@') || !/^[1-9][0-9]{7,14}$/.test(normalized)) return { queued: false, error: 'INDIVIDUAL_RECIPIENT_REQUIRED' } as const;
  try {
    const checked = validateNotificationPayload(payload, process.env.NEXT_PUBLIC_SUPABASE_URL!);
    const parts = notificationParts(checked);
    const key = createHash('sha256').update(eventKey).digest('hex');
    const client = notificationServiceClient();
    // All parts enqueue atomically. A retry cannot produce a partially duplicated message.
    const { data, error } = await client.rpc('app_queue_rich_notification', { p_kind: kind, p_phone: normalized, p_event_key: key, p_parts: parts });
    if (error || !Array.isArray(data) || data.length !== parts.length) return { queued: false, error: 'NOTIFICATION_QUEUE_UNAVAILABLE' } as const;
    return { queued: true, state: 'queued', jobs: data } as const;
  } catch { return { queued: false, error: 'NOTIFICATION_PAYLOAD_UNAVAILABLE' } as const; }
}
export async function reportRecipient() {
  const client = notificationServiceClient();
  const { data, error } = await client.from('ai_settings').select('value').eq('key', 'wa_report_recipient').maybeSingle();
  if (error || !data?.value || String(data.value).includes('@')) throw Error('REPORT_RECIPIENT_NOT_CONFIGURED');
  const phone = normalizePhone(data.value);
  if (!/^[1-9][0-9]{7,14}$/.test(phone)) throw Error('REPORT_RECIPIENT_NOT_CONFIGURED');
  return phone;
}
