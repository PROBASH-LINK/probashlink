import 'server-only';
import { currentAccess, isStaffAssignment } from '@/lib/access-control/server';
import { effectivePermissions } from '@/lib/access-control/policy';
import type { PermissionKey } from '@/lib/access-control/registry';
import { AccessError } from '@/lib/security/access';

export async function requireStaffAccess() {
  const { client, choices } = await currentAccess();
  const assignments = choices.filter(isStaffAssignment);
  if (!assignments.length) throw new AccessError(403, 'STAFF_ACCESS_DENIED');
  return { client, choices: assignments };
}

export async function requireStaffAuthority(role: string, agency: string, permission?: PermissionKey) {
  const { client, choices } = await requireStaffAccess();
  const authority = choices.find(choice => choice.role === role && choice.agencyId === agency);
  if (!authority) throw new AccessError(403, 'STAFF_ACCESS_DENIED');
  const permissions = effectivePermissions(authority);
  if (permission && !permissions.includes(permission)) throw new AccessError(403, 'STAFF_ACCESS_DENIED');
  return { client, authority, permissions };
}
