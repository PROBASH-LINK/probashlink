import {effectivePermissions, type Authority} from '@/lib/access-control/policy';
import {agencyKey} from '@/lib/central-dashboard/data';
import {isTargetRole} from '@/lib/access-control/registry';
import {AccessError} from '@/lib/security/access';
import {auditModules,auditOutcomes,metricKeys,type AuditEvent,type AuditPage,type AuditState,type AuditSummary} from './contract';
import {isAuditUuid,validInstant,type AuditFilters} from './filters';

export function unavailable():never {throw new AccessError(503,'AUDIT_SOURCE_UNAVAILABLE');}
export function object(v:unknown):v is Record<string,unknown>{return !!v && typeof v==='object' && !Array.isArray(v);}
function code(v:unknown):v is string{return typeof v==='string' && /^[a-zA-Z0-9][a-zA-Z0-9_.:/-]{0,199}$/.test(v);}
const states:AuditState[]=['available','empty','partial','denied','unavailable'];
function state(v:unknown):AuditState {return states.find(k=>k===v)??unavailable();}
function count(v:unknown):number {return typeof v==='number' && Number.isSafeInteger(v) && v>=0?v:unavailable();}
function nullable(v:unknown){return v===null||code(v)?v:unavailable();}

function recordLink(kind:string|null,id:string|null,agency:string|null,viewer:Authority){
  if(!id)return null;
  const keys=effectivePermissions(viewer);
  if(kind==='user' && viewer.platformMaster && isAuditUuid(id) && keys.includes('user.view'))return '/api/master/administration?'+new URLSearchParams({view:'user',id});
  if(!agency||agency!==viewer.agencyId||!/^\d{1,18}$/.test(id))return null;
  if(viewer.role==='marketing_staff' && ((kind==='lead' && keys.includes('lead.view'))||(kind==='inquiry' && keys.includes('inquiry.view')))){
    return '/api/marketing-dashboard/detail?'+new URLSearchParams({agency,section:kind==='lead'?'leads':'inquiries',id});
  }
  if(kind==='inquiry' && keys.includes('inquiry.view')) return '/api/access-control/assigned-inquiries/'+id+'?'+new URLSearchParams({role:viewer.role,agency});
  return null;
}
export function auditEvent(v:unknown,f:AuditFilters,viewer:Authority):AuditEvent{
  if(!object(v)||!code(v.id)||!validInstant(v.at)||!code(v.source)||!code(v.action)||
    typeof v.module!=='string'||!auditModules.some(key=>key===v.module)||
    typeof v.outcome!=='string'||!auditOutcomes.some(key=>key===v.outcome)||
    typeof v.actorKind!=='string'||!['human','system','automation','provider','imported','historical','unknown'].includes(v.actorKind)||
    (v.actorRole!==null&&!isTargetRole(v.actorRole))||(v.actorId!==null&&!isAuditUuid(v.actorId)))return unavailable();
  const agencyId=v.agencyId===null||agencyKey(v.agencyId)?v.agencyId:unavailable(),recordKind=nullable(v.recordKind),recordId=nullable(v.recordId);
  if(['finance_staff','operations_staff','marketing_staff'].includes(viewer.role) && (v.actorId!==viewer.userId||v.actorKind!=='human'))return unavailable();
  if(v.actorKind!=='human' && v.actorId!==null)return unavailable();
  if((f.agency!==null && agencyId!==f.agency)||(f.staff && v.actorId!==f.staff)||(f.actorRole && v.actorRole!==f.actorRole)||
    (f.module && v.module!==f.module)||(f.outcome && v.outcome!==f.outcome)||(f.action && v.action!==f.action))return unavailable();
  return {id:v.id,at:v.at,agencyId,actorKind:v.actorKind,actorId:v.actorId,actorRole:v.actorRole,module:v.module,action:v.action,
    outcome:v.outcome,source:v.source,recordKind,recordId,correlation:nullable(v.correlation),summary:nullable(v.summary),recordHref:recordLink(recordKind,recordId,agencyId,viewer)};
}
export function auditPage(v:unknown,f:AuditFilters,viewer:Authority,exportAllowed:boolean):AuditPage{
  if(!object(v)||v.userId!==viewer.userId||v.role!==f.role||v.agencyId!==f.agency||v.from!==f.from||v.to!==f.to||
    !validInstant(v.asOf)||typeof v.hasMore!=='boolean'||typeof v.canExport!=='boolean'||!Array.isArray(v.items)||v.items.length>f.limit||
    !Array.isArray(v.coverage)||!object(v.summary))return unavailable();
  const items=v.items.map(e=>auditEvent(e,f,viewer)),raw=v.summary;
  const summary={} as AuditSummary;
  for(const key of metricKeys) summary[key]=raw[key]===null?null:count(raw[key]);
  const groupKeys=['byAgency','byStaff','byModule'] as const;
  for(const key of groupKeys){
    const rows=raw[key];if(!Array.isArray(rows)||rows.length>128)return unavailable();
    summary[key]=rows.map(row=>{
      if(!object(row))return unavailable();
      const group=key==='byAgency' && agencyKey(row.key)?row.key:nullable(row.key);
      if(key==='byAgency' && f.agency!==null && group!==f.agency)return unavailable();
      if(key==='byStaff' && group!==null && !isAuditUuid(group))return unavailable();
      return {key:group,count:count(row.count)};
    });
  }
  if(raw.groupTruncated!==undefined){
    const t=raw.groupTruncated;if(!object(t)||typeof t.byAgency!=='boolean'||typeof t.byStaff!=='boolean'||typeof t.byModule!=='boolean')return unavailable();
    summary.groupTruncated={byAgency:t.byAgency,byStaff:t.byStaff,byModule:t.byModule};
  }
  const coverage=v.coverage.map(c=>{
    if(!object(c)||!code(c.source)||typeof c.module!=='string'||!auditModules.some(k=>k===c.module))return unavailable();
    return {source:c.source,module:c.module,state:state(c.state)};
  });
  const last=items.at(-1);
  const next=object(v.next)&&validInstant(v.next.at)&&code(v.next.id)?{at:v.next.at,id:v.next.id}:null;
  if(v.hasMore?(!next||!last||last.id!==next.id||last.at!==next.at):v.next!==null)return unavailable();
  return {role:f.role,userId:viewer.userId,agencyId:f.agency,from:f.from,to:f.to,asOf:v.asOf,state:state(v.state),
    canExport:v.canExport&&exportAllowed,items,coverage,summary,hasMore:v.hasMore,next};
}
