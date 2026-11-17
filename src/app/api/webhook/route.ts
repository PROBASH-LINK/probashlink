import { AccessError, accessFailure } from '@/lib/security/access';
import { equalSecret } from '@/lib/security/secrets';
import { readJson, textField } from '@/lib/security/http';

// Legacy UltraMsg events have no verified provider signature in this integration.
// A future trusted relay must authenticate and enqueue them durably before billing.
export async function POST(request: Request) {
  try {
    const secret = process.env.ULTRAMSG_WEBHOOK_RELAY_SECRET;
    if (!secret || secret.length < 32 || !equalSecret(request.headers.get('authorization'), `Bearer ${secret}`)) {
      throw new AccessError(401, 'INVALID_WEBHOOK_AUTHENTICATION');
    }
    const body = await readJson(request);
    if (!body.data || typeof body.data !== 'object' || Array.isArray(body.data)) throw new AccessError(400, 'INVALID_EVENT');
    const event = body.data as Record<string, unknown>;
    if (event.fromMe === true || event.type !== 'chat') return Response.json({ status: 'ignored' });
    textField(event.body, 4096);
    const sender = textField(event.from, 64).split('@')[0];
    if (!/^[1-9]\d{6,14}$/.test(sender)) throw new AccessError(400, 'INVALID_SENDER');
    throw new AccessError(503, 'DURABLE_WEBHOOK_PROCESSOR_REQUIRED');
  } catch (error) { return accessFailure(error); }
}
