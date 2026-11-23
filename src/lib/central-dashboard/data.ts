import type { Authority } from '../access-control/policy';
import { effectivePermissions } from '../access-control/policy';
import { isPermissionKey, type PermissionKey } from '../access-control/registry';
import { AccessError } from '../security/access';
import { centralAssignmentBinding, centralViews, financeResources, recruitmentResources, sectionPermissions, taskStatuses,
  type CentralAssignment, type CentralMetric, type CentralRow, type CentralSection, type CentralState, type CentralView,
  type CentralWorkspace } from './data-contract';

export const pageSize = 20;
type Obj = Record<string, unknown>;
const obj = (raw: unknown): raw is Obj => raw !== null && typeof raw === 'object' && !Array.isArray(raw);
const text = (raw: unknown, length = 200): raw is string => typeof raw === 'string' && raw.length > 0 &&
  raw.length <= length && !/[\u0000-\u001f\u007f]/.test(raw);
const timestamp = (raw: unknown): raw is string => typeof raw === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(raw) && Number.isFinite(Date.parse(raw));
const count = (raw: unknown): raw is number => typeof raw === 'number' && Number.isSafeInteger(raw) && raw >= 0;
export const agencyKey = (raw: unknown): raw is string => text(raw,128) && raw === raw.trim();
const unavailable = (): never => { throw new AccessError(503, 'CENTRAL_SOURCE_UNAVAILABLE'); };
const denied = (): never => { throw new AccessError(403, 'CENTRAL_PERMISSION_REQUIRED'); };
const invalid = (): never => { throw new AccessError(400, 'INVALID_CENTRAL_QUERY'); };

export function centralRpcError(code: string | undefined): never {
  if (code === '28000') throw new AccessError(401,'SIGN_IN_REQUIRED');
  if (code === '42501' || code === 'P0002') throw new AccessError(403,'CENTRAL_ACCESS_DENIED');
  if (code === '22023') return invalid();
  if (code === '40001' || code === '23505') throw new AccessError(409,'CENTRAL_RECORD_CHANGED');
  if (code === '55000') throw new AccessError(409,'CENTRAL_WORKFLOW_PAUSED');
  if (code === 'PGRST202' || code === '42883') throw new AccessError(503,'CENTRAL_DASHBOARD_NOT_INSTALLED');
  return unavailable();
}

export function assignmentResponse(raw: unknown, userId: string, granted: Authority[], role:'central_admin'|'agency_admin' = 'central_admin') {
  if (!obj(raw) || raw.userId !== userId || !timestamp(raw.asOf) || !Array.isArray(raw.agencies) || raw.agencies.length > 3 || (role === 'agency_admin' && raw.agencies.length !== 1)) return unavailable();
  const expected = new Map(granted.map(a => [a.agencyId, a]));
  const seen = new Set<string>();
  const assignments = raw.agencies.map((agency: unknown): CentralAssignment => {
    if (!obj(agency) || !agencyKey(agency.id) || seen.has(agency.id) || !text(agency.name) ||
        (agency.state !== 'active' && agency.state !== 'inherited') || !Array.isArray(agency.permissions) ||
        !agency.permissions.every(isPermissionKey) || new Set(agency.permissions).size !== agency.permissions.length) return unavailable();
    seen.add(agency.id);
    const authority = expected.get(agency.id);
    if (!authority || authority.role !== role || authority.userId !== userId) return denied();
    const permissions = effectivePermissions(authority);
    const latest = effectivePermissions({ ...authority, permissions: agency.permissions });
    if (latest.length !== permissions.length || latest.some(key => !permissions.includes(key)))
      throw new AccessError(409, 'ASSIGNMENTS_CHANGED');
    return { agencyId: agency.id, name: agency.name, state: agency.state, permissions };
  });
  if (seen.size !== expected.size) throw new AccessError(409, 'ASSIGNMENTS_CHANGED');
  return { userId, assignments, binding: centralAssignmentBinding(assignments), asOf: raw.asOf };
}

export type WorkspaceQuery = { agency: string; view: CentralView; query: string; status: string; page: number; compare: boolean; resource: string | null };
export function workspaceQuery(params: URLSearchParams): WorkspaceQuery {
  const keys = ['agency','view','resource','q','status','page','compare'];
  if ([...params.keys()].some(key => !keys.includes(key) || params.getAll(key).length !== 1)) return invalid();
  const agency = params.get('agency'), view = params.get('view'), resource = params.get('resource');
  const query = (params.get('q') || '').trim(), status = (params.get('status') || '').trim(), page = params.get('page') ?? '0';
  if (!agencyKey(agency) || !(centralViews as readonly (string | null)[]).includes(view) ||
      !/^(0|[1-9]\d{0,3})$/.test(page) || Number(page) * pageSize > 100000 || (query && !text(query,80)) || (status && !text(status,40)) ||
      (params.has('compare') && (params.get('compare') !== '1' || view !== 'overview')) ||
      (resource !== null && !((view === 'recruitment' && (recruitmentResources as readonly string[]).includes(resource)) ||
        (view === 'finance' && (financeResources as readonly string[]).includes(resource)))) ||
      (view === 'overview' && (query || (status && status !== 'all') || page !== '0'))) return invalid();
  return { agency, view: view as CentralView, resource, query, status: status === 'all' ? '' : status, page: Number(page), compare: params.has('compare') };
}

export function selectSection(input: WorkspaceQuery, authority: Authority): CentralSection {
  if (authority.role !== 'central_admin' || authority.agencyId !== input.agency) return denied();
  const permissions = effectivePermissions(authority);
  if (input.compare && !permissions.includes('report.view')) return denied();
  if (input.view === 'overview') return 'overview';
  if (input.resource === 'interviews') {
    if (!permissions.includes('passport.view') && !permissions.includes('report.view')) return denied();
    return 'interviews'; // No record-reading authority for this legacy module.
  }
  const allowed = input.view === 'recruitment' ? recruitmentResources.filter(v => v !== 'interviews') :
    input.view === 'finance' ? financeResources : [input.view] as const;
  const section = allowed.find(name => (!input.resource || input.resource === name) && permissions.includes(sectionPermissions[name]));
  return section ?? denied();
}

function metric(raw: unknown): CentralMetric {
  if (!obj(raw) || !text(raw.key,64) || !text(raw.label) || !['available','empty','unavailable','denied'].includes(String(raw.state))) return unavailable();
  const state = raw.state as CentralState;
  if (raw.unit !== undefined && raw.unit !== 'BDT') return unavailable();
  if (state === 'unavailable' || state === 'denied') {
    if (raw.value !== null) return unavailable();
  } else if (raw.unit === 'BDT' ? typeof raw.value !== 'string' || !/^-?\d{1,32}(\.\d{1,2})?$/.test(raw.value) : !count(raw.value)) return unavailable();
  return { key: raw.key, label: raw.label, state, value: raw.value as number | string | null, ...(raw.unit === 'BDT' ? {unit: 'BDT' as const} : {}) };
}

const revision = (raw: unknown): raw is string => typeof raw === 'string' && /^[0-9a-f]{64}$/.test(raw);
const version = (raw: unknown): raw is string => typeof raw === 'string' && /^(?:0|[1-9]\d{0,18})$/.test(raw) && BigInt(raw) <= 9223372036854775807n;
const targetId = (raw: unknown): raw is string => version(raw) && raw !== '0';
const isTaskStatus = (raw: unknown): raw is typeof taskStatuses[number] => typeof raw === 'string' && (taskStatuses as readonly string[]).includes(raw);

export function parseTaskStatus(raw: unknown) {
  if (!obj(raw) || Object.keys(raw).sort().join(',') !== 'agency,confirmed,expected,id,status,version' ||
      raw.confirmed !== true || !agencyKey(raw.agency) || !targetId(raw.id) || !isTaskStatus(raw.status) ||
      !revision(raw.expected) || !targetId(raw.version)) return invalid();
  return { agency: raw.agency, id: raw.id, status: raw.status, expected: raw.expected, version: raw.version };
}

function safeRow(raw: unknown, allowStatusUpdate: boolean): CentralRow {
  if (!obj(raw) || !text(raw.id,128) || !text(raw.label) || !text(raw.status,80)) return unavailable();
  const row: CentralRow = { id: raw.id, label: raw.label, status: raw.status };
  if (text(raw.detail,300)) row.detail = raw.detail;
  if (text(raw.assignee,160)) row.assignee = raw.assignee;
  if (timestamp(raw.updatedAt)) row.updatedAt = raw.updatedAt;
  if (allowStatusUpdate && raw.canEdit === true && isTaskStatus(raw.status) && targetId(raw.id)
      && revision(raw.revision) && targetId(raw.version)) {
    row.action = { kind: 'status', current: raw.status, version: raw.version, revision: raw.revision,
      options: taskStatuses.filter(next => next !== raw.status) };
  }
  return row;
}

const related: Record<string, keyof typeof sectionPermissions> = { overdue: 'tasks', pending: 'finance', outstandingDue: 'financeReport' };

export function workspaceResponse(raw: unknown, input: WorkspaceQuery, resource: CentralSection,
  authority: Authority, writesEnabled: boolean): CentralWorkspace {
  return projectWorkspace(raw,input,resource,authority,writesEnabled,sectionPermissions);
}

export function projectWorkspace<V extends string,S extends string>(raw:unknown,input:{agency:string;view:V;page:number},
  resource:S,authority:Authority,writesEnabled:boolean,permissionsFor:Readonly<Record<string,PermissionKey>>,
  relatedMetrics:Readonly<Record<string,string>> = related) {
  if (!obj(raw) || raw.agencyId !== input.agency || raw.section !== resource || !timestamp(raw.asOf) ||
      !['available','empty','unavailable'].includes(String(raw.state)) || !(raw.total === null || count(raw.total)) ||
      !Array.isArray(raw.rows) || raw.rows.length > pageSize || !Array.isArray(raw.metrics) || raw.metrics.length > 100 ||
      typeof raw.hasMore !== 'boolean') return unavailable();
  const state = raw.state as CentralState;
  const permissions = effectivePermissions(authority);
  const interviewSummary = resource === 'interviews' && (!Object.hasOwn(permissionsFor,'interviews') || authority.role !== 'agency_admin' || authority.platformMaster ||
    !permissions.includes('report.view') || !permissions.includes('passport.view'));
  if ((resource === 'overview' || resource === 'financeReport' || interviewSummary) && (raw.rows.length || raw.hasMore)) return unavailable();
  if ((state === 'empty' && (raw.total !== 0 || raw.rows.length || raw.hasMore)) ||
      (state === 'unavailable' && (raw.total !== null || raw.rows.length || raw.hasMore))) return unavailable();
  const allowStatusUpdate = writesEnabled && resource === 'tasks' && permissions.includes('staff.task.edit');
  const rows = raw.rows.map(row => safeRow(row, allowStatusUpdate));
  if (new Set(rows.map(row => row.id)).size !== rows.length) return unavailable();
  const metrics = raw.metrics.map(metric);
  if (new Set(metrics.map(item => item.key)).size !== metrics.length) return unavailable();
  for (const item of metrics) {
    const key = Object.hasOwn(relatedMetrics,item.key) ? relatedMetrics[item.key] : item.key;
    if (key === 'interviews' && (item.state === 'unavailable' || item.state === 'denied')) continue;
    if (!Object.hasOwn(permissionsFor,key)) return unavailable();
    const required = permissionsFor[key];
    if ((!permissions.includes(required) || (resource !== 'overview' && key !== resource)) &&
        (item.value !== null || item.state === 'available' || item.state === 'empty')) return unavailable();
  }
  return { agencyId: input.agency, view: input.view, resource, asOf: raw.asOf, metrics, rows,
    total: raw.total, state, page: input.page, hasMore: raw.hasMore };
}
