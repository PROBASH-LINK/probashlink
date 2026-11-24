import 'server-only';
import {AccessError, requirePermission} from './access';
import {verifiedMasterAccess} from './master-access';
import {readAccessChoices, selectAuthority} from '@/lib/access-control/server';

export async function requireMasterOwner(request?: Request) {
  const actor = await requirePermission('portal.management', request);
  // Legacy operations still require their verified organization/staff binding as well as current platform authority.
  selectAuthority(await readAccessChoices(actor.supabase, actor.user.id), 'master_admin', null);
  const {data: mapping, error} = await actor.supabase.from('app_memberships')
    .select('legacy_table,legacy_id,verified_at').eq('user_id', actor.user.id)
    .eq('organization_id', actor.organizationId).eq('active', true).maybeSingle();
  if (error) throw new AccessError(503, 'ACCESS_MAPPING_NOT_READY');
  if (!await verifiedMasterAccess(actor.supabase,actor.user.id,actor.organizationId,mapping)) throw new AccessError(403, 'MASTER_ACCESS_DENIED');
  return {...actor,masterStaffId:String(mapping?.legacy_id)};
}
