import { effectivePermissions, type Authority } from '../access-control/policy';
import { isPermissionKey, type PermissionKey } from '../access-control/registry';
import { agencyKey } from '../central-dashboard/data';
import { AccessError } from '../security/access';
import { isUuid } from '../security/policy';
import { staffRoles, type AgencyStaffDetail, type AgencyStaffGrant, type AgencyInvitation } from './contract';
import { allowedKeys, denied, invalid, keysOnly, object, positiveId, revision, safeText, staffRole, unavailable } from './data';

const timestamp=(v:unknown):v is string=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}T/.test(v)&&Number.isFinite(Date.parse(v));
const uniqueKeys=(v:unknown):v is PermissionKey[]=>Array.isArray(v)&&v.every(isPermissionKey)&&new Set(v).size===v.length;
const grantState=(v:unknown):v is AgencyStaffGrant['state']=>v==='active'||v==='suspended'||v==='revoked'||v==='expired';
const inviteState=(v:unknown):v is AgencyInvitation['state']=>v==='pending'||v==='accepted'||v==='declined'||v==='fulfilled'||v==='expired';

export function staffQuery(p:URLSearchParams) {
  const agency=p.get('agency'),id=p.get('id');
  if(p.size!==2||!agencyKey(agency)||!positiveId(id))return invalid();
  return {agency,id};
}
export function staffInvitation(body:Record<string,unknown>) {
  if(!keysOnly(body,['agency','id','role','expected','confirmed'])||!agencyKey(body.agency)||!positiveId(body.id)||
     !staffRole(body.role)||!revision(body.expected)||body.confirmed!==true)return invalid();
  return {agency:body.agency,id:body.id,role:body.role,expected:body.expected};
}
export function staffAccess(body:Record<string,unknown>) {
  const {state,permissions,...base}=body;
  const input=staffInvitation(base);
  if((state!=='active'&&state!=='revoked'&&state!=='suspended')||!allowedKeys(permissions,input.role)||
     (state!=='active'&&permissions.length>0))return invalid();
  return {...input,state,permissions};
}

export function staffDetail(raw:unknown,agency:string,id:string,authority:Authority):AgencyStaffDetail {
  if(authority.role!=='agency_admin'||authority.platformMaster||authority.agencyId!==agency)return denied();
  const keys=effectivePermissions(authority);
  if(!keys.includes('staff.view'))return denied();
  if(!object(raw)||raw.agencyId!==agency||!(raw.staffId===id||(Number.isSafeInteger(raw.staffId)&&String(raw.staffId)===id))||!safeText(raw.label,200)||typeof raw.manageable!=='boolean'||
     !revision(raw.revision)||typeof raw.canAssign!=='boolean'||typeof raw.canRevoke!=='boolean'||!object(raw.assignable)||
     !Array.isArray(raw.grants)||!Array.isArray(raw.invitations)||raw.grants.length>staffRoles.length)return unavailable();
  const canAssign=raw.manageable&&raw.canAssign&&keys.includes('staff.access.assign');
  const canRevoke=raw.manageable&&raw.canRevoke&&keys.includes('staff.access.revoke');
  const assignable:AgencyStaffDetail['assignable']={};
  for(const [role,values] of Object.entries(raw.assignable)) {
    if(!staffRole(role)||!allowedKeys(values,role))return unavailable();
    if(canAssign)assignable[role]=values.filter(key=>keys.includes(key));
  }
  const grants=raw.grants.map((r):AgencyStaffGrant=>{
    if(!object(r)||!staffRole(r.role)||!grantState(r.state)||!uniqueKeys(r.permissions)||!allowedKeys(r.effectivePermissions,r.role)||
       r.effectivePermissions.some(k=>!(r.permissions as PermissionKey[]).includes(k))||(r.expiresAt!==null&&!timestamp(r.expiresAt)))return unavailable();
    return {role:r.role,state:r.state,permissions:r.permissions,effectivePermissions:r.effectivePermissions,expiresAt:r.expiresAt};
  });
  const invitations=raw.invitations.map((r):AgencyInvitation=>{
    if(!object(r)||!isUuid(r.id)||!staffRole(r.role)||!inviteState(r.state)||!timestamp(r.createdAt)||typeof r.issuedByMe!=='boolean'||typeof r.canFulfill!=='boolean')return unavailable();
    return {id:r.id,role:r.role,state:r.state,createdAt:r.createdAt,issuedByMe:r.issuedByMe,canFulfill:canAssign&&r.issuedByMe&&r.state==='accepted'&&r.canFulfill};
  });
  if(new Set(grants.map(g=>g.role)).size!==grants.length||new Set(invitations.map(i=>i.id)).size!==invitations.length||
     (!raw.manageable&&(grants.length||invitations.length)))return unavailable();
  return {agencyId:agency,staffId:id,label:raw.label,manageable:raw.manageable,revision:raw.revision,grants,invitations,
    assignable,canAssign,canRevoke,canInvite:canAssign};
}
export function staffResult(raw:unknown) {
  if(!object(raw)||typeof raw.ok!=='boolean'||typeof raw.code!=='string')return unavailable();
  if(raw.ok===true&&raw.code==='OK')return {ok:true,code:'OK'};
  if(raw.ok!==false)return unavailable();
  if(raw.code==='AUTH_REQUIRED')throw new AccessError(401,'SIGN_IN_REQUIRED');
  if(raw.code==='FORBIDDEN')return denied();
  if(['STALE_VERSION','INVITATION_REQUIRED','INVITATION_PENDING','ALREADY_ACTIVE','ROLE_INACTIVE'].includes(raw.code))
    throw new AccessError(409,raw.code);
  if(raw.code==='INVALID_GRANT'||raw.code==='CONFIRMATION_REQUIRED')return invalid();
  return unavailable();
}
