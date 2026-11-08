import 'server-only';
import { createClient } from '@supabase/supabase-js';
import { AccessError, requirePermission } from '@/lib/security/access';
import { authConfiguration } from '@/lib/security/auth-config';
import { ownerPilotEmail, ownerPilotOrigin } from '@/lib/security/owner-pilot';

/** These legacy AI tables are global. Limit them to the existing verified owner,
 * not every management member or an unrelated organization administrator. */
export async function requireAiOwner(request?: Request) {
  const actor = await requirePermission('portal.management', request);
  const config = await authConfiguration();
  if (config.url !== ownerPilotOrigin || actor.membership.portal !== 'management' || actor.user.email?.toLowerCase() !== ownerPilotEmail || !actor.user.email_confirmed_at) throw new AccessError(403, 'AI_OWNER_REQUIRED');
  const { data: mapping, error } = await actor.supabase.from('app_memberships').select('legacy_table,legacy_id')
    .eq('user_id', actor.user.id).eq('organization_id', actor.organizationId).maybeSingle();
  if (error || mapping?.legacy_table !== 'staff_list' || String(mapping.legacy_id) !== '7') throw new AccessError(403, 'AI_OWNER_REQUIRED');
  const { data: profile } = await actor.supabase.from('staff_list').select('id,role').eq('id', 7).maybeSingle();
  if (profile?.role !== 'Admin') throw new AccessError(403, 'AI_OWNER_REQUIRED');
  const { data: { session } } = await actor.supabase.auth.getSession();
  if (!session || session.user.id !== actor.user.id) throw new AccessError(401, 'SIGN_IN_REQUIRED');
  // A separate request-scoped client is restricted to six inspected AI tables.
  // Existing business preview transport and its write block remain unchanged.
  const allowed = new Set(['ai_jobs', 'ai_faqs', 'ai_company_info', 'ai_instructions', 'ai_bad_words', 'ai_settings']);
  const db = createClient(config.url, config.key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }, global: {
    headers: { Authorization: `Bearer ${session.access_token}` },
    fetch: (input, init) => {
      const url = new URL(input instanceof Request ? input.url : String(input));
      if (url.origin !== ownerPilotOrigin || url.username || url.password || !allowed.has(url.pathname.replace('/rest/v1/', '')) || !url.pathname.startsWith('/rest/v1/')) throw new AccessError(403, 'AI_TABLE_DENIED');
      return fetch(input, { ...init, cache: 'no-store', redirect: 'error', credentials: 'omit', signal: AbortSignal.timeout(20_000) });
    },
  } });
  async function channel(action: string, values: Record<string, unknown> = {}) {
    const response = await fetch(`${ownerPilotOrigin}/functions/v1/ai-channel/admin`, { method: 'POST', headers: { apikey: config.key, Authorization: `Bearer ${session!.access_token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ ...values, action }), cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(action === 'drain' ? 55_000 : 40_000) });
    const data = await response.json();
    if (!response.ok) throw new AccessError(response.status, ['AI_OWNER_REQUIRED','SIGN_IN_REQUIRED','CHANNEL_NOT_READY','INVALID_CHANNEL','PROVIDER_REJECTED','APP_SECRET_MISMATCH','FACEBOOK_PERMISSIONS_REQUIRED','WABA_ID_REQUIRED','WHATSAPP_SETUP_CREDENTIALS_REQUIRED','SUBSCRIPTION_READBACK_FAILED','RESPONSE_WINDOW_CLOSED','CONVERSATION_NOT_FOUND','CHANNEL_NOT_BOUND','IDEMPOTENCY_CONFLICT','SEND_NEEDS_REVIEW'].includes(data.error) ? data.error : 'AI_CHANNEL_UNAVAILABLE');
    return data;
  }
  async function fallbackPause(conversationId: string, expectedPaused: boolean, paused: boolean, requestId: string) {
    const { data, error } = await actor.supabase.rpc('app_chat_fallback_pause', {
      p_conversation: conversationId, p_expected_paused: expectedPaused, p_paused: paused, p_request: requestId,
    });
    if (error) throw new AccessError(409, 'COMMAND_NOT_SAVED');
    return data;
  }
  async function readBusinessKnowledge() {
    const { data, error } = await actor.supabase.rpc('app_agent_business_knowledge', { p_scope: 'alislah', p_operation: 'context' });
    if (error || data?.scope !== 'alislah') throw new AccessError(503, 'AI_KNOWLEDGE_UNAVAILABLE');
    return data.shared_business_knowledge as unknown;
  }
  return { db, channel, fallbackPause, readBusinessKnowledge, userId: actor.user.id, preview: config.preview };
}
export type AiContext = Awaited<ReturnType<typeof requireAiOwner>>;
