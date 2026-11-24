import 'server-only';
import { AccessError } from '@/lib/security/access';
import { currentAccess, selectAuthority } from './server';
import { effectivePermissions } from './policy';
import type { PermissionKey } from './registry';

/** Master routes select a verified platform grant, independently of all agency memberships. */
export async function requireDashboardMaster(permission?: PermissionKey) {
  const { client, choices } = await currentAccess();
  const authority = selectAuthority(choices, 'master_admin', null);
  if (!authority.platformMaster || (permission && !effectivePermissions(authority).includes(permission))) {
    throw new AccessError(403, 'MASTER_ACCESS_DENIED');
  }
  return { client, authority };
}
