type Args = Record<string, unknown>;
type Rpc = (name: string, args: Args) => Promise<unknown>;

/** Callers supply only normalized events after checking the signed raw body and receiver binding. */
export async function recordSignedEvent(rpc: Rpc, channel: 'whatsapp' | 'messenger',
  kind: 'message' | 'receipt' | 'identity_hold', args: Args) {
  const result = await rpc('app_marketplace_accept_signed_event', {
    p_channel: channel, p_kind: kind, p_args: args,
  });
  if (result !== 'central' && result !== 'legacy_saved' && result !== 'pending' && result !== 'review') {
    throw Error('SIGNED_EVENT_NOT_PERSISTED');
  }
  return result;
}

/** The verified source uses the same sha256 digest when it issues the single-use challenge. */
export async function contactDigest(token: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}
