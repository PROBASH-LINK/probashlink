import {validSignature} from './protocol.ts';

export const MAHMUDA_PAGE_ID = '909961588871639';

// The shared n8n callback authenticates Meta first, then forwards only this
// Mahmuda Global entries to its own receiver. This does not send messages or
// run either company's AI queue. Its receiver retains durable deduplication.
export async function forwardMahmudaPage(
  raw: Uint8Array,
  signature: string | null,
  ingressSecret: string,
  body: unknown,
  base: string,
  service: string,
  transport: typeof fetch = fetch,
): Promise<boolean> {
  const envelope = body as {object?: unknown; entry?: {id?: unknown}[]};
  if (envelope?.object !== 'page' || !Array.isArray(envelope.entry)) return false;
  const entries = envelope.entry.filter(entry => entry?.id === MAHMUDA_PAGE_ID);
  if (!entries.length) return false;
  if (!await validSignature(raw, signature, ingressSecret)) throw Error('COMPANY_WEBHOOK_SIGNATURE_INVALID');

  const origin = new URL(base).origin;
  if (!['https://qxuxaymcsrjpzjserwzd.supabase.co', 'https://api.alislahint.com'].includes(origin)) {
    throw Error('COMPANY_WEBHOOK_ORIGIN_INVALID');
  }
  const configResponse = await transport(`${origin}/rest/v1/rpc/mahmuda_company_messenger_config`, {
    method: 'POST',
    headers: {apikey: service, Authorization: `Bearer ${service}`, 'Content-Type': 'application/json'},
    body: '{}', redirect: 'error', signal: AbortSignal.timeout(8000),
  });
  if (!configResponse.ok) throw Error('COMPANY_WEBHOOK_CONFIG_UNAVAILABLE');
  const config = await configResponse.json();
  if (config?.account !== MAHMUDA_PAGE_ID || config?.enabled !== true || typeof config?.secret !== 'string' || !config.secret) {
    throw Error('COMPANY_WEBHOOK_NOT_READY');
  }

  // Re-sign the filtered envelope with the existing company receiver's secret;
  // never broaden its accepted signatures or forward the service credential.
  const forwarded = JSON.stringify({object: 'page', entry: entries});
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(config.secret),
    {name: 'HMAC', hash: 'SHA-256'}, false, ['sign']);
  const digest = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(forwarded)));
  const forwardedSignature = `sha256=${Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join('')}`;
  const received = await transport(`${origin}/functions/v1/mahmuda-messenger`, {
    method: 'POST', headers: {'Content-Type': 'application/json', 'x-hub-signature-256': forwardedSignature},
    body: forwarded, redirect: 'error', signal: AbortSignal.timeout(12000),
  });
  if (!received.ok || (await received.json())?.received !== true) throw Error('COMPANY_WEBHOOK_INGEST_UNCONFIRMED');
  return true;
}




