import {AccessError} from '@/lib/security/access';
import type {AgencyRow, AuditRow, Directory, GrantState, UserAccess, UserRow} from './administration';
import {isPermissionKey, isTargetRole, type TargetRole} from './registry';

function unavailable(): never { throw new AccessError(503, 'ADMINISTRATION_UNAVAILABLE'); }
function row(v: unknown): Record<string, unknown> {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return unavailable();
  return v as Record<string, unknown>;
}
function str(v: unknown): string { return typeof v === 'string' && v.length > 0 ? v : unavailable(); }
function optional(v: unknown): string | null { return v === null ? null : str(v); }
function flag(v: unknown): boolean { return typeof v === 'boolean' ? v : unavailable(); }
function role(v: unknown): TargetRole { return isTargetRole(v) ? v : unavailable(); }
function state(v: unknown): GrantState {
  if (v === 'active' || v === 'suspended' || v === 'revoked' || v === 'expired') return v;
  return unavailable();
}
function time(v: unknown): string | null {
  const value = optional(v);
  return value === null || Number.isFinite(Date.parse(value)) ? value : unavailable();
}
function list<T>(v: unknown, convert: (x: unknown) => T): T[] {
  return Array.isArray(v) ? v.map(convert) : unavailable();
}
export function directory<T>(v: unknown, convert: (x: unknown) => T): Directory<T> {
  const value = row(v), total = value.total;
  if (typeof total !== 'number' || !Number.isSafeInteger(total) || total < 0) return unavailable();
  return {total, items: list(value.items, convert)};
}
export function readAgency(input: unknown): AgencyRow {
  const x = row(input);
  if (x.state !== 'active' && x.state !== 'suspended') return unavailable();
  return {id: str(x.id), name: str(x.name), state: x.state, configured: flag(x.configured), version: str(x.version),
    routingApproved: flag(x.routingApproved), receiving: flag(x.receiving)};
}
export function readUser(input: unknown): UserRow {
  const x = row(input);
  return {id: str(x.id), label: str(x.label), active: flag(x.active)};
}
export function readAudit(input: unknown): AuditRow {
  const x = row(input);
  return {id: str(x.id), at: time(x.at) ?? unavailable(), actorId: str(x.actorId), action: str(x.action), outcome: str(x.outcome),
    agencyId: optional(x.agencyId), targetUserId: optional(x.targetUserId), role: optional(x.role),
    permissionsBefore: x.permissionsBefore === null ? null : list(x.permissionsBefore, p => isPermissionKey(p) ? p : unavailable()),
    permissionsAfter: x.permissionsAfter === null ? null : list(x.permissionsAfter, p => isPermissionKey(p) ? p : unavailable())};
}
function readRole(input: unknown) {
  const x = row(input);
  return {role: role(x.role), state: state(x.state), expiresAt: time(x.expiresAt), effective: flag(x.effective)};
}
export function readUserAccess(input: unknown, id: string): UserAccess {
  const x = row(input), master = row(x.master), user = readUser(x.user);
  if (user.id !== id) return unavailable();
  return {user, version: str(x.version), canManagePlatformMaster: flag(x.canManagePlatformMaster),
    master: {legacy: flag(master.legacy), effective: flag(master.effective), state: master.state === null ? null : state(master.state),
      expiresAt: time(master.expiresAt)},
    roles: list(x.roles, readRole), grants: list(x.grants, grant => {
      const g = row(grant);
      return {...readRole(g), agencyId: str(g.agencyId), permissions: list(g.permissions, p => isPermissionKey(p) ? p : unavailable())};
    })};
}
