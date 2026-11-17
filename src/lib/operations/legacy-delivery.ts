import 'server-only';
import { createHash } from 'node:crypto';
import { requireAiOwner } from '@/lib/ai-center/server';
import { AccessError, accessFailure } from '@/lib/security/access';
import { readJson } from '@/lib/security/http';
import { normalizePhone } from '@/lib/phone';
import { queueRichNotification, reportRecipient } from './rich-notifications';
import {legacyNotificationSource} from '@/lib/documents/legacy-server';
import {passportReaderNotificationMedia} from '@/lib/passport-reader/delivery';

// Existing global legacy screens are owner-only, just like the official inbox.
// Staff/HR access must use record-scoped server events; never broaden this gate.
export async function legacyDelivery(request: Request) {
  try {
    const actor = await requireAiOwner(request);
    if (!actor.preview && (process.env.APP_ENV === 'isolated' || process.env.RICH_NOTIFICATIONS_ENABLED !== 'true')) throw new AccessError(503, 'RICH_NOTIFICATIONS_DISABLED');
    const body = await readJson(request, 7_100_000);
    if (Object.keys(body).some(k => !['kind','phone','message','image','document','filename','eventKey'].includes(k))) throw new AccessError(400,'INVALID_NOTIFICATION');
    const kind = typeof body.kind === 'string' ? body.kind : 'workflow';
    if (!['lead_alert','followup','report','receipt','workflow'].includes(kind) || typeof body.message !== 'string' || (body.image && body.document)) throw new AccessError(400,'INVALID_NOTIFICATION');
    if (actor.preview) {
      const result = await actor.channel('queue-notification', body);
      return Response.json(result, { status: 202, headers: { 'Cache-Control': 'private, no-store' } });
    }
    // Reports always use the user-confirmed server setting; a browser cannot redirect them.
    const phone = kind === 'report' ? await reportRecipient() : typeof body.phone === 'string' ? body.phone : '';
    if (phone.includes('@') || !/^[1-9][0-9]{7,14}$/.test(normalizePhone(phone))) throw new AccessError(400,'INDIVIDUAL_RECIPIENT_REQUIRED');
    const source=body.image||body.document?String(body.image||body.document):null;
    const privateMedia=source?await passportReaderNotificationMedia(request,source):null;
    const payload = { text: body.message, ...(source ? { media: privateMedia ?? {
      type: body.image ? 'image' as const : 'document' as const, source: await legacyNotificationSource(request,source),
      ...(body.filename ? { filename: String(body.filename) } : {}),
    } } : {}) };
    // Repeat clicks in the same day share a server-derived key. Explicit keys are
    // bound to payload by the outbox and cannot replace another queued message.
    const key = typeof body.eventKey === 'string' && body.eventKey.length <= 180 ? body.eventKey :
      createHash('sha256').update(JSON.stringify({ kind, phone: normalizePhone(phone), payload, day: new Date().toISOString().slice(0,10) })).digest('hex');
    const result = await queueRichNotification(kind, phone, `owner:${key}`, payload);
    return Response.json(result, { status: result.queued ? 202 : 503, headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) { return accessFailure(error); }
}
