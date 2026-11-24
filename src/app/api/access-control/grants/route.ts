import { AccessError, accessFailure } from '@/lib/security/access';
import { authConfiguration } from '@/lib/security/auth-config';
import { isUuid } from '@/lib/security/policy';
import { privateHeaders, readJson } from '@/lib/security/http';
import { previewRuntime } from '@/lib/security/preview-write-policy';
import { workspaceSameOrigin } from '@/lib/security/workspace-origin';
import { currentAccess, selectAuthority } from '@/lib/access-control/server';
import { isPermissionKey, isTargetRole, rolePermissionCeilings } from '@/lib/access-control/registry';

const fields = new Set(['userId', 'role', 'agencyId', 'state', 'permissions', 'expiresAt', 'confirmed']);
const outcomes: Record<string, number> = {
  AUTH_REQUIRED: 401, FORBIDDEN: 403, CONFIRMATION_REQUIRED: 400, INVALID_GRANT: 400,
  ROLE_INACTIVE: 409, AGENCY_LIMIT: 409, LEGACY_MASTER_MANAGED: 409,
};

export async function POST(request: Request) {
  try {
    if (!workspaceSameOrigin(request, process.env.APP_ORIGIN)) throw new AccessError(403, 'INVALID_ORIGIN');
    const { client, choices } = await currentAccess();
    const selected = new URL(request.url).searchParams.get('role');
    if (selected !== 'master_admin' || !selectAuthority(choices, selected, null).platformMaster) throw new AccessError(403, 'ACCESS_DENIED');
    if (previewRuntime(process.env) || (await authConfiguration()).preview) throw new AccessError(403, 'PREVIEW_READ_ONLY');
    const body = await readJson(request, 16_384);
    if (body.confirmed !== true) throw new AccessError(400, 'CONFIRMATION_REQUIRED');
    const { userId, role, agencyId, state, permissions, expiresAt = null } = body;
    if (Object.keys(body).some(key => !fields.has(key)) || !isUuid(userId) || !isTargetRole(role)
        || !(agencyId === null || (typeof agencyId === 'string' && agencyId.trim() === agencyId && agencyId.length > 0 && agencyId.length <= 128))
        || !(state === 'active' || state === 'suspended' || state === 'revoked') || !Array.isArray(permissions)
        || !permissions.every(key => isPermissionKey(key) && rolePermissionCeilings[role].includes(key))
        || (role === 'master_admin' && (agencyId !== null || permissions.length !== 0))
        || (expiresAt !== null && (typeof expiresAt !== 'string' || !Number.isFinite(Date.parse(expiresAt))))) {
      throw new AccessError(400, 'INVALID_GRANT');
    }
    // The database re-verifies Master, locks the subject, enforces the limit, and journals the outcome in one transaction.
    const { data, error } = role === 'master_admin'
      ? await client.rpc('s11_set_platform_master', {
          p_user_id: userId, p_state: state, p_expires_at: expiresAt, p_confirmed: true,
        })
      : await client.rpc('s11_set_agency_grant', {
          p_user_id: userId, p_role: role, p_agency_id: agencyId, p_state: state,
          p_permissions: permissions, p_expires_at: expiresAt, p_confirmed: true,
        });
    if (error?.code === '40001') throw new AccessError(409, 'RETRY_GRANT');
    if (error?.code === '42501') throw new AccessError(403, 'ACCESS_DENIED');
    if (error || !data || typeof data !== 'object') throw new AccessError(503, 'ACCESS_MAPPING_NOT_READY');
    if (data.ok !== true || data.code !== 'OK') {
      if (typeof data.code === 'string' && Object.hasOwn(outcomes, data.code)) throw new AccessError(outcomes[data.code], data.code);
      throw new AccessError(503, 'ACCESS_MAPPING_NOT_READY');
    }
    return Response.json({ success: true }, { headers: privateHeaders });
  } catch (error) { return accessFailure(error); }
}
