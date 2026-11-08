import 'server-only';
import { authConfiguration } from './auth-config';
import {workspaceReadOrigin} from './workspace-origin';
import { AccessError, requirePermission } from './access';
import { previewReadHeaders, previewReadQuery } from './preview-data-policy';
import { requireConversationRead } from '@/lib/live-chat/conversation-access';
import type {requireMasterOwner} from './master-owner';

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
  if (verifiedOwner && verifiedOwner.request !== request) throw new AccessError(403, 'INVALID_AUTH_CONTEXT');
  const actor = verifiedOwner?.actor ?? await requirePermission('portal.management', request);
  if (actor.membership.portal !== 'management') throw new AccessError(403, 'ACCESS_DENIED');
  const { data: mapping, error: mappingError } = await actor.supabase.from('app_memberships')
    .select('legacy_table,legacy_id').eq('user_id', actor.user.id).eq('organization_id', actor.organizationId).maybeSingle();
  if (mappingError || mapping?.legacy_table !== 'staff_list' || String(mapping?.legacy_id) !== '7') throw new AccessError(403, 'PREVIEW_OWNER_REQUIRED');
  // getSession is used only after getUser, signed claims/MFA and live membership.
  const { data: { session }, error } = await actor.supabase.auth.getSession();
  if (error || !session || session.user.id !== actor.user.id) throw new AccessError(401, 'SIGN_IN_REQUIRED');
  return async (table: string, parameters: URLSearchParams, sourceHeaders = new Headers(), method: 'GET' | 'HEAD' = 'GET') => {
    const query = previewReadQuery(table, parameters);
    const headers = previewReadHeaders(sourceHeaders);
    headers.set('apikey', config.key);
    headers.set('Authorization', `Bearer ${session.access_token}`);
    const response = await fetch(`${config.url}/rest/v1/${table}?${query}`, {
      method, headers, signal: AbortSignal.timeout(20_000), cache: 'no-store', redirect: 'error', credentials: 'omit',
    });
    if (!response.ok) throw new AccessError(response.status === 401 ? 401 : 503, 'PREVIEW_DATA_UNAVAILABLE');
    return response;
  };
}
