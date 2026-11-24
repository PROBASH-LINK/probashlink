import 'server-only';
import { authConfiguration } from './auth-config';
import {centralProjectOrigin} from './public-auth-config';
import {workspaceReadOrigin} from './workspace-origin';
import { AccessError, requirePermission } from './access';
import { previewReadHeaders, previewReadQuery } from './preview-data-policy';
import { requireConversationRead } from '@/lib/live-chat/conversation-access';
import {requireMasterOwner} from './master-owner';
import {isCompanyId} from '@/lib/companies/catalog';
import {managementOperations} from '@/lib/master-dashboard/management-operations';

/** Internal actor from this exact request's completed Master guard. Never persisted. */
export type VerifiedOwnerRequest={request:Request;actor:Awaited<ReturnType<typeof requireMasterOwner>>};

/** Staff preview history is bounded to one server-authorized assigned chat. */
export async function readPreviewChatMessages(request: Request) {
  const config = await authConfiguration();
  if (!config.preview) throw new AccessError(404, 'PREVIEW_NOT_AVAILABLE');
  const query = previewReadQuery('whatsapp_messages', new URL(request.url).searchParams);
  const filters = query.getAll('conversation_id');
  if (filters.length !== 1 || !/^eq\.[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(filters[0])) {
    throw new AccessError(403, 'RESOURCE_ACCESS_DENIED');
  }
  // Reading Messenger/Website history must not depend on WhatsApp send eligibility.
  // Reuse the same server-scoped inbox authorization as the conversation list.
  const conversationId = filters[0].slice(3);
  await requireConversationRead(request, conversationId);
  const actor = await requirePermission('portal.management', request);
  const {data:{session}} = await actor.supabase.auth.getSession();
  if (!session || session.user.id !== actor.user.id) throw new AccessError(401, 'SIGN_IN_REQUIRED');
  const headers = previewReadHeaders(request.headers);
  headers.set('apikey', config.key);
  headers.set('Authorization', `Bearer ${session.access_token}`);
  return fetch(`${config.url}/rest/v1/whatsapp_messages?${query}`, {
    method: request.method === 'HEAD' ? 'HEAD' : 'GET', headers,
    cache: 'no-store', redirect: 'error', credentials: 'omit', signal: AbortSignal.timeout(20_000),
  });
}

/** One request-scoped, verified owner context. No token is returned to callers. */
export async function createPreviewReader(request: Request) {
  const config = await authConfiguration();
  if (!config.preview) throw new AccessError(404, 'PREVIEW_NOT_AVAILABLE');
  return createOwnerReader(request);
}

/** Authenticated owner-only reads also support the production dashboard. */
export async function createOwnerReader(request: Request, verifiedOwner?: VerifiedOwnerRequest) {
  const config = await authConfiguration();
  if (!workspaceReadOrigin(request, process.env.APP_ORIGIN)) throw new AccessError(403, 'INVALID_ORIGIN');
  return authenticatedOwnerReader(request, config, verifiedOwner);
}

async function authenticatedOwnerReader(request: Request, config: Awaited<ReturnType<typeof authConfiguration>>, verifiedOwner?: VerifiedOwnerRequest) {
  if (verifiedOwner && verifiedOwner.request !== request) throw new AccessError(403, 'INVALID_AUTH_CONTEXT');
  const actor = verifiedOwner?.actor ?? await requireMasterOwner(request);
  if (actor.membership.portal !== 'management') throw new AccessError(403, 'ACCESS_DENIED');
  // getSession is used only after getUser, signed claims/MFA and live membership.
  const { data: { session }, error } = await actor.supabase.auth.getSession();
  if (error || !session || session.user.id !== actor.user.id) throw new AccessError(401, 'SIGN_IN_REQUIRED');
  return ownerTableReader(config, session.access_token);
}

function ownerTableReader(config: Awaited<ReturnType<typeof authConfiguration>>, accessToken: string) {
  return async (table: string, parameters: URLSearchParams, sourceHeaders = new Headers(), method: 'GET' | 'HEAD' = 'GET') => {
    const query = previewReadQuery(table, parameters);
    const headers = previewReadHeaders(sourceHeaders);
    headers.set('apikey', config.key);
    headers.set('Authorization', `Bearer ${accessToken}`);
    const response = await fetch(`${config.url}/rest/v1/${table}?${query}`, {
      method, headers, signal: AbortSignal.timeout(20_000), cache: 'no-store', redirect: 'error', credentials: 'omit',
    });
    if (!response.ok) throw new AccessError(response.status === 401 ? 401 : 503, 'PREVIEW_DATA_UNAVAILABLE');
    return response;
  };
}

/** Transport binding shared by the two explicitly opted-in aggregate routes. */
function isPinnedStagingGet(request: Request): boolean {
  const env = process.env;
  if (env.NODE_ENV !== 'production' ||
      env.VERCEL !== '1' || env.VERCEL_ENV !== 'production' ||
      env.VERCEL_PROJECT_ID !== 'prj_VsGIedhOsnfMZeHAgCzOiF9WC6bq' ||
      !/^dpl_[A-Za-z0-9]+$/.test(env.VERCEL_DEPLOYMENT_ID ?? '')) return false;
  const host = env.VERCEL_URL;
  if (!host || !/^probashlink-[a-z0-9]{9}-probashlink\.vercel\.app$/.test(host)) return false;
  const origin = 'https://' + host;
  const url = new URL(request.url);
  return request.method === 'GET' && url.origin === origin && !url.username && !url.password && !url.hash &&
    request.headers.get('host') === host && request.headers.get('sec-fetch-site') === 'same-origin' &&
    (!request.headers.has('origin') || request.headers.get('origin') === origin);
}

function isStagedMasterOverview(request: Request): boolean {
  const url = new URL(request.url);
  return process.env.PROBASHLINK_MASTER_SUMMARY_STAGING === 'enabled' && isPinnedStagingGet(request) &&
    url.pathname === '/api/admin/overview' && (url.search === '' || url.search === '?details=executive');
}

export function isStagedMasterOperationsRequest(request: Request): boolean {
  if (process.env.PROBASHLINK_MASTER_OPERATIONS_STAGING !== 'enabled' || !isPinnedStagingGet(request) ||
      request.headers.has('x-organization-id')) return false;
  const url = new URL(request.url), query = url.searchParams;
  if (url.pathname !== '/api/master/operations-overview') return false;
  return (query.size === 1 && query.get('source') === 'registry') ||
    (query.size === 2 && query.get('source') === 'agency' && isCompanyId(query.get('agency')));
}

function boundStagingMaster(config: Awaited<ReturnType<typeof authConfiguration>>, actor: VerifiedOwnerRequest['actor']) {
  return !config.preview && config.url === centralProjectOrigin && !!actor.masterStaffId && !!actor.organizationId &&
    actor.membership.active && actor.membership.user_id === actor.user.id && actor.membership.organization_id === actor.organizationId;
}

/** Bind the verified owner to this executive read. No table reader or authenticated client leaves this function. */
export async function stagedManagementSummary(request: Request, verifiedOwner: VerifiedOwnerRequest) {
  if (!isStagedMasterOperationsRequest(request)) throw new AccessError(403, 'ORIGIN_DENIED');
  if (verifiedOwner.request !== request) throw new AccessError(403, 'INVALID_AUTH_CONTEXT');
  const {actor} = verifiedOwner;
  const config = await authConfiguration();
  if (actor.membership.portal !== 'management' || !boundStagingMaster(config, actor)) {
    throw new AccessError(403, 'MASTER_ACCESS_DENIED');
  }
  const {data: {session}, error} = await actor.supabase.auth.getSession();
  if (error || !session?.access_token || session.user.id !== actor.user.id) throw new AccessError(401, 'SIGN_IN_REQUIRED');
  const alIslah = new URL(request.url).searchParams.get('agency') === 'alislah';
  return () => {
    if (!alIslah) throw new AccessError(403, 'RESOURCE_ACCESS_DENIED');
    return managementOperations(ownerTableReader(config, session.access_token));
  };
}

const masterOverviewCountTables = new Set(['leads', 'passport_list', 'staff_list', 'whatsapp_conversations', 'money_receipts', 'interview_list']);

function masterOverviewCountQuery(table: string, query: URLSearchParams): boolean {
  if (!masterOverviewCountTables.has(table) || query.get('select') !== 'id' || query.get('limit') !== '1') return false;
  if (query.size === 2) return true;
  if (table !== 'leads') return false;
  const status = query.get('status');
  if (query.size === 3) return status === 'eq.New';
  if (query.size !== 4) return false;
  const date = query.get('next_followup_date') ?? '';
  return (status === 'not.in.(Not Interested,Recycled)' && /^eq\.\d{4}-\d{2}-\d{2}$/.test(date)) ||
    (status === 'in.(New,Contacted,Interested,Will Visit Office)' && /^lt\.\d{4}-\d{2}-\d{2}$/.test(date));
}

/** The protected-stage exception admits only the fixed portfolio's HEAD counts. */
export async function createMasterOverviewCountReader(request: Request, verifiedOwner: VerifiedOwnerRequest) {
  if (verifiedOwner?.request !== request) throw new AccessError(403, 'INVALID_AUTH_CONTEXT');
  const config = await authConfiguration();
  if (!workspaceReadOrigin(request, process.env.APP_ORIGIN)) {
    const {actor} = verifiedOwner;
    if (!isStagedMasterOverview(request)) throw new AccessError(403, 'INVALID_ORIGIN');
    if (!boundStagingMaster(config, actor)) {
      throw new AccessError(403, 'ACCESS_DENIED');
    }
  }
  const read = await authenticatedOwnerReader(request, config, verifiedOwner);
  return async (table: string, parameters: URLSearchParams, headers: Headers, method: 'HEAD') => {
    if (method !== 'HEAD' || !masterOverviewCountQuery(table, parameters) ||
        headers.get('prefer') !== 'count=exact') throw new AccessError(403, 'RESOURCE_ACCESS_DENIED');
    return read(table, parameters, new Headers({Prefer: 'count=exact'}), 'HEAD');
  };
}
