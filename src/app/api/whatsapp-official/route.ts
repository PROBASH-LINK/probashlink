import {createOfficialWhatsAppRelay} from '@/lib/lead-routing/official-whatsapp-webhook';
import { validMetaSignature, equalSecret } from '@/lib/security/secrets';
import { readBody } from '@/lib/security/http';
import { accessFailure, AccessError } from '@/lib/security/access';

const relay=()=>createOfficialWhatsAppRelay(name=>process.env[name]);

export async function GET(request: Request) {
  if(process.env.OFFICIAL_META_NEXT_WEBHOOK_ENABLED==='true')return relay()(request);
  const query = new URL(request.url).searchParams;
  const secret = process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN || process.env.WHATSAPP_VERIFY_TOKEN;
  const challenge = query.get('hub.challenge');
  if (query.get('hub.mode') === 'subscribe' && challenge && equalSecret(query.get('hub.verify_token'), secret)) {
    return new Response(challenge, { headers: { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' } });
  }
  return new Response('Forbidden', { status: 403 });
}

export async function POST(request: Request) {
  if(process.env.OFFICIAL_META_NEXT_WEBHOOK_ENABLED==='true')return relay()(request);
  try {
    const raw = await readBody(request, 262144);
    if (!validMetaSignature(raw, request.headers.get('x-hub-signature-256'), process.env.META_FACEBOOK_APP_SECRET)) {
      throw new AccessError(401, 'INVALID_WEBHOOK_SIGNATURE');
    }
    // A valid signature must not turn an unconfigured anonymous DB writer into a worker.
    // Keep provider retries truthful until durable account-bound ingestion is provisioned.
    throw new AccessError(503, 'DURABLE_WEBHOOK_PROCESSOR_REQUIRED');
  } catch (error) { return accessFailure(error); }
}
