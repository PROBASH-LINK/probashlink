import 'server-only';
import { currentAccess } from '@/lib/access-control/server';
import { effectivePermissions, type Authority } from '@/lib/access-control/policy';
import type { PermissionKey } from '@/lib/access-control/registry';
import { AccessError } from '@/lib/security/access';

export async function requireCentralContext() {
  const { client, choices } = await currentAccess();
  const central = choices.filter(choice => choice.role === 'central_admin' && !choice.platformMaster);
  if (!central.length) throw new AccessError(403, 'CENTRAL_ACCESS_DENIED');
  // Sprint 11 returns a null-agency context for an active role with no current assignments.
  const assignments = central.filter((choice): choice is Authority & { agencyId: string } => choice.agencyId !== null);
  return { client, userId: central[0].userId, assignments };
}

export async function requireCentralAgency(agencyId: string, permission?: PermissionKey) {
  const { client, assignments } = await requireCentralContext();
  const authority = assignments.find(choice => choice.agencyId === agencyId);
  if (!authority || (permission && !effectivePermissions(authority).includes(permission))) {
    throw new AccessError(403, 'CENTRAL_ACCESS_DENIED');
  }
  return { client, authority };
}
