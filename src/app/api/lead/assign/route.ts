import { createClient } from '@supabase/supabase-js';
import { requirePermission, AccessError, accessFailure } from '@/lib/security/access';
import { authConfiguration } from '@/lib/security/auth-config';
import { ownerPilotEmail, ownerPilotOrigin } from '@/lib/security/owner-pilot';
import { privateHeaders, readJson } from '@/lib/security/http';

export async function POST(request: Request) {
  try {
    const input = await readJson(request);
    const actor = await requirePermission('portal.management', request);
    const config = await authConfiguration();
    if (config.url !== ownerPilotOrigin || actor.membership.portal !== 'management' || actor.user.email?.toLowerCase() !== ownerPilotEmail || !actor.user.email_confirmed_at) throw new AccessError(403, 'ASSIGNMENT_OWNER_REQUIRED');
    const { data: mapping, error: mappingError } = await actor.supabase.from('app_memberships').select('legacy_table,legacy_id')
      .eq('user_id', actor.user.id).eq('organization_id', actor.organizationId).maybeSingle();
    if (mappingError || mapping?.legacy_table !== 'staff_list' || String(mapping.legacy_id) !== '7') throw new AccessError(403, 'ASSIGNMENT_OWNER_REQUIRED');
    const { data: { session } } = await actor.supabase.auth.getSession();
    if (!session || session.user.id !== actor.user.id) throw new AccessError(401, 'SIGN_IN_REQUIRED');
    const db = createClient(config.url, config.key, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      global: { headers: { Authorization: `Bearer ${session.access_token}` }, fetch: (target, init) => {
        const url = new URL(target instanceof Request ? target.url : String(target));
        if (url.origin !== ownerPilotOrigin || url.pathname !== '/rest/v1/rpc/app_owner_assign_live_lead' || url.search || url.username || url.password || init?.method !== 'POST') throw new AccessError(403, 'ASSIGNMENT_ACTION_DENIED');
        return fetch(target, { ...init, cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(20000) });
      } },
    });
    const { data, error } = await db.rpc('app_owner_assign_live_lead', { p_organization_id: actor.organizationId, p_input: input });
    if (error) throw new AccessError(error.code === '42501' ? 403 : 409, ['STAFF_WHATSAPP_MISSING','ASSIGNEE_NOT_AVAILABLE','LEAD_ALREADY_ASSIGNED','INVALID_LEAD_PHONE'].includes(error.message) ? error.message : 'ASSIGNMENT_NOT_SAVED');
    if (!data?.success) throw new AccessError(503, 'ASSIGNMENT_NOT_SAVED');
    return Response.json(data, { headers: privateHeaders });
  } catch (error) { return accessFailure(error); }
}
