import { AccessError } from './access';
import { isUuid } from './policy';

export const privateHeaders = {
  'Cache-Control': 'private, no-store, max-age=0',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  Vary: 'Cookie, x-organization-id',
};

export async function readBody(request: Pick<Request,'headers'|'body'>, maxBytes = 32_768): Promise<Uint8Array<ArrayBuffer>> {
  const declared = request.headers.get('content-length');
  if (declared && Number(declared) > maxBytes) throw new AccessError(413, 'REQUEST_TOO_LARGE');
  if (!request.body) return new Uint8Array();
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > maxBytes) { await reader.cancel(); throw new AccessError(413, 'REQUEST_TOO_LARGE'); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const result = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { result.set(chunk, offset); offset += chunk.length; }
  return result;
}

export async function readJson(request: Request, maxBytes = 32_768): Promise<Record<string, unknown>> {
  if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') throw new AccessError(415, 'JSON_REQUIRED');
  try {
    const parsed: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(await readBody(request, maxBytes)));
    if (!parsed || Array.isArray(parsed) || typeof parsed !== 'object') throw Error();
    return parsed as Record<string, unknown>;
  } catch (error) {
    if (error instanceof AccessError) throw error;
    throw new AccessError(400, 'INVALID_JSON');
  }
}

export function textField(value: unknown, max: number, required = true): string {
  if (typeof value !== 'string' || value.length > max || /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(value)) throw new AccessError(400, 'INVALID_INPUT');
  const result = value.trim();
  if (required && !result) throw new AccessError(400, 'INVALID_INPUT');
  return result;
}

export function recordId(value: unknown): string {
  const result = typeof value === 'number' && Number.isSafeInteger(value) ? String(value) : value;
  if (typeof result !== 'string' || (!/^[1-9]\d{0,17}$/.test(result) && !isUuid(result))) throw new AccessError(400, 'INVALID_RECORD');
  return result;
}
