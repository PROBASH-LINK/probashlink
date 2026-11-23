import type {PermissionKey, TargetRole} from './registry';

export type GrantState = 'active' | 'suspended' | 'revoked' | 'expired';
export type AgencyRow = {
  id: string; name: string; state: 'active' | 'suspended'; configured: boolean; version: string;
  routingApproved: boolean; receiving: boolean;
};
export type UserRow = {id: string; label: string; active: boolean};
export type RoleRow = {role: TargetRole; state: GrantState; expiresAt: string | null; effective: boolean};
export type GrantRow = RoleRow & {agencyId: string; permissions: PermissionKey[]};
export type UserAccess = {
  user: UserRow; version: string; roles: RoleRow[]; grants: GrantRow[];
  master: {legacy: boolean; effective: boolean; state: GrantState | null; expiresAt: string | null};
  canManagePlatformMaster: boolean;
};
export type AuditRow = {
  id: string; at: string; actorId: string; action: string; outcome: string;
  agencyId: string | null; targetUserId: string | null; role: string | null;
  permissionsBefore: PermissionKey[] | null; permissionsAfter: PermissionKey[] | null;
};
export type Directory<T> = {items: T[]; total: number};
export const pageSize = 12;
export const roleNames: Record<TargetRole, string> = {
  master_admin: 'Master Admin', central_admin: 'Central Admin', agency_admin: 'Agency Admin',
  finance_staff: 'Finance Staff', operations_staff: 'Operations Staff', team_leader: 'Team Leader',
  marketing_staff: 'Marketing Staff',
};

export type AgencyChange = {operation: 'agency'; agencyId: string; state: 'active' | 'suspended'; expectedVersion: string};
export type GrantChange = {
  operation: 'grant'; userId: string; role: TargetRole; agencyId: string | null;
  state: 'active' | 'suspended' | 'revoked'; permissions: PermissionKey[]; expiresAt: string | null; expectedVersion: string;
};
