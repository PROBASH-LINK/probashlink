import 'server-only';
import {AccessError, requirePermission} from './access';
import {isMasterOwner} from './master-owner-policy';

export async function requireMasterOwner(request?: Request) {
  const actor = await requirePermission('portal.management', request);
  const {data: mapping, error} = await actor.supabase.from('app_memberships')
    .select('legacy_table,legacy_id,verified_at').eq('user_id', actor.user.id)
    .eq('organization_id', actor.organizationId).eq('active', true).maybeSingle();
  if (error) throw new AccessError(503, 'ACCESS_MAPPING_NOT_READY');
  if (mapping?.legacy_table !== 'staff_list' || String(mapping.legacy_id) !== '7') throw new AccessError(403, 'MASTER_ACCESS_DENIED');
  const {data: staff, error: staffError} = await actor.supabase.from('staff_list').select('id,role').eq('id', 7).maybeSingle();
  if (staffError) throw new AccessError(503, 'ACCESS_MAPPING_NOT_READY');
  if (!isMasterOwner(mapping, staff)) throw new AccessError(403, 'MASTER_ACCESS_DENIED');
  return actor;
}
