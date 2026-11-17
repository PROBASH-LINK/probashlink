import { timingSafeEqual, createHmac } from 'node:crypto';

export function equalSecret(actual: string | null, expected: string | undefined): boolean {
  if (!actual || !expected || expected.length < 32) return false;
  const a=Buffer.from(actual); const b=Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a,b);
}

export function validCron(request: Request, secret: string | undefined): boolean {
  if (!secret || secret.length < 32) return false;
  return equalSecret(request.headers.get('authorization'), `Bearer ${secret}`);
}

export function validMetaSignature(raw: Uint8Array, signature: string | null, secret: string | undefined): boolean {
  if (!secret || !signature || !/^sha256=[a-f0-9]{64}$/.test(signature)) return false;
  const expected = `sha256=${createHmac('sha256',secret).update(raw).digest('hex')}`;
  return equalSecret(signature,expected);
}
