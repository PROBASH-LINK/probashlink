import { createHmac, timingSafeEqual } from 'node:crypto';

/** Supabase HTTP Auth hooks use Standard Webhooks v1, signing the raw body. */
export function validAuthHook(raw: Uint8Array, headers: Headers, secret: string | undefined, now = Date.now()) {
  const id = headers.get('webhook-id') || '', timestamp = headers.get('webhook-timestamp') || '';
  const signatures = headers.get('webhook-signature') || '';
  if (!secret || !/^[a-z0-9_-]{1,200}$/i.test(id) || !/^\d{10}$/.test(timestamp) || signatures.length > 2048) return false;
  if (Math.abs(now / 1000 - Number(timestamp)) > 300) return false;
  const encoded = secret.replace(/^(?:v1,)?whsec_/, '');
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) return false;
  const key = Buffer.from(encoded, 'base64');
  if (key.length < 32) return false;
  const expected = createHmac('sha256', key).update(`${id}.${timestamp}.`).update(raw).digest();
  return signatures.split(' ').some(signature => {
    if (!/^v1,[A-Za-z0-9+/]{43}=$/.test(signature)) return false;
    const supplied = Buffer.from(signature.slice(3), 'base64');
    return supplied.length === expected.length && timingSafeEqual(supplied, expected);
  });
}
