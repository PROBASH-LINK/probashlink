import { effectivePermissions, type Authority } from '../access-control/policy';
import { isPermissionKey, type PermissionKey } from '../access-control/registry';
import { agencyKey, pageSize, projectWorkspace } from '../central-dashboard/data';
import { AccessError } from '../security/access';
import { isStaffRole, isStaffSection, sectionsFor, sectionPermissions, staffAssignmentBinding, type StaffAssignment, type StaffRole,
  type StaffSection, type StaffWorkspace } from './contract';

export { positiveId, object, safeText, revision, keysOnly } from '../agency-dashboard/data';
import { positiveId, object, safeText } from '../agency-dashboard/data';
export const invalid=():never=>{throw new AccessError(400,'INVALID_STAFF_REQUEST');};
export const denied=():never=>{throw new AccessError(403,'STAFF_ACCESS_DENIED');};
export const unavailable=():never=>{throw new AccessError(503,'STAFF_SOURCE_UNAVAILABLE');};
export const timestamp=(v:unknown):v is string=>typeof v==='string'&&/^\d{4}-\d\d-\d\dT/.test(v)&&Number.isFinite(Date.parse(v));

export function staffRpcError(code:string|undefined,message?:string):never {
  if(code==='28000'||message==='AUTH_REQUIRED')throw new AccessError(401,'SIGN_IN_REQUIRED');
  if(code==='42501'||code==='P0002')return denied();
  if(code==='22023')return invalid();
  if(code==='40001'||code==='23505'||code==='PT409')throw new AccessError(409,'STAFF_RECORD_CHANGED');
  if(code==='55000')throw new AccessError(409,'STAFF_WORKFLOW_PAUSED');
  if(code==='PGRST202'||code==='42883')throw new AccessError(503,'STAFF_DASHBOARD_NOT_INSTALLED');
  return unavailable();
}
export function staffScope(role:unknown,agency:unknown) {
  if(!isStaffRole(role)||!agencyKey(agency))return invalid();
  return {role,agency};
}
const pair=(role:StaffRole,agency:string)=>JSON.stringify([role,agency]);
export function staffContext(raw:unknown,choices:Authority[]) {
  if(!choices.length||!choices.every(a=>isStaffRole(a.role)&&!a.platformMaster&&agencyKey(a.agencyId)&&a.userId===choices[0].userId))return denied();
  if(!object(raw)||raw.userId!==choices[0].userId||!timestamp(raw.asOf)||!Array.isArray(raw.assignments))return unavailable();
  const expected=new Map(choices.map(a=>[pair(a.role as StaffRole,a.agencyId!),a]));
  if(expected.size!==choices.length)return denied();
  const seen=new Set<string>();
  const assignments=raw.assignments.map((r):StaffAssignment=>{
    if(!object(r)||!isStaffRole(r.role)||!agencyKey(r.agencyId)||!safeText(r.name,200)||!Array.isArray(r.permissions)||
      !r.permissions.every(isPermissionKey)||new Set(r.permissions).size!==r.permissions.length)return unavailable();
    const id=pair(r.role,r.agencyId),authority=expected.get(id);
    if(seen.has(id)||!authority)return denied();seen.add(id);
    const permissions=effectivePermissions(authority);
    if(permissions.length!==r.permissions.length||r.permissions.some(key=>!permissions.includes(key)))throw new AccessError(409,'STAFF_ASSIGNMENTS_CHANGED');
    return {role:r.role,agencyId:r.agencyId,name:r.name,permissions};
  });
  if(seen.size!==expected.size)throw new AccessError(409,'STAFF_ASSIGNMENTS_CHANGED');
  return {userId:choices[0].userId,asOf:raw.asOf,assignments,binding:staffAssignmentBinding(assignments)};
}
export function queryKeys(params:URLSearchParams,allowed:readonly string[]) {
  if([...params.keys()].some(k=>!allowed.includes(k)||params.getAll(k).length!==1))return invalid();
}
export function paging(params:URLSearchParams) {
  const q=(params.get('q')??'').trim(),status=(params.get('status')??'').trim(),pg=params.get('page')??'0';
  if((q&&!safeText(q,80))||(status&&!safeText(status,40))||!/^(0|[1-9]\d{0,3})$/.test(pg)||Number(pg)*pageSize>100000)return invalid();
  return {query:q,status:status==='all'?'':status,page:Number(pg)};
}
export function workspaceQuery(p:URLSearchParams) {
  queryKeys(p,['role','agency','section','q','status','page']);
  const scope=staffScope(p.get('role'),p.get('agency')), section=p.get('section'), fields=paging(p);
  if(!isStaffSection(section)||(section==='overview'&&(fields.page||fields.query||fields.status)))return invalid();
  return {...scope,section,...fields};
}
export type StaffQuery=ReturnType<typeof workspaceQuery>;
export function requireSection(input:StaffQuery,authority:Authority) {
  if(authority.platformMaster||authority.role!==input.role||authority.agencyId!==input.agency||
    !sectionsFor(input.role,effectivePermissions(authority)).includes(input.section))return denied();
}
const metricSection:Readonly<Record<string,string>>={
  overdue:'tasks',teamOverdue:'teamTasks',approvedAmount:'financeReport',outstandingDue:'financeReport',missingDocuments:'documents',
};
export function staffWorkspace(raw:unknown,input:StaffQuery,authority:Authority,writes:boolean):StaffWorkspace {
  requireSection(input,authority);
  if(!object(raw)||raw.role!==input.role)return unavailable();
  if(input.section==='teamReport'&&(raw.hasMore!==false||!Array.isArray(raw.rows)||raw.rows.length))return unavailable();
  const offered=sectionsFor(input.role,effectivePermissions(authority));
  const projected=projectWorkspace(raw,{agency:input.agency,view:input.section,page:input.page},input.section,authority,writes,sectionPermissions,metricSection);
  for(const m of projected.metrics) {
    const section=metricSection[m.key]??m.key;
    if((m.state==='available'||m.state==='empty')&&!offered.includes(section as StaffSection))return unavailable();
  }
  const source=raw.rows as Record<string,unknown>[];
  const rows=projected.rows.map((row,i)=>{
    if(input.section==='team'&&!effectivePermissions(authority).includes('staff.task.view'))delete row.detail;
    if(input.section==='tasks'&&row.action) {
      const due=source[i]?.followUpAt;
      if(due===null||timestamp(due))return {...row,canFollowUp:true,followUpAt:due};
    }
    if(input.section!=='documents'||source[i]?.canOpen!==true)return row;
    if(input.role!=='operations_staff'||!positiveId(row.id))return unavailable();
    const query=new URLSearchParams({role:input.role,agency:input.agency});
    return {...row,documentUrl:'/api/staff-dashboard/documents/'+row.id+'?'+query};
  });
  return {userId:authority.userId,role:input.role,agencyId:input.agency,section:input.section,asOf:projected.asOf,state:projected.state,
    total:projected.total,hasMore:projected.hasMore,page:input.page,metrics:projected.metrics,rows};
}
export const receiptPermissions:readonly PermissionKey[]=['finance.receipt.create','finance.payment.verify','finance.payment.approve'];
