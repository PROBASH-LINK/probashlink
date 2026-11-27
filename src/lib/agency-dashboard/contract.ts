import { financeResources, recruitmentResources, sectionPermissions, type CentralAssignment, type CentralMetric,
  type CentralRow, type CentralWorkspace } from '../central-dashboard/data-contract';
import type { PermissionKey } from '../access-control/registry';
export { taskStatuses } from '../central-dashboard/data-contract';

export const agencyViews = ['overview','staff','recruitment','finance','tasks','communications','reports','audit','settings'] as const;
export type AgencyView = typeof agencyViews[number];
export const agencySectionPermissions = {
  ...sectionPermissions, interviews:'report.view', conversations:'whatsapp.view',
  notifications:'whatsapp.view', profile:'agency.view', preferences:'agency.view',
} as const satisfies Record<string,PermissionKey>;
export type AgencySection = keyof typeof agencySectionPermissions | 'overview';
export const agencyResources = {
  overview:['overview'], staff:['staff'], recruitment:recruitmentResources, finance:financeResources,
  tasks:['tasks'], communications:['inquiries','conversations','notifications'], reports:['overview'], audit:['audit'],
  settings:['profile','preferences'],
} as const satisfies Record<AgencyView, readonly AgencySection[]>;
export function resourcesFor(view: AgencyView, permissions: readonly string[]): AgencySection[] {
  if (view === 'reports' && !permissions.includes('report.view')) return [];
  return agencyResources[view].filter(resource => resource === 'overview' || permissions.includes(agencySectionPermissions[resource]));
}
export const staffRoles = ['finance_staff','operations_staff','team_leader','marketing_staff'] as const;
export type StaffRole = typeof staffRoles[number];
export type AgencyAssignment = CentralAssignment;
export type AgencyMetric = CentralMetric;
export type AgencyRow = CentralRow;
export type AgencyWorkspace = Omit<CentralWorkspace,'view'|'resource'|'rows'> & {view:AgencyView;resource:AgencySection;rows:AgencyRow[];recordSource?:'agency-receipts';recordCheckedAt?:string};

export type GrantState = 'active'|'suspended'|'revoked'|'expired';
export type AgencyStaffGrant = {role:StaffRole;state:GrantState;permissions:PermissionKey[];effectivePermissions:PermissionKey[];expiresAt:string|null};
export type AgencyInvitation = {id:string;role:StaffRole;state:'pending'|'accepted'|'declined'|'expired'|'fulfilled';createdAt:string;canFulfill:boolean;issuedByMe:boolean};
export type AgencyStaffDetail = {
  agencyId:string; staffId:string; label:string; manageable:boolean; revision:string; grants:AgencyStaffGrant[]; invitations:AgencyInvitation[];
  assignable:Partial<Record<StaffRole,PermissionKey[]>>; canAssign:boolean; canRevoke:boolean; canInvite:boolean;
};
