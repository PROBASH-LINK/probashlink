import 'server-only';
import {AccessError} from './access';
import {requireMasterOwner} from './master-owner';
import {isUuid} from './policy';

/**
 * Founder authorization is separate from ordinary delegated Master grants.
 * No existing management role, staff ID, company-owner role or browser label
 * automatically becomes a Grand Master. The original authorized founder must
 * be explicitly bound to a verified Auth user ID by trusted server config.
 * A future database role/grant requires a separately approved migration.
 */
export function isConfiguredGrandMaster(userId:string){
  const configured=process.env.PROBASHLINK_GRAND_MASTER_USER_ID;
  return Boolean(isUuid(configured)&&configured===userId);
}

export async function requireGrandMasterOwner(request?:Request){
  const actor=await requireMasterOwner(request);
  if(!isConfiguredGrandMaster(actor.user.id))throw new AccessError(403,'GRAND_MASTER_ACCESS_DENIED');
  return actor;
}
