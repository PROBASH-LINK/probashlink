import {agencyKey} from '@/lib/central-dashboard/data';
import {isTargetRole} from '@/lib/access-control/registry';
import {AccessError} from '@/lib/security/access';
import {auditModules, auditOutcomes} from './contract';

const dayMs = 86_400_000;
const dayPattern = /^\d{4}-\d{2}-\d{2}$/;
const idPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isAuditUuid = (s:unknown):s is string => typeof s==='string' && idPattern.test(s);
export function invalid(): never { throw new AccessError(400,'INVALID_AUDIT_FILTER'); }
function realDate(s:string) {
  const ms=Date.parse(s+'T00:00:00Z');
  if(!dayPattern.test(s)||!Number.isFinite(ms)||new Date(ms).toISOString().slice(0,10)!==s) return invalid();
  return ms;
}
const baseFields = ['role','agency','from','to','staff','actorRole','module','action','outcome','q'];
export function auditFilters(params:URLSearchParams, exporting=false, now=new Date()) {
  const allowed=exporting?baseFields:[...baseFields,'cursorAt','cursorId','limit'];
  for(const key of params.keys()) if(!allowed.includes(key)||params.getAll(key).length!==1) return invalid();
  const role=params.get('role'),agency=params.get('agency'),staff=params.get('staff'),actorRole=params.get('actorRole');
  const selectedModule=params.get('module'),action=params.get('action'),outcome=params.get('outcome'),q=params.get('q');
  if(!isTargetRole(role)||(role!=='master_admin' && !agency)||
    (agency!==null && !agencyKey(agency)) ||
    (staff!==null && !isAuditUuid(staff)) || (actorRole!==null && !isTargetRole(actorRole)) ||
    (selectedModule!==null && !auditModules.some(k=>k===selectedModule)) || (outcome!==null && !auditOutcomes.some(k=>k===outcome)) ||
    (action!==null && !/^[a-z][a-z0-9._-]{0,79}$/.test(action)) ||
    (q!==null && (!q.trim()||q.length>80||/[\p{C}]/u.test(q)))) return invalid();
  const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Dhaka',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
  const to=params.get('to')??today;
  const end=realDate(to);
  const from=params.get('from')??new Date(end-29*dayMs).toISOString().slice(0,10);
  const diff=end-realDate(from);
  if(diff<0||diff>92*dayMs) return invalid();
  const cursorAt=params.get('cursorAt'),cursorId=params.get('cursorId');
  if((cursorAt===null)!==(cursorId===null) || (cursorAt!==null && !validInstant(cursorAt)) ||
    (cursorId!==null && !/^[A-Za-z0-9._:/-]{1,200}$/.test(cursorId))) return invalid();
  const limit=params.get('limit')??'25';
  if(!/^(?:[1-9]\d?|100)$/.test(limit)) return invalid();
  return {role,agency,staff,actorRole,module:selectedModule,action,outcome,q:q?.trim()??null,from,to,cursorAt,cursorId,limit:Number(limit)};
}
export type AuditFilters=ReturnType<typeof auditFilters>;
export function validInstant(v:unknown):v is string {
  return typeof v==='string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,6})?(?:Z|[+-]\d\d:\d\d)$/.test(v) && Number.isFinite(Date.parse(v));
}
export function rpcFilters(f:AuditFilters){
  return {p_role:f.role,p_agency:f.agency,p_from:f.from,p_to:f.to,p_staff:f.staff,p_actor_role:f.actorRole,
    p_module:f.module,p_action:f.action,p_outcome:f.outcome,p_query:f.q};
}
