import 'server-only';
import { createHash, createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { AccessError } from '@/lib/security/access';
import { parseCommandAction } from './command-action';
import type { CommandAction, CommandApproval } from './command-types';

const lifetimeMs = 15 * 60_000;
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const invalid = () => new AccessError(403, 'INVALID_COMMAND_ACTION');
function signingKey(providerKey: string) {
  if (typeof providerKey !== 'string' || providerKey.length < 16) throw new AccessError(409, 'AI_KEY_REQUIRED');
  // Domain-separated use of the existing server credential avoids another stored
  // secret. Credential rotation deliberately invalidates outstanding approvals.
  return createHmac('sha256', providerKey).update('alislah:owner-command-approval:v1').digest();
}
const actionHash = (action: CommandAction) => createHash('sha256').update(JSON.stringify(parseCommandAction(action))).digest('hex');
export function issueCommandApproval(action: CommandAction, ownerId: string, providerKey: string, now = new Date()): CommandApproval {
  const issuedAt = now.getTime();
  const requestId = randomUUID();
  const expiresAt = issuedAt + lifetimeMs;
  const payload = Buffer.from(JSON.stringify({ version: 1, ownerId, actionHash: actionHash(action), requestId, issuedAt, expiresAt })).toString('base64url');
  const signature = createHmac('sha256', signingKey(providerKey)).update(payload).digest('base64url');
  return { token: `${payload}.${signature}`, requestId, expiresAt: new Date(expiresAt).toISOString() };
}
/** Verify before business-record reads or action dispatch. The full normalized
 * action and idempotency key must be exactly the owner's issued review draft. */
export function verifyCommandApproval(token: unknown, requestId: unknown, action: CommandAction, ownerId: string, providerKey: string, now = new Date()) {
  if (typeof token !== 'string' || token.length > 1500 || typeof requestId !== 'string' || !uuid.test(requestId)) throw invalid();
  const parts = token.split('.');
  if (parts.length !== 2 || !/^[A-Za-z0-9_-]+$/.test(parts[0]) || !/^[A-Za-z0-9_-]{43}$/.test(parts[1])) throw invalid();
  const signature = Buffer.from(parts[1], 'base64url');
  const expected = createHmac('sha256', signingKey(providerKey)).update(parts[0]).digest();
  if (signature.length !== expected.length || !timingSafeEqual(signature, expected)) throw invalid();
  let payload: Record<string, unknown>;
  try {
    const decoded = Buffer.from(parts[0], 'base64url');
    if (decoded.toString('base64url') !== parts[0]) throw invalid();
    payload = JSON.parse(decoded.toString('utf8'));
  } catch { throw invalid(); }
  const fields = ['version', 'ownerId', 'actionHash', 'requestId', 'issuedAt', 'expiresAt'];
  if (!payload || typeof payload !== 'object' || Array.isArray(payload) || Object.keys(payload).length !== fields.length || Object.keys(payload).some(key => !fields.includes(key)) || payload.version !== 1 || payload.ownerId !== ownerId || payload.requestId !== requestId || payload.actionHash !== actionHash(action)) throw invalid();
  if (typeof payload.issuedAt !== 'number' || typeof payload.expiresAt !== 'number' || !Number.isSafeInteger(payload.issuedAt) || !Number.isSafeInteger(payload.expiresAt) || payload.expiresAt - payload.issuedAt !== lifetimeMs || payload.issuedAt > now.getTime() + 30_000 || payload.expiresAt <= now.getTime()) throw new AccessError(409, 'INVALID_COMMAND_ACTION');
}
