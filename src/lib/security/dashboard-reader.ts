import 'server-only';
import { authConfiguration } from './auth-config';
import {workspaceReadOrigin} from './workspace-origin';
import { AccessError, requirePermission } from './access';
import { previewReadHeaders, previewReadQuery } from './preview-data-policy';
import { scopeDashboardQuery } from './dashboard-scope';

/** Dashboard-only reader: derive scope from verified membership, never browser role. */
export async function createDashboardReader(request: Request) {
  const config = await authConfiguration();
  if (!workspaceReadOrigin(request, process.env.APP_ORIGIN)) throw new AccessError(403, 'INVALID_ORIGIN');
  const actor = await requirePermission('portal.management', request);
  const { data: mapping, error: mappingError } = await actor.supabase.from('app_memberships')
    .select('legacy_table,legacy_id,verified_at').eq('user_id', actor.user.id).eq('organization_id', actor.organizationId).maybeSingle();
  if (mappingError || mapping?.legacy_table !== 'staff_list' || !mapping.verified_at || actor.membership.portal !== 'management') throw new AccessError(403, 'ACCESS_DENIED');
  const { data: staff, error: staffError } = await actor.supabase.from('staff_list')
    .select('id,username,name,role').eq('id', mapping.legacy_id).single();
  if (staffError || !staff || !['Admin','HR','Staff','Operations'].includes(staff.role) || !staff.username) throw new AccessError(403, 'ACCESS_DENIED');
  const { data: { session }, error } = await actor.supabase.auth.getSession();
  if (error || !session || session.user.id !== actor.user.id) throw new AccessError(401, 'SIGN_IN_REQUIRED');
  return async (table: string, parameters: URLSearchParams, sourceHeaders = new Headers(), method: 'GET' | 'HEAD' = 'GET') => {
    const query = scopeDashboardQuery(table, previewReadQuery(table, parameters), staff);
    const headers = previewReadHeaders(sourceHeaders);
    headers.set('apikey', config.key);
    headers.set('Authorization', `Bearer ${session.access_token}`);
    const response = await fetch(`${config.url}/rest/v1/${table}?${query}`, {
      method, headers, signal: AbortSignal.any([request.signal,AbortSignal.timeout(20_000)]), cache: 'no-store', redirect: 'error', credentials: 'omit',
    });
    if (!response.ok) throw new AccessError(response.status === 401 ? 401 : 503, 'OVERVIEW_DATA_UNAVAILABLE');
    return response;
  };
}
