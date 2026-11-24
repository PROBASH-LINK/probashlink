import 'server-only';
import { currentAccess } from '@/lib/access-control/server';
import { effectivePermissions, type Authority } from '@/lib/access-control/policy';
import type { PermissionKey } from '@/lib/access-control/registry';
import { AccessError } from '@/lib/security/access';

export async function requireAgencyAdminPage(selectedAgency?: string) {
  const { client, choices } = await currentAccess();
  const assignments = choices.filter((choice): choice is Authority & { agencyId: string } =>
    choice.role === 'agency_admin' && !choice.platformMaster && choice.agencyId !== null);
  if (assignments.length !== 1 || (selectedAgency !== undefined && !assignments.some(row => row.agencyId === selectedAgency))) {
    throw new AccessError(403, 'AGENCY_ADMIN_ACCESS_DENIED');
  }
  return { client, userId: assignments[0].userId, assignments };
}

export async function requireAgencyAdmin(agencyId: string, permission?: PermissionKey) {
  const { client, assignments } = await requireAgencyAdminPage();
  const authority = assignments.find(row => row.agencyId === agencyId);
  if (!authority || (permission && !effectivePermissions(authority).includes(permission))) {
    throw new AccessError(403, 'AGENCY_ADMIN_ACCESS_DENIED');
  }
  return { client, authority };
}
