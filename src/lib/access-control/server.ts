import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createServerSupabase } from '@/utils/supabase/server';
import { AccessError, authenticationFailureStatus } from '@/lib/security/access';
import { configuredIdentityAllowed } from '@/lib/security/auth-config';
import { dashboardForRole, isPermissionKey, isStaffRole, isTargetRole, type StaffRole, type TargetRole } from './registry';
import { authorizeAction, effectivePermissions, type Authority } from './policy';

export type Selection = { role: TargetRole; agencyId: string | null };

export function isStaffAssignment(choice: Authority): choice is Authority & {role: StaffRole; agencyId: string} {
  return isStaffRole(choice.role) && choice.agencyId !== null && !choice.platformMaster;
}

export function isMarketingAssignment(choice: Authority): choice is Authority & {role: 'marketing_staff'; agencyId: string} {
  return choice.role === 'marketing_staff' && choice.agencyId !== null && !choice.platformMaster
    && effectivePermissions(choice).includes('marketing.dashboard.view');
}

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function unavailable(): never {
  throw new AccessError(503, 'ACCESS_MAPPING_NOT_READY');
}

/** Interpret only the current caller's DB response. Legacy display roles never enter this contract. */
function authorities(data: unknown, userId: string): Authority[] {
  if (!object(data) || data.userId !== userId || typeof data.master !== 'boolean' || !Array.isArray(data.roles) || !Array.isArray(data.grants)) return unavailable();
  const result: Authority[] = [];
  if (data.master) result.push({ userId, role: 'master_admin', agencyId: null, platformMaster: true, permissions: [] });
  const activeRoles = new Set<TargetRole>();
  for (const role of data.roles) {
    if (!isTargetRole(role) || activeRoles.has(role)) return unavailable();
    activeRoles.add(role);
  }
  const centralAgencies = new Set<string>();
  const staffAssignments = new Set<string>();
  let hasOwnAgency = false;
  for (const grant of data.grants) {
    if (!object(grant) || !isTargetRole(grant.role) || grant.role === 'master_admin' || !activeRoles.has(grant.role)
        || typeof grant.agencyId !== 'string' || !grant.agencyId.trim() || !Array.isArray(grant.permissions)
        || !grant.permissions.every(isPermissionKey)) return unavailable();
    if (isStaffRole(grant.role) || grant.role === 'marketing_staff') {
      const pair = JSON.stringify([grant.role, grant.agencyId]);
      if (staffAssignments.has(pair)) return unavailable();
      staffAssignments.add(pair);
    }
    if (grant.role === 'agency_admin') {
      if (hasOwnAgency) return unavailable();
      hasOwnAgency = true;
    }
    if (grant.role === 'central_admin') {
      if (centralAgencies.has(grant.agencyId) || centralAgencies.size >= 3) return unavailable();
      centralAgencies.add(grant.agencyId);
    }
    result.push({ userId, role: grant.role, agencyId: grant.agencyId, platformMaster: false, permissions: grant.permissions });
  }
  if (activeRoles.has('central_admin') && !result.some(row => row.role === 'central_admin')) {
    result.push({ userId, role: 'central_admin', agencyId: null, platformMaster: false, permissions: [] });
  }
  return result;
}

/** Reuse an already authenticated caller without selecting a legacy organization. */
export async function readAccessChoices(client: SupabaseClient, userId: string) {
  // Caller JWT and auth.sessions are checked inside this RPC, including on every subsequent request.
  const { data, error } = await client.rpc('s11_access_context');
  if (error?.code === '42501' || error?.code === '28000') {
    if (error.message === 'AUTH_REQUIRED' || error.code === '28000') throw new AccessError(401, 'SIGN_IN_REQUIRED');
    throw new AccessError(403, 'ACCESS_DENIED');
  }
  if (error?.code === 'PGRST202') throw new AccessError(503, 'ACCESS_FOUNDATION_NOT_INSTALLED');
  if (error) return unavailable();
  return authorities(data, userId);
}

export async function currentAccess() {
  const client = await createServerSupabase();
  const { data: { user }, error: authError } = await client.auth.getUser();
  if (authError || !user) {
    const status = authenticationFailureStatus(authError);
    throw new AccessError(status, status === 401 ? 'SIGN_IN_REQUIRED' : 'AUTH_UNAVAILABLE');
  }
  if (!await configuredIdentityAllowed(user)) throw new AccessError(403, 'ACCESS_DENIED');
  const choices = await readAccessChoices(client, user.id);
  if (!choices.length) throw new AccessError(403, 'ACCESS_DENIED');
  return { client, choices };
}

// An input role or agency selects among independently verified grants. It cannot create one.
export function selectAuthority(choices: Authority[], role: string | null, agencyId: string | null) {
  const matches = choices.filter(choice => (role === null || choice.role === role) && (agencyId === null || choice.agencyId === agencyId));
  if (!matches.length) throw new AccessError(403, 'ACCESS_DENIED');
  if (matches.length !== 1) throw new AccessError(409, 'ACCESS_SELECTION_REQUIRED');
  return matches[0];
}

export function dashboardContract(authority: Authority) {
  return { role: authority.role, dashboard: dashboardForRole[authority.role], agencyId: authority.agencyId, permissions: effectivePermissions(authority) };
}

/** This existing caller-bound RPC returns only the signed-in staff member's assigned inquiry.
 * Its agency and ID are checked again before any record metadata leaves the server. */
export async function readAssignedInquiry(client: SupabaseClient, authority: Authority, id: string) {
  if (!authority.agencyId || !effectivePermissions(authority).includes('inquiry.view')) throw new AccessError(403, 'ACCESS_DENIED');
  if (!/^[1-9]\d{0,17}$/.test(id)) throw new AccessError(400, 'INVALID_RECORD');
  const { data, error } = await client.rpc('routing_my_scope', { p_agency: authority.agencyId, p_id: id, p_before: null });
  if (error?.code === '42501') throw new AccessError(403, 'ACCESS_DENIED');
  if (error) return unavailable();
  const row = Array.isArray(data) && data.length === 1 ? data[0] : undefined;
  if (!object(row) || row.id !== id || row.agency !== authority.agencyId || typeof row.staff !== 'string' || !row.staff.trim()
      || !authorizeAction(authority, 'inquiry.view', { agencyId: row.agency, record: {
        kind: 'inquiry', id, agencyId: row.agency, assignedUserIds: [authority.userId],
      } })) throw new AccessError(403, 'ACCESS_DENIED');
  return { id, agencyId: row.agency };
}

/** An invitation admits only its verified recipient to the personal response page. */
export async function hasPendingAgencyInvitation(client: SupabaseClient) {
  const { data, error } = await client.rpc('s14_my_invitations');
  if (error?.code === 'PGRST202' || error?.code === '42501' || error?.code === '28000') return false;
  if (error || !object(data) || !Array.isArray(data.invitations)) return unavailable();
  return data.invitations.some(invite => object(invite) && invite.state === 'pending');
}
