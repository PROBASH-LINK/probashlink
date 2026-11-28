import 'server-only';
import {AccessError} from './access';
import {requireMasterOwner} from './master-owner';
import {isUuid} from './policy';

/**
 * Founder authorization is separate from ordinary delegated Master grants.
 * No existing management role, staff ID, company-owner role or browser label
 * automatically becomes a Grand Master. Trust only the one or two exact Auth
 * UUIDs in the server setting, and continue requiring verified Master access.
 */
export function isConfiguredGrandMaster(userId:string){
  const configured=process.env.PROBASHLINK_GRAND_MASTER_USER_ID?.split(',').map(id=>id.trim());
  if(!isUuid(userId)||!configured||configured.length>2||!configured.every(isUuid))return false;
  const ids=new Set(configured.map(id=>id.toLowerCase()));
  return ids.size===configured.length&&ids.has(userId.toLowerCase());
}

export async function requireGrandMasterOwner(request?:Request){
  const actor=await requireMasterOwner(request);
  if(!isConfiguredGrandMaster(actor.user.id))throw new AccessError(403,'GRAND_MASTER_ACCESS_DENIED');
  const {data,error}=await actor.supabase.rpc('app_dashboard_founder_access',{p_org:actor.organizationId});
  if(error)throw new AccessError(503,'FOUNDER_ACCESS_NOT_READY');
  if(data!==true)throw new AccessError(403,'GRAND_MASTER_ACCESS_DENIED');
  return actor;
}
