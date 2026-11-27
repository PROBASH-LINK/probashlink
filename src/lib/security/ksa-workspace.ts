import 'server-only';
import {AccessError,requirePermission} from './access';
import {authConfiguration} from './auth-config';

export type KsaWorkspaceProfile={id:string|number;name?:string;role?:string;organizationId:string};

export async function requireKsaWorkspace(request?:Request) {
 const actor=await requirePermission('portal.ksa',request);
 if(actor.membership.portal!=='ksa'||(await authConfiguration()).preview)throw new AccessError(403,'ACCESS_DENIED');
 const {supabase,user,organizationId}=actor;
 const {data:mapping,error}=await supabase.from('app_memberships').select('legacy_table,legacy_id')
  .eq('user_id',user.id).eq('organization_id',organizationId).eq('portal','ksa').eq('active',true).maybeSingle();
 if(error)throw new AccessError(503,'ACCESS_MAPPING_NOT_READY');
 if(mapping?.legacy_table!=='ksa_branch_staff_list'||!mapping.legacy_id)throw new AccessError(403,'ACCESS_MAPPING_REQUIRED');
 const {data:record,error:profileError}=await supabase.from('ksa_branch_staff_list').select('id,name,role,status').eq('id',mapping.legacy_id).maybeSingle();
 if(profileError)throw new AccessError(503,'PROFILE_UNAVAILABLE');
 if(!record)throw new AccessError(403,'LEGACY_IDENTITY_UNAVAILABLE');
 if(record.status&&!['Active','Approved','active','approved'].includes(record.status))throw new AccessError(403,'ACCOUNT_INACTIVE');
 const profile:KsaWorkspaceProfile={id:record.id,name:record.name,role:record.role,organizationId};
 return {...actor,profile};
}
