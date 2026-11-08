import { createClient } from '@supabase/supabase-js';
import { requirePermission, AccessError, accessFailure } from '@/lib/security/access';
import { authConfiguration } from '@/lib/security/auth-config';
import { ownerPilotOrigin } from '@/lib/security/owner-pilot';
import { privateHeaders, readJson, recordId } from '@/lib/security/http';

export async function POST(request: Request) {
  try {
    const input = await readJson(request);
    recordId(input.lead_id);
    if (!['feedback', 'edit', 'acknowledge'].includes(String(input.action))) throw new AccessError(400, 'INVALID_ACTION');
    const actor = await requirePermission('portal.management', request);
    const config = await authConfiguration();
    if(config.preview)throw new AccessError(403,'PREVIEW_READ_ONLY');
    if(config.url!==ownerPilotOrigin||actor.membership.portal!=='management')throw new AccessError(403,'ACCESS_DENIED');
    const { data: { session } } = await actor.supabase.auth.getSession();
    if (!session || session.user.id !== actor.user.id) throw new AccessError(401, 'SIGN_IN_REQUIRED');
    const db = createClient(config.url, config.key, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      global: { headers: { Authorization: `Bearer ${session.access_token}` }, fetch: (target, init) => {
        const url = new URL(target instanceof Request ? target.url : String(target));
        if (url.origin !== ownerPilotOrigin || url.pathname !== '/rest/v1/rpc/app_owner_followup' || url.search || url.username || url.password || init?.method !== 'POST') throw new AccessError(403, 'FOLLOWUP_ACTION_DENIED');
        return fetch(target, { ...init, cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(20000) });
      } },
    });
    const { data, error } = await db.rpc('app_owner_followup', { p_organization_id: actor.organizationId, p_input: input });
    if (error) throw new AccessError(error.code === '42501' ? 403 : 409, error.message === 'FOLLOWUP_CHANGED' ? 'FOLLOWUP_CHANGED' : 'FOLLOWUP_NOT_SAVED');
    if (!data?.success) throw new AccessError(503, 'FOLLOWUP_NOT_SAVED');
    return Response.json(data, { headers: privateHeaders });
  } catch (error) { return accessFailure(error); }
}
