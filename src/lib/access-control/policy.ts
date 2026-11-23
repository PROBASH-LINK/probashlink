import {
  confirmationRequired, isPermissionKey, isTargetRole, permissionKeys, permissionTargets,
  rolePermissionCeilings, type PermissionKey, type RecordKind, type TargetRole,
} from './registry';

// The session adapter constructs one authority per request, selected role and
// agency. Callers must never deserialize an Authority or a RecordScope from HTTP.
export type Authority = {
  userId: string;
  role: TargetRole;
  agencyId: string | null;
  platformMaster: boolean;
  permissions: readonly string[];
};

export type RecordScope = {
  kind: RecordKind;
  id: string;
  agencyId: string;
  ownerUserId?: string;
  assignedUserIds?: readonly string[];
  teamLeaderUserIds?: readonly string[];
};

export type ActionTarget = {agencyId: string | null; record?: RecordScope};
export type ActionIntegrity = {confirmed?: boolean};

function hasIdentity(authority: Authority) {
  return typeof authority.userId === 'string' && authority.userId.trim().length > 0 && isTargetRole(authority.role);
}

function hasPermission(authority: Authority, key: PermissionKey) {
  if (!hasIdentity(authority)) return false;
  if (!rolePermissionCeilings[authority.role].includes(key)) return false;
  if (authority.role === 'master_admin') return authority.platformMaster === true;
  return typeof authority.agencyId === 'string' && authority.agencyId.trim().length > 0
    && Array.isArray(authority.permissions) && authority.permissions.includes(key);
}

/** For menus and action eligibility. A handler still needs a concrete target. */
export function effectivePermissions(authority: Authority): PermissionKey[] {
  return permissionKeys.filter(key => hasPermission(authority, key));
}

function canAccessRecord(authority: Authority, key: PermissionKey, record: RecordScope) {
  if (record.kind === 'audit-event') {
    if (!hasPermission(authority, 'audit.view')) return false;
    if (authority.role === 'marketing_staff' && !hasPermission(authority, 'marketing.dashboard.view')) return false;
    if (authority.role === 'team_leader') {
      return (key === 'audit.view' && record.ownerUserId === authority.userId)
        || (hasPermission(authority, 'audit.team.view') && record.teamLeaderUserIds?.includes(authority.userId) === true);
    }
  }
  switch (authority.role) {
    case 'master_admin':
    case 'central_admin':
    case 'agency_admin':
      return true;
    case 'team_leader':
      // Other team records require a current team binding. Members can also read their own tasks.
      return record.teamLeaderUserIds?.includes(authority.userId) === true
        || (key !== 'staff.task.assign' && record.kind === 'task'
          && record.ownerUserId === authority.userId);
    default:
      if (record.kind === 'task' || record.kind === 'audit-event') return record.ownerUserId === authority.userId;
      return record.assignedUserIds?.includes(authority.userId) === true;
  }
}

/** Evaluate one bound resource after its identity and ownership have been loaded server-side. */
export function authorizeAction(authority: Authority, key: PermissionKey, target: ActionTarget, integrity: ActionIntegrity = {}) {
  if (!isPermissionKey(key) || !hasPermission(authority, key)) return false;
  if (confirmationRequired.has(key) && integrity.confirmed !== true) return false;

  const kind = permissionTargets[key];
  if (kind === 'platform') return authority.role === 'master_admin' && target.agencyId === null && !target.record;
  if (typeof target.agencyId !== 'string' || !target.agencyId.trim()) return false;
  if (authority.role !== 'master_admin' && target.agencyId !== authority.agencyId) return false;
  if (kind === 'agency') return !target.record;

  const record = target.record;
  if (!record || record.kind !== kind || record.agencyId !== target.agencyId || typeof record.id !== 'string' || !record.id.trim()) return false;
  return canAccessRecord(authority, key, record);
}
