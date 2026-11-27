import {requireDashboardMaster} from '@/lib/access-control/master-dashboard';
import {effectivePermissions} from '@/lib/access-control/policy';
import {directory, readAgency, readUser, readAudit, readUserAccess} from '@/lib/access-control/administration-read';
import {pageSize} from '@/lib/access-control/administration';
import {isPermissionKey, isTargetRole, rolePermissionCeilings} from '@/lib/access-control/registry';
import {AccessError, accessFailure} from '@/lib/security/access';
import {authConfiguration} from '@/lib/security/auth-config';
import {privateHeaders, readJson} from '@/lib/security/http';
import {isUuid} from '@/lib/security/policy';
import {previewRuntime} from '@/lib/security/preview-write-policy';
import {workspaceSameOrigin} from '@/lib/security/workspace-origin';

const readPermissions = {agencies: 'agency.view', users: 'user.view', user: 'user.view', activity: 'audit.view'} as const;
const statusCodes: Record<string, number> = {
  AUTH_REQUIRED: 401, FORBIDDEN: 403, INVALID_GRANT: 400, INVALID_INPUT: 400, CONFIRMATION_REQUIRED: 400,
  STALE_VERSION: 409, AGENCY_LIMIT: 409, ROLE_INACTIVE: 409, LEGACY_MASTER_MANAGED: 409, AGENCY_SUSPENDED: 409,
  NOT_FOUND: 404, USER_NOT_FOUND: 404, AGENCY_NOT_FOUND: 404, RETRY_GRANT: 409,
};

function invalid(): never { throw new AccessError(400, 'INVALID_INPUT'); }
function unavailable(): never { throw new AccessError(503, 'ADMINISTRATION_UNAVAILABLE'); }
function failedRpc(error: {code?: string} | null) {
  if (!error) return;
  if (error.code === '42501') throw new AccessError(403, 'ACCESS_DENIED');
  if (error.code === '28000') throw new AccessError(401, 'SIGN_IN_REQUIRED');
  if (error.code === 'P0002') throw new AccessError(404, 'NOT_FOUND');
  if (error.code === '40001') throw new AccessError(409, 'STALE_VERSION');
  if (error.code === '22023') invalid();
  unavailable();
}
function identifier(value: unknown): value is string {
  return typeof value === 'string' && value.trim() === value && value.length > 0 && value.length <= 128 && !/[\u0000-\u001f\u007f]/u.test(value);
}

export async function GET(request: Request) {
  try {
    const params = new URL(request.url).searchParams;
    const view = params.get('view');
    if (!view || !Object.hasOwn(readPermissions, view)) return invalid();
    const kind = view as keyof typeof readPermissions;
    const {client} = await requireDashboardMaster(readPermissions[kind]);
    const allowed = kind === 'user' ? ['view', 'id'] : kind === 'activity' ? ['view', 'offset'] : ['view', 'offset', 'q'];
    if ([...params.keys()].some(key => !allowed.includes(key) || params.getAll(key).length !== 1)) return invalid();
    if (kind === 'user') {
      const id = params.get('id');
      if (!isUuid(id)) return invalid();
      const {data, error} = await client.rpc('s12_master_user', {p_user_id: id});
      failedRpc(error);
      if (!data) throw new AccessError(404, 'NOT_FOUND');
      return Response.json(readUserAccess(data, id), {headers: privateHeaders});
    }
    const raw = params.get('offset') ?? '0';
    const q = (params.get('q') ?? '').trim();
    if (!/^(0|[1-9]\d{0,6})$/.test(raw) || q.length > 100) return invalid();
    const paging = {p_offset: Number(raw), p_limit: pageSize};
    const {data, error} = kind === 'activity' ? await client.rpc('s12_master_activity', paging)
      : await client.rpc(kind === 'agencies' ? 's12_master_agencies' : 's12_master_users', {...paging, p_query: q});
    failedRpc(error);
    const page = kind === 'agencies' ? directory(data, readAgency) : kind === 'users' ? directory(data, readUser) : directory(data, readAudit);
    return Response.json(page, {headers: privateHeaders});
  } catch (error) { return accessFailure(error); }
}

export async function POST(request: Request) {
  try {
    if (!workspaceSameOrigin(request, process.env.APP_ORIGIN)) throw new AccessError(403, 'INVALID_ORIGIN');
    const {client, authority} = await requireDashboardMaster();
    const allowed = effectivePermissions(authority);
    if (previewRuntime(process.env) || (await authConfiguration()).preview) throw new AccessError(403, 'PREVIEW_READ_ONLY');
    const body = await readJson(request, 16_384);
    const {operation, expectedVersion, state, confirmed, agencyId} = body;
    if (confirmed !== true) throw new AccessError(400, 'CONFIRMATION_REQUIRED');
    if (!identifier(expectedVersion)) return invalid();
    const common = ['operation', 'agencyId', 'state', 'expectedVersion', 'confirmed'];
    let result;
    if (operation === 'agency') {
      if (Object.keys(body).some(key => !common.includes(key)) || !identifier(agencyId) || (state !== 'active' && state !== 'suspended')) return invalid();
      if (!allowed.includes('agency.edit')) throw new AccessError(403, 'ACCESS_DENIED');
      result = await client.rpc('s12_set_agency_access', {p_agency_id: agencyId, p_state: state, p_expected_version: expectedVersion, p_confirmed: true});
    } else if (operation === 'grant') {
      const {role, userId, permissions, expiresAt} = body;
      const fields = [...common, 'userId', 'role', 'permissions', 'expiresAt'];
      if (Object.keys(body).some(key => !fields.includes(key)) || !isUuid(userId) || !isTargetRole(role)
          || !(agencyId === null || identifier(agencyId)) || !(state === 'active' || state === 'suspended' || state === 'revoked')
          || !Array.isArray(permissions) || permissions.length > rolePermissionCeilings[role].length
          || !permissions.every(p => isPermissionKey(p) && rolePermissionCeilings[role].includes(p))
          || new Set(permissions).size !== permissions.length || (agencyId === null && permissions.length > 0)
          || (role === 'master_admin' && agencyId !== null)
          || (expiresAt !== null && (typeof expiresAt !== 'string' || !Number.isFinite(Date.parse(expiresAt))))) return invalid();
      const permission = agencyId !== null && role === 'central_admin'
        ? (state === 'active' ? 'agency.assign' : 'agency.revoke')
        : (state === 'active' ? 'role.delegate' : 'role.revoke');
      if (!allowed.includes(permission)) throw new AccessError(403, 'ACCESS_DENIED');
      result = await client.rpc('s12_set_user_grant', {
        p_user_id: userId, p_role: role, p_agency_id: agencyId, p_state: state, p_permissions: permissions, p_expires_at: expiresAt,
        p_expected_version: expectedVersion, p_confirmed: true,
      });
    } else return invalid();
    failedRpc(result.error);
    if (result.data?.ok !== true || result.data.code !== 'OK') {
      const code = result.data?.code;
      if (typeof code === 'string' && Object.hasOwn(statusCodes, code)) throw new AccessError(statusCodes[code], code);
      return unavailable();
    }
    return Response.json({success: true}, {headers: privateHeaders});
  } catch (error) { return accessFailure(error); }
}
