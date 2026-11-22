import {gatewayConfig, workspaceTransport} from '../_shared/agency-gateway.ts';
import {pageQuery} from '../company-workspace/chat-parity.ts';

const destination = 'https://yuiwevtkskpnadgxshoz.supabase.co';
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const idPattern = /^[1-9]\d{0,15}$/;
const privateHeaders = {'Cache-Control': 'private, no-store', Vary: 'Authorization'};
const response = (status: number, data: unknown) => Response.json(data, {status, headers: privateHeaders});
const failure = (status: number, error: string) => response(status, {error});

function readOperation(q: URLSearchParams) {
  const view = q.get('view');
  if (view === 'chat-inbox') return {operation:'company_chat_inbox_page', args:{p_data:pageQuery(q)}};
  const allowed = view === 'lead-inbox' ? ['id','status','search','country','lead_status','page','history']
    : view === 'lead-chat' ? ['id'] : view === 'chat-receipts' ? ['conversation','ids']
    : view === 'chat-context' ? ['conversation'] : view === 'chat' ? ['conversation','before','before_id'] : null;
  if (!allowed) throw Error('UNSUPPORTED_VIEW');
  for (const key of q.keys()) if ((key !== 'view' && !allowed.includes(key)) || q.getAll(key).length !== 1) throw Error('INVALID_FILTER');
  if (view === 'lead-chat' || q.has('id')) {
    const id = q.get('id') ?? '';
    if (!idPattern.test(id) || !Number.isSafeInteger(Number(id))) throw Error('INVALID_FILTER');
    if (view === 'lead-chat') return {operation:'company_lead_conversation',args:{p_lead_id:Number(id),p_create:false}};
  }
  if (view === 'lead-inbox') {
    if ((q.has('history') && (q.get('history') !== '1' || !q.has('id'))) ||
      (q.has('page') && !/^\d{1,5}$/.test(q.get('page')!)) ||
      ['search','country','lead_status'].some(key=>(q.get(key) ?? '').length>120) ||
      (q.has('status') && !['all','new','today','overdue'].includes(q.get('status')!))) throw Error('INVALID_FILTER');
    const filters = Object.fromEntries([...q].filter(([k])=>k!=='view' && k!=='history'));
    if (q.has('history')) filters.view = 'history';
    return {operation:'company_lead_inbox',args:{p_filters:filters}};
  }
  const conversation = q.get('conversation');
  if (!uuid.test(conversation ?? '')) throw Error('INVALID_FILTER');
  if (view === 'chat-context') return {operation:'company_chat_context_extras',args:{p_conversation_id:conversation}};
  if (view === 'chat-receipts') {
    const ids = (q.get('ids') ?? '').split(',');
    if (ids.length > 100 || new Set(ids).size !== ids.length || ids.some(id=>!uuid.test(id))) throw Error('INVALID_FILTER');
    return {operation:'company_chat_receipts',args:{p_conversation_id:conversation,p_ids:ids}};
  }
  const before = q.get('before'), beforeId = q.get('before_id');
  if ((before === null) !== (beforeId === null) || (before !== null &&
      (before.length>40 || !Number.isFinite(Date.parse(before)) || !uuid.test(beforeId!)))) throw Error('INVALID_FILTER');
  return {operation:'company_chat_snapshot',args:{p_conversation_id:conversation,p_before:before,p_before_id:beforeId}};
}

export async function readThawabetSnapshot(request: Request, getEnv: (key: string)=>string|undefined, transport: typeof fetch = fetch) {
  if (request.method !== 'GET') return failure(405,'METHOD_NOT_ALLOWED');
  const cfg = gatewayConfig('thawabet',getEnv,'');
  if (!cfg || cfg.databaseUrl !== destination) return failure(503,'COMPANY_DATA_NOT_CONFIGURED');
  const bearer = request.headers.get('authorization') ?? '';
  if (!/^Bearer [a-zA-Z0-9._-]{1,9993}$/.test(bearer) || bearer === 'Bearer '+cfg.serviceKey) return failure(401,'SIGN_IN_REQUIRED');
  const query = new URL(request.url).searchParams;
  let reader: ReturnType<typeof readOperation>;
  try { reader = readOperation(query); } catch(error) {
    return error instanceof Error && error.message === 'UNSUPPORTED_VIEW'
      ? failure(403,'COMPANY_ACCESS_DENIED') : failure(400,'INVALID_FILTER');
  }
  try {
    const identityHeaders = {apikey:cfg.centralPublicKey, Authorization:bearer, 'Content-Type':'application/json'};
    const options = {headers:identityHeaders, cache:'no-store' as const, redirect:'error' as const};
    const userResponse = await transport(cfg.centralUrl+'/auth/v1/user',{...options, signal:AbortSignal.timeout(8000)});
    if (!userResponse.ok) return [401,403].includes(userResponse.status) ? failure(401,'SIGN_IN_REQUIRED') : failure(503,'AUTH_UNAVAILABLE');
    const user = await userResponse.json();
    if (!uuid.test(user?.id ?? '') || !user.email_confirmed_at) return failure(401,'SIGN_IN_REQUIRED');
    const rpc = (name: string) => transport(cfg.centralUrl+'/rest/v1/rpc/'+name,
      {...options,method:'POST',body:'{}',signal:AbortSignal.timeout(8000)});
    const [granted,onboarding] = await Promise.all([rpc('app_my_thawabet_access'),rpc('app_employee_onboarding_status')]);
    if (granted.status===401 || onboarding.status===401) return failure(401,'SIGN_IN_REQUIRED');
    if (granted.status===403 || onboarding.status===403) return failure(403,'COMPANY_ACCESS_DENIED');
    if (!granted.ok || !onboarding.ok) return failure(503,'COMPANY_DATA_AUTHORIZATION_UNAVAILABLE');
    const member = await granted.json();
    if (await onboarding.json() !== 'ready' || member?.company !== 'thawabet' ||
       !['admin','staff'].includes(member.role) || !idPattern.test(String(member.id)) ||
       !Number.isSafeInteger(Number(member.id))) return failure(403,'COMPANY_ACCESS_DENIED');
    // Quarantine the entire immutable checkpoint if Central ownership changes mid-read.
    async function ownershipDigest() {
      const res = await rpc('app_thawabet_snapshot_ownership');
      if (!res.ok) return null;
      const state = await res.json();
      return state?.company === 'thawabet' && state.role === member.role && state.staff_id === String(member.id) && typeof state.sha256 === 'string' &&
        /^[a-f0-9]{64}$/.test(state.sha256) ? state.sha256 as string : null;
    }
    const before = await ownershipDigest();
    if (!before) return failure(503,'SNAPSHOT_OWNERSHIP_UNVERIFIED');
    const args = {p_auth_user_id:user.id,p_central_role:member.role,p_central_staff:String(member.id),
      p_operation:reader.operation,p_arguments:{...reader.args,p_ownership_sha256:before}};
    const upstream = await workspaceTransport(cfg,transport)(destination+'/rest/v1/rpc/thawabet_snapshot_readonly',{
      method:'POST',headers:{apikey:cfg.serviceKey,Authorization:'Bearer '+cfg.serviceKey,'Content-Type':'application/json'},
      body:JSON.stringify(args),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(18000),
    });
    const result = await upstream.json();
    if (!upstream.ok) {
      if (result?.code === '40001') return failure(409,'CONVERSATION_CONFLICT');
      if (result?.code === '42501') return failure(403,'COMPANY_ACCESS_DENIED');
      if (['22023','22007','22008','22P02'].includes(result?.code)) return failure(400,'INVALID_FILTER');
      return failure(503,'COMPANY_DATA_UNAVAILABLE');
    }
    if (query.get('view') === 'chat-inbox' && (result?.draftScope?.company !== 'thawabet' ||
        result.draftScope.userId !== user.id || result.actor?.admin !== (member.role === 'admin'))) {
      return failure(503,'COMPANY_DATA_AUTHORIZATION_UNAVAILABLE');
    }
    if (result?.company !== 'thawabet' || typeof result.asOf !== 'string' || !Number.isFinite(Date.parse(result.asOf)) || (query.has('conversation') && query.get('view') !== 'chat-inbox' &&
        result.conversationId !== query.get('conversation')) || (query.get('view') === 'lead-chat' &&
        result.conversationId !== null && !uuid.test(result.conversationId ?? ''))) return failure(503,'COMPANY_DATA_UNAVAILABLE');
    if (await ownershipDigest() !== before) return failure(503,'SNAPSHOT_OWNERSHIP_UNVERIFIED');
    return response(200,result);
  } catch { return failure(503,'COMPANY_DATA_UNAVAILABLE'); }
}
