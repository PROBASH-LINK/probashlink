import { effectivePermissions, type Authority } from '../access-control/policy';
import { isPermissionKey, rolePermissionCeilings, type PermissionKey } from '../access-control/registry';
import { agencyKey, pageSize, projectWorkspace } from '../central-dashboard/data';
import { AccessError } from '../security/access';
import { agencyResources, agencySectionPermissions, agencyViews, resourcesFor, staffRoles, type AgencySection, type AgencyView, type AgencyWorkspace, type StaffRole } from './contract';

export const invalid = ():never => {throw new AccessError(400,'INVALID_AGENCY_QUERY');};
export const denied = ():never => {throw new AccessError(403,'AGENCY_ACCESS_DENIED');};
export const unavailable = ():never => {throw new AccessError(503,'AGENCY_SOURCE_UNAVAILABLE');};
export const object = (value:unknown):value is Record<string,unknown> => !!value && typeof value==='object' && !Array.isArray(value);
export const positiveId = (value:unknown):value is string => typeof value==='string' && /^[1-9]\d{0,18}$/.test(value) && BigInt(value)<=9223372036854775807n;
export const safeText = (value:unknown,max:number):value is string => typeof value==='string' && value.length>0 && value.length<=max && !/[\u0000-\u001f\u007f]/.test(value);
export const revision = (value:unknown):value is string => typeof value==='string' && /^[0-9a-f]{64}$/.test(value);
export const staffRole = (value:unknown):value is StaffRole => staffRoles.some(role=>role===value);
export const keysOnly = (value:Record<string,unknown>,fields:string[]) => Object.keys(value).length===fields.length && fields.every(key=>Object.hasOwn(value,key));
export const allowedKeys = (value:unknown,role:StaffRole):value is PermissionKey[] => Array.isArray(value) && new Set(value).size===value.length &&
  value.every(key=>isPermissionKey(key)&&rolePermissionCeilings[role].includes(key));

export function agencyRpcError(code:string|undefined,message?:string):never {
  if(code==='28000')throw new AccessError(401,'SIGN_IN_REQUIRED');
  if(code==='42501'||code==='P0002')return denied();
  if(code==='22023')return invalid();
  if(code==='40001'||code==='23505'||message==='STALE_VERSION')throw new AccessError(409,'AGENCY_RECORD_CHANGED');
  if(code==='55000')throw new AccessError(409,'AGENCY_WORKFLOW_PAUSED');
  if(code==='PGRST202'||code==='42883')throw new AccessError(503,'AGENCY_DASHBOARD_NOT_INSTALLED');
  return unavailable();
}

export function agencyQuery(params:URLSearchParams) {
  const agency=params.get('agency'), selected=params.get('view'), resource=params.get('resource');
  const q=(params.get('q')??'').trim(), filter=(params.get('status')??'').trim(), page=params.get('page')??'0';
  if ([...params.keys()].some(key=>!['agency','view','resource','q','status','page'].includes(key)||params.getAll(key).length!==1) ||
      !agencyKey(agency) || !agencyViews.some(view=>view===selected) || !/^(0|[1-9]\d{0,3})$/.test(page) || Number(page)*pageSize>100000 ||
      (q&&!safeText(q,80)) || (filter&&!safeText(filter,40)))return invalid();
  const view=selected as AgencyView, offered:readonly string[]=agencyResources[view];
  if ((resource!==null && !offered.includes(resource)) || (['overview','reports'].includes(view) && (q || (filter&&filter!=='all') || page!=='0')))return invalid();
  return {agency,view,resource,query:q,status:filter==='all'?'':filter,page:Number(page),compare:view==='reports'};
}
export type AgencyQuery = ReturnType<typeof agencyQuery>;
export function agencySection(input:AgencyQuery,authority:Authority) {
  if (authority.role!=='agency_admin'||authority.platformMaster||authority.agencyId!==input.agency)return denied();
  const permissions=effectivePermissions(authority);
  const resources=resourcesFor(input.view,permissions);
  const section=resources.find(key=>!input.resource||key===input.resource)??denied();
  if(section==='interviews' && !permissions.includes('passport.view') && (input.query || input.status || input.page))return denied();
  return section;
}
export function agencyWorkspace(raw:unknown,input:AgencyQuery,section:AgencySection,authority:Authority,writes:boolean):AgencyWorkspace {
  const page=projectWorkspace(raw,input,section,authority,writes,{...agencySectionPermissions,pendingInvitations:'staff.access.assign',pendingStaffApprovals:'staff.access.assign'});
  if(!effectivePermissions(authority).includes('staff.view') && page.metrics.some(m=>['pendingInvitations','pendingStaffApprovals'].includes(m.key) && m.value!==null))return unavailable();
  if(section!=='interviews')return page;
  if(!effectivePermissions(authority).includes('passport.view') && (page.state!=='unavailable'||page.total!==null))return unavailable();
  const rows=page.rows.map(row=>{
    if(!positiveId(row.id)||!['scheduled','selected','not_selected','cancelled','other'].includes(row.status)||
       !row.detail||!/^\d{4}-\d{2}-\d{2}$/.test(row.detail))return unavailable();
    const day=new Date(row.detail+'T00:00:00Z');
    if(!Number.isFinite(day.getTime())||day.toISOString().slice(0,10)!==row.detail)return unavailable();
    return {id:row.id,label:'ইন্টারভিউ #'+row.id,status:row.status,detail:row.detail};
  });
  return {...page,rows};
}
