import 'server-only';
import {AccessError,requirePermission} from './access';
import {normalizeManagementRole} from './management-access';

export async function requireManagementWorkspace() {
  const actor=await requirePermission('portal.management');
  const {supabase,user,organizationId}=actor;
  const {data:mapping,error}=await supabase.from('app_memberships')
    .select('legacy_table,legacy_id').eq('user_id',user.id)
    .eq('organization_id',organizationId).eq('portal','management').eq('active',true).maybeSingle();
  if(error)throw new AccessError(503,'ACCESS_MAPPING_NOT_READY');
  if(mapping?.legacy_table!=='staff_list'||!mapping.legacy_id)throw new AccessError(403,'ACCESS_DENIED');
  const {data:staff,error:staffError}=await supabase.from('staff_list').select('role').eq('id',mapping.legacy_id).maybeSingle();
  if(staffError)throw new AccessError(503,'PROFILE_UNAVAILABLE');
  const role=normalizeManagementRole(staff?.role);
  if(!role)throw new AccessError(403,'ACCESS_DENIED');
  return {...actor,role};
}

export async function requireManagementWorkspaceRole() {
  return (await requireManagementWorkspace()).role;
}
