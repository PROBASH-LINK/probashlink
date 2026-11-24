import 'server-only';
import { currentAccess, isMarketingAssignment } from '@/lib/access-control/server';
import { effectivePermissions } from '@/lib/access-control/policy';
import type { PermissionKey } from '@/lib/access-control/registry';
import { AccessError } from '@/lib/security/access';

export async function requireMarketingAccess() {
  const { client, choices } = await currentAccess();
  const assignments = choices.filter(isMarketingAssignment);
  if (!assignments.length) throw new AccessError(403, 'MARKETING_ACCESS_DENIED');
  return { client, choices: assignments };
}

export async function requireMarketingAuthority(agency: string, permission?: PermissionKey) {
  const { client, choices } = await requireMarketingAccess();
  const authority = choices.find(choice => choice.agencyId === agency);
  if (!authority) throw new AccessError(403, 'MARKETING_ACCESS_DENIED');
  const permissions = effectivePermissions(authority);
  if (permission && !permissions.includes(permission)) throw new AccessError(403, 'MARKETING_ACCESS_DENIED');
  return { client, authority, permissions };
}
