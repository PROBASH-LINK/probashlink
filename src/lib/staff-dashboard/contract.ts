import type { PermissionKey, StaffRole } from '../access-control/registry';
export { staffRoles, isStaffRole, type StaffRole } from '../access-control/registry';
import type { CentralMetric, CentralRow, CentralState } from '../central-dashboard/data-contract';
export { taskStatuses } from '../central-dashboard/data-contract';

export const staffSections=['overview','tasks','activity','finance','receipts','payments','financeReport','passport','visa','medical','bmet','flight','iqama','documents','team','teamTasks','teamActivity','teamReport','applicants'] as const;
export type StaffSection=typeof staffSections[number];
export const isStaffSection=(v:unknown):v is StaffSection=>staffSections.some(section=>section===v);
export const sectionPermissions={
  tasks:'staff.task.view',activity:'audit.view',finance:'finance.view',receipts:'finance.receipt.view',payments:'finance.payment.view',financeReport:'finance.report.view',
  passport:'passport.view',visa:'visa.view',medical:'medical.view',bmet:'bmet.view',flight:'flight.view',iqama:'iqama.view',documents:'document.view',
  team:'staff.view',teamTasks:'staff.task.view',teamActivity:'audit.view',teamReport:'report.view',applicants:'passport.view',
} as const satisfies Record<Exclude<StaffSection,'overview'>,PermissionKey>;
export const roleSections:Record<StaffRole,readonly StaffSection[]>={
  finance_staff:['overview','finance','receipts','payments','financeReport','tasks','activity'],
  operations_staff:['overview','passport','visa','medical','bmet','flight','iqama','documents','tasks','activity'],
  team_leader:['overview','team','teamTasks','tasks','applicants','teamReport','teamActivity','activity'],
};
export function sectionsFor(role:StaffRole,permissions:readonly string[]) {
  return roleSections[role].filter(section=>section==='overview'||permissions.includes(sectionPermissions[section]));
}
export type StaffAssignment={role:StaffRole;agencyId:string;name:string;permissions:PermissionKey[]};
export function staffAssignmentBinding(assignments:readonly Pick<StaffAssignment,'agencyId'|'role'|'permissions'>[]) {
  const rows=assignments.map(a=>[a.role,a.agencyId,[...a.permissions].sort()] as const);
  const compare=(a:string,b:string)=>a<b?-1:a>b?1:0;
  return JSON.stringify(rows.sort((a,b)=>compare(a[0],b[0])||compare(a[1],b[1])));
}
export type StaffMetric=CentralMetric;
export type StaffRow=CentralRow&{documentUrl?:string;canFollowUp?:boolean;followUpAt?:string|null};
export type StaffWorkspace={userId:string;role:StaffRole;agencyId:string;section:StaffSection;asOf:string;state:CentralState;
  page:number;total:number|null;hasMore:boolean;metrics:StaffMetric[];rows:StaffRow[]};

export type StaffReceiptOptions={userId:string;role:'finance_staff';agencyId:string;available:boolean;hasMore:boolean;
  passports:{id:string;label:string;due:string;revision:string}[];accounts:{id:string;label:string}[]};
