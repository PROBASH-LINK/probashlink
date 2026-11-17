import 'server-only';
import type {SupabaseClient} from '@supabase/supabase-js';
import {AccessError} from './access';
import {isMasterOwner, isVerifiedManagementAdmin} from './master-owner-policy';

type Mapping={legacy_table?:unknown;legacy_id?:unknown;verified_at?:unknown};
/** The original owner stays supported; every additional Master needs a fresh DB grant check. */
export async function verifiedMasterAccess(client:SupabaseClient,userId:string,organizationId:string,mapping:Mapping|null){
 if(mapping?.legacy_table!=='staff_list'||!mapping.verified_at||!/^[1-9]\d*$/.test(String(mapping.legacy_id)))return false;
 const {data:staff,error}=await client.from('staff_list').select('id,role').eq('id',String(mapping.legacy_id)).maybeSingle();
 if(error)throw new AccessError(503,'ACCESS_MAPPING_NOT_READY');
 if(!isVerifiedManagementAdmin(mapping,staff))return false;
 if(isMasterOwner(mapping,staff))return true;
 // No email, display-name, browser-role, company-owner or staff-ID alias grants Master access.
 const {data:grant,error:grantError}=await client.rpc('app_master_access',{p_organization_id:organizationId});
 if(grantError){
  // Before the migration exists, ordinary Company Admin sign-in still works.
  if(grantError.code==='PGRST202')return false;
  throw new AccessError(grantError.code==='42501'?403:503,grantError.code==='42501'?'MASTER_ACCESS_DENIED':'MASTER_ACCESS_NOT_READY');
 }
 return Boolean(grant&&grant.master===true&&grant.userId===userId&&grant.organizationId===organizationId&&String(grant.staffId)===String(mapping.legacy_id));
}
