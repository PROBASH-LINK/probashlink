import {randomBytes} from 'node:crypto';
import {AccessError, accessFailure} from '@/lib/security/access';
import {privateHeaders, readJson} from '@/lib/security/http';
import {isUuid} from '@/lib/security/policy';
import {workspaceSameOrigin} from '@/lib/security/workspace-origin';
import {requireMedicalPaymentActor} from '@/lib/medical-payments/server';
import {paymentReminderTemplateReady} from '@/lib/takamol/payment-reminder-template';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request, {params}: {params: Promise<{id: string}>}) {
  try {
    if (!workspaceSameOrigin(request, process.env.APP_ORIGIN)) throw new AccessError(403, 'ORIGIN_DENIED');
    if (process.env.TAKAMOL_WORKFLOW_API_ENABLED !== 'true'
      || process.env.TAKAMOL_PAYMENT_LINK_ENABLED !== 'true'
      || process.env.TAKAMOL_NOTIFICATIONS_ENABLED !== 'true'
      || !paymentReminderTemplateReady()) throw new AccessError(503, 'TAKAMOL_REMINDER_NOT_READY');
    const {id} = await params;
    if (!isUuid(id)) throw new AccessError(400, 'INVALID_JOB');
    const actor = await requireMedicalPaymentActor('alislah', request);
    if (!actor.master) throw new AccessError(403, 'MASTER_ACCESS_DENIED');
    const body = await readJson(request, 1024);
    if (Object.keys(body).some(key => !['revision', 'requestId'].includes(key))
      || !Number.isSafeInteger(body.revision) || Number(body.revision) < 1
      || typeof body.requestId !== 'string' || !isUuid(body.requestId)) throw new AccessError(400, 'INVALID_REMINDER_REQUEST');
    const {data, error} = await actor.supabase.rpc('app_takamol_payment_remind', {
      p_job: id, p_revision: body.revision, p_request: body.requestId,
      p_token: randomBytes(32).toString('hex'),
    });
    if (error) {
      const known = ['TAKAMOL_CHANGED', 'TAKAMOL_REMINDER_RECIPIENTS_UNAVAILABLE', 'REMINDER_REQUEST_CONFLICT'];
      throw new AccessError(error.code === '42501' ? 403 : error.code === 'PT409' ? 409 : error.code === 'PT404' ? 404 : error.code === '22023' ? 400 : 503,
        known.includes(error.message) ? error.message : 'TAKAMOL_REMINDER_UNAVAILABLE');
    }
    if (data?.jobId !== id || data.requestId !== body.requestId || !Number.isSafeInteger(data.passportId) || data.passportId < 1
      || data.cooldownSeconds !== 60 || !Number.isSafeInteger(data.retryAfterSeconds) || data.retryAfterSeconds < 0 || data.retryAfterSeconds > 60) throw new AccessError(503, 'INVALID_REMINDER_RESPONSE');
    if (data.state === 'cooldown' && data.retryAfterSeconds > 0) return Response.json({error: 'TAKAMOL_REMINDER_COOLDOWN', retryAfterSeconds: data.retryAfterSeconds}, {
      status: 429, headers: {...privateHeaders, 'Retry-After': String(data.retryAfterSeconds)},
    });
    if (!['queued', 'existing'].includes(data.state) || !Number.isSafeInteger(data.round) || data.round < 1
      || ![1, 2].includes(data.recipientCount)) throw new AccessError(503, 'INVALID_REMINDER_RESPONSE');
    // A durable intent is queued, never a claim of provider or phone delivery.
    return Response.json(data, {headers: privateHeaders});
  } catch (error) { return accessFailure(error); }
}
