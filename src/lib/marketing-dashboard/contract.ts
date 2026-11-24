import type {PermissionKey} from '../access-control/registry';
import type {CentralState} from '../central-dashboard/data-contract';
export {taskStatuses} from '../central-dashboard/data-contract';

export const marketingSections=['overview','leads','adLeads','inquiries','campaigns','inbox','tasks','reports','activity'] as const;
export type MarketingSection=typeof marketingSections[number];
export type WritableSection='leads'|'inquiries'|'tasks';
export type RecordSection=WritableSection|'adLeads';
export const isMarketingSection=(value:unknown):value is MarketingSection=>marketingSections.some(s=>s===value);
export const isRecordSection=(value:unknown):value is RecordSection=>value==='leads'||value==='adLeads'||value==='inquiries'||value==='tasks';
export const sectionPermissions={
  overview:['marketing.dashboard.view'],leads:['lead.view'],adLeads:['lead.view'],inquiries:['inquiry.view'],campaigns:['campaign.view'],
  inbox:['whatsapp.view','messenger.view','facebook.comment.view'],tasks:['staff.task.view'],reports:['marketing.report.view'],activity:['audit.view'],
} as const satisfies Record<MarketingSection,readonly PermissionKey[]>;
export const editPermission={leads:'lead.edit',inquiries:'inquiry.edit',tasks:'staff.task.edit'} as const;
export function sectionsFor(permissions:readonly string[]){
  return permissions.includes('marketing.dashboard.view')?marketingSections.filter(s=>sectionPermissions[s].some(k=>permissions.includes(k))):[];
}
export type MarketingAssignment={role:'marketing_staff';agencyId:string;name:string;permissions:PermissionKey[]};
export function marketingAssignmentBinding(assignments:readonly Pick<MarketingAssignment,'agencyId'|'permissions'>[]){
  return JSON.stringify(assignments.map(a=>[a.agencyId,[...a.permissions].sort()] as const).sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0));
}
export type MarketingMetric={key:string;label:string;value:number|null;state:CentralState};
export type MarketingRow={
  id:string;label:string;status:string;source?:string;owner?:'self';assignee?:string;detail?:string;followUpAt?:string|null;updatedAt?:string;
  attributedInquiries?:number;replyWindow?:'open'|'closed'|'unknown';preference?:'stop_observed'|'unknown';takeover?:'staff_active'|'awaiting_staff'|'unknown';
};
export type MarketingWorkspace={userId:string;role:'marketing_staff';agencyId:string;section:MarketingSection;page:number;asOf:string;state:CentralState;
  rows:MarketingRow[];metrics:MarketingMetric[];total:number|null;hasMore:boolean};
export type MarketingAction='status'|'followup'|'note';
export type MarketingDetail={userId:string;role:'marketing_staff';agencyId:string;section:RecordSection;id:string;record:MarketingRow;
  revision:string|null;actions:MarketingAction[];statusOptions:string[];note:string|null;history:{id:string;label:string;status:string;updatedAt:string}[];historyState:CentralState};
