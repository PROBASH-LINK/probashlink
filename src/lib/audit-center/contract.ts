import type { TargetRole } from '@/lib/access-control/registry';

export const auditModules = ['access','agency','staff','security','exports','finance','leads','inquiries','tasks',
  'medical','flight','whatsapp','messenger','facebook','documents','passports','interviews','visa','bmet','iqama',
  'campaigns','notifications'] as const;
export const auditOutcomes = ['success','failure','denied','requested','accepted','delivered','approved','rejected','unknown'] as const;
export type AuditState = 'available' | 'empty' | 'partial' | 'denied' | 'unavailable';
export type AuditCoverage = {source:string; module:string; state:AuditState};
export type AuditEvent = {
  id:string; at:string; agencyId:string|null; actorId:string|null; actorKind:string; actorRole:TargetRole|null;
  module:string; action:string; outcome:string; source:string; recordKind:string|null; recordId:string|null;
  correlation:string|null; summary:string|null; recordHref:string|null;
};
export const metricKeys = ['total','today','succeeded','failed','permissionChanges','revocations','approvals','rejections','workflowChanges','securityEvents'] as const;
export type AuditGroup = {key:string|null; count:number};
export type AuditSummary = Record<typeof metricKeys[number],number|null> & {byAgency:AuditGroup[];byStaff:AuditGroup[];byModule:AuditGroup[];groupTruncated?:Record<'byAgency'|'byStaff'|'byModule',boolean>};
export type AuditPage = {
  role:TargetRole; userId:string; agencyId:string|null; from:string; to:string; asOf:string; state:AuditState;
  canExport:boolean; items:AuditEvent[]; coverage:AuditCoverage[]; summary:AuditSummary;
  hasMore:boolean; next:{at:string;id:string}|null;
};
