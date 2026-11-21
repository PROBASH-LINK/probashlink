import {gatewayConfig, splitWorkspaceAccess, workspaceTransport} from '../_shared/agency-gateway.ts';
import {handleCompanyChatParity} from '../company-workspace/chat-parity.ts';
import {handleCompanyOverview} from '../company-workspace/handler.ts';
import {handleCompanyReadModel} from '../company-workspace/read-models.ts';
import {handleCustomer} from '../company-workspace/customer.ts';

const destination = 'https://yuiwevtkskpnadgxshoz.supabase.co';
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const reads = {
  'chat-inbox': {rpc: 'company_chat_inbox_page', keys: ['q','channel','inbox','staff','stage','cursor','limit','conversation']},
  'chat': {rpc: 'company_chat_snapshot', keys: ['conversation','before','before_id']},
  'chat-receipts': {rpc: 'company_chat_receipts', keys: ['conversation','ids']},
  'chat-context': {rpc: 'company_chat_context_extras', keys: ['conversation']},
  'lead-inbox': {rpc: 'company_lead_inbox', keys: ['page','status','search','country','lead_status','id','history']},
  'lead-chat': {rpc: 'company_lead_conversation', keys: ['id']},
};
type View = keyof typeof reads;
const headers = {'Cache-Control':'private, no-store', 'Vary':'Authorization'};

function error(status: number, code: string) {
  return Response.json({error:code}, {status, headers});
}

function validQuery(view: View, query: URLSearchParams) {
  for (const key of query.keys()) {
    if ((key !== 'view' && !reads[view].keys.includes(key)) || query.getAll(key).length !== 1) return false;
  }
  if (query.has('before') !== query.has('before_id')) return false;
  if (query.has('before_id') && !uuid.test(query.get('before_id')!)) return false;
  if (query.has('history') && query.get('history') !== '1') return false;
  if (view === 'lead-chat' || query.has('id')) {
    const id = query.get('id') ?? '';
    if (!/^[1-9][0-9]{0,15}$/.test(id) || !Number.isSafeInteger(Number(id))) return false;
  }
  return true;
}

export async function handleThawabetInboxRead(
  request: Request, readEnvironment: (name: string) => string | undefined, fetcher: typeof fetch = fetch,
): Promise<Response> {
  if (request.method !== 'GET') return error(405, 'METHOD_NOT_ALLOWED');
  const {searchParams} = new URL(request.url);
  const view = searchParams.get('view');
  if (!view || !Object.hasOwn(reads, view)) return error(403, 'COMPANY_ACCESS_DENIED');
  const operation = view as View;
  if (!validQuery(operation, searchParams)) return error(400, 'INVALID_FILTER');

  const runtime = gatewayConfig('thawabet', readEnvironment, '');
  if (!runtime || runtime.databaseUrl !== destination) return error(503, 'SERVICE_UNAVAILABLE');
  const config = {...runtime, allowWrites:false, allowInternalReactions:false};
  const pinnedFetch = workspaceTransport(config, fetcher);
  const auth = request.headers.get('authorization') || '';
  // The native readers repeat user and grant lookups. Reuse only identical lookups in this request.
  const identityReads = new Map<string,Response>();
  let subject = '';
  const transport: typeof fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    const options = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
    const authenticated = options.get('authorization') === auth;
    if (options.get('apikey') === config.serviceKey || options.get('authorization') === 'Bearer ' + config.serviceKey) {
      const rpc = url.pathname.slice('/rest/v1/rpc/'.length);
      if (url.origin !== destination || url.pathname !== '/rest/v1/rpc/' + rpc || url.search ||
          init?.method !== 'POST' || ![reads[operation].rpc,'company_workspace_overview'].includes(rpc)) {
        throw Error('DESTINATION_OPERATION_DENIED');
      }
      const args = JSON.parse(typeof init.body === 'string' ? init.body : '');
      if (!subject || args.p_auth_user_id !== subject ||
          (rpc === 'company_lead_conversation' && args.p_create !== false)) throw Error('DESTINATION_OPERATION_DENIED');
      // The service-only STABLE RPC accepts exactly these named reads and requires a read-only transaction.
      return pinnedFetch(destination + '/rest/v1/rpc/thawabet_inbox_readonly', {
        ...init, cache:'no-store', redirect:'error', body:JSON.stringify({p_operation:rpc,p_arguments:args}),
      });
    }
    const isUser = url.origin === config.centralUrl && url.pathname === '/auth/v1/user' && (!init?.method || init.method === 'GET');
    const access = ['/rest/v1/rpc/app_my_thawabet_access','/rest/v1/rpc/app_master_company_access'];
    const isGrant = init?.method === 'POST' && (([config.centralUrl,destination].includes(url.origin) && access.includes(url.pathname)) ||
      (url.origin === destination && url.pathname === '/rest/v1/rpc/company_business_binding'));
    if (!authenticated || !(isUser || isGrant) || url.search) throw Error('UNEXPECTED_IDENTITY_REQUEST');
    const key = JSON.stringify([url.href, init?.method || 'GET', options.get('apikey'), init?.body ?? null]);
    const earlier = identityReads.get(key);
    if (earlier) return earlier.clone();
    const response = await pinnedFetch(input, init);
    if (isUser && response.ok) {
      const user = await response.clone().json();
      if (typeof user?.id !== 'string' || !uuid.test(user.id) || !user.email_confirmed_at || (subject && user.id !== subject)) {
        return error(401, 'SIGN_IN_REQUIRED');
      }
      subject = user.id;
    }
    if (response.ok) identityReads.set(key, response.clone());
    return response;
  };

  const denied = await splitWorkspaceAccess('thawabet', request, config, transport);
  if (denied) return denied;
  const response = operation === 'lead-chat' ? await handleCustomer(request, config, transport)
    : operation === 'lead-inbox' || operation === 'chat' ? await handleCompanyReadModel(request, config, transport)
    : await handleCompanyChatParity(request, config, handleCompanyOverview, transport);
  if (!response.ok) {
    const status = response.status;
    if (status === 401) return error(401, 'SIGN_IN_REQUIRED');
    if (status === 403) return error(403, 'COMPANY_ACCESS_DENIED');
    if (status === 409) return error(409, 'CONVERSATION_CONFLICT');
    const body = await response.json().catch(() => null);
    if (status === 400 && body?.error === 'INVALID_FILTER') return error(400, 'INVALID_FILTER');
    return error(503, 'COMPANY_DATA_UNAVAILABLE');
  }
  const data = await response.json().catch(() => null);
  if (data?.company !== 'thawabet' || (operation === 'lead-chat' && data.conversationId !== null &&
      (typeof data.conversationId !== 'string' || !uuid.test(data.conversationId)))) return error(503, 'COMPANY_DATA_UNAVAILABLE');
  return Response.json(data, {headers});
}
