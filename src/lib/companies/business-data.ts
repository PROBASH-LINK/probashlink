import 'server-only';
import {createClient} from '@supabase/supabase-js';
import {AccessError,authenticationFailureStatus} from '@/lib/security/access';
import {companyServices} from './catalog';
import type {requireCompanyAccess} from './access';
import {businessProject, companyProjectRefs, nativeCentralIssuerConfigured} from './business-project';

type Actor = Awaited<ReturnType<typeof requireCompanyAccess>>;

// The aggregate compatibility route predates the four Central-only Edge entrypoints.
const inboxReadFilters: Record<string, readonly string[]> = {
  'lead-inbox': ['page','status','search','country','lead_status','id','history'],
  'chat-inbox': ['q','channel','inbox','staff','stage','cursor','limit','conversation'],
  'chat': ['conversation','before','before_id'],
  'chat-receipts': ['conversation','ids'],
  'chat-context': ['conversation'],
};

const historicalInboxActions = new Set([
  'lead-chat','lead-center','customer','followups','group','send','messaging','group-reactions','conversation-reactions',
]);

async function centralDashboardRead(actor: Actor, request: Request) {
  if (process.env.PROBASHLINK_DATABASE_MODE !== undefined && process.env.PROBASHLINK_DASHBOARD_READ_MODE !== undefined) {
    throw new AccessError(503, 'COMPANY_DATA_NOT_CONFIGURED');
  }
  const {pathname, searchParams} = new URL(request.url);
  const root = '/api/companies/' + actor.company + '/';
  if (!pathname.startsWith(root)) return null;
  const route = pathname.slice(root.length);
  const rollout = process.env.PROBASHLINK_DASHBOARD_READ_MODE;
  if (rollout !== undefined && rollout !== 'central-read-only') throw new AccessError(503, 'COMPANY_DATA_NOT_CONFIGURED');
  const staged = rollout === 'central-read-only';
  if (request.method !== 'GET') {
    if (staged && !['HEAD','OPTIONS'].includes(request.method) && historicalInboxActions.has(route)) {
      throw new AccessError(403, 'COMPANY_DATA_WRITES_DISABLED');
    }
    return null;
  }
  const aggregate = (route === 'overview' || route === 'report') && !searchParams.size;
  const view = searchParams.get('view') ?? '';
  const readModel = route === 'read-model' && Object.hasOwn(inboxReadFilters,view) &&
    [...searchParams.keys()].every(key => (key === 'view' || inboxReadFilters[view].includes(key)) && searchParams.getAll(key).length === 1);
  const existingChat = route === 'lead-chat' && searchParams.size === 1 && /^[1-9]\d{0,14}$/.test(searchParams.get('id') ?? '');
  if (!(aggregate || (readModel && (staged || view === 'lead-inbox')) || (staged && existingChat))) return null;

  return fixedDashboardGateway(actor,staged);
}

// The aggregate management route has its own URL. Its verified company actor
// selects the same fixed report gateway as the individual agency dashboard.
export async function stagedPortalReportGateway(actor: Actor, request: Request) {
  const mode = process.env.PROBASHLINK_DASHBOARD_READ_MODE;
  if (mode === undefined) return null;
  if (mode !== 'central-read-only' || process.env.PROBASHLINK_DATABASE_MODE !== undefined) {
    throw new AccessError(503, 'COMPANY_DATA_NOT_CONFIGURED');
  }
  if (request.method !== 'GET') throw new AccessError(403, 'COMPANY_ACCESS_DENIED');
  return fixedDashboardGateway(actor,true);
}

async function fixedDashboardGateway(actor: Actor, staged: boolean) {
  const prefix = actor.company.toUpperCase();
  const source = process.env[prefix + '_MASTER_OVERVIEW_SOURCE'];
  if (!staged && (source === undefined || source === 'destination')) return null;
  const writes = process.env[prefix + '_DATA_WRITES_ENABLED'];
  if ((!staged && source !== 'central-company-gateway') || process.env[prefix + '_WORKSPACE_DATA_MODE'] !== undefined ||
      (writes !== undefined && writes !== 'false') || (staged && process.env[prefix + '_INBOX_DATA_MODE'] !== undefined)) {
    throw new AccessError(503, 'COMPANY_DATA_NOT_CONFIGURED');
  }

  const [{authConfiguration}, {ownerPilotOrigin}, {previewRuntime}] = await Promise.all([
    import('@/lib/security/auth-config'), import('@/lib/security/owner-pilot'), import('@/lib/security/preview-write-policy'),
  ]);
  if (previewRuntime(process.env) || process.env.VERCEL_ENV === 'preview') throw new AccessError(503, 'COMPANY_DATA_NOT_CONFIGURED');
  const config = await authConfiguration();
  if (config.preview || config.url !== ownerPilotOrigin) throw new AccessError(503, 'COMPANY_DATA_NOT_CONFIGURED');

  const {data: {session}, error: sessionError} = await actor.supabase.auth.getSession();
  if (sessionError || !session?.access_token || session.user.id !== actor.user.id) {
    const status = authenticationFailureStatus(sessionError);
    throw new AccessError(status, status === 503 ? 'AUTH_UNAVAILABLE' : 'SIGN_IN_REQUIRED');
  }
  const {data: {user}, error} = await actor.supabase.auth.getUser(session.access_token);
  if (error || user?.id !== actor.user.id) {
    const status = authenticationFailureStatus(error);
    throw new AccessError(status, status === 503 ? 'AUTH_UNAVAILABLE' : 'SIGN_IN_REQUIRED');
  }

  return {
    origin: config.url, publicKey: config.key, accessToken: session.access_token,
    // These handlers use the fixed Edge service. No unrestricted database client is authorized here.
    get client(): never { throw new AccessError(403, 'COMPANY_ACCESS_DENIED'); },
    edgeUrl(service: string) {
      if (service !== 'workspace') throw new AccessError(403, 'COMPANY_ACCESS_DENIED');
      return ownerPilotOrigin + '/functions/v1/' + (staged ? 'central-' : '') + companyServices[actor.company].functionPrefix + '-workspace';
    },
  };
}

/** The destination verifies the bearer and independently grants record access in its own RPCs/RLS. */
export async function companyBusinessData(actor: Actor, request: Request) {
  const centralRead = await centralDashboardRead(actor, request);
  if (centralRead) return centralRead;
  const {company, profile} = actor;
  let config;
  try {
    config = businessProject(company, !['GET','HEAD','OPTIONS'].includes(request.method), process.env);
  } catch (error) {
    if (error instanceof Error && error.message === 'COMPANY_DATA_WRITES_DISABLED') throw new AccessError(403,error.message);
    throw new AccessError(503,'COMPANY_DATA_NOT_CONFIGURED');
  }
  if (!nativeCentralIssuerConfigured(company,process.env)) throw new AccessError(503,'COMPANY_DESTINATION_ISSUER_NOT_VERIFIED');
  const {data:{session}} = await actor.supabase.auth.getSession();
  if (!session || session.user.id !== actor.user.id) throw new AccessError(401,'SIGN_IN_REQUIRED');
  const {data:{user},error:authError} = await actor.supabase.auth.getUser(session.access_token);
  if (authError || user?.id !== actor.user.id) {
    const status = authenticationFailureStatus(authError);
    throw new AccessError(status,status === 503 ? 'AUTH_UNAVAILABLE' : 'SIGN_IN_REQUIRED');
  }
  const client = createClient(config.url, config.key, {
    accessToken: async () => session.access_token,
    global: {fetch: (url, init) => {
      const target = new URL(url instanceof Request ? url.url : String(url));
      if (target.origin !== config.url) throw Error('COMPANY_DESTINATION_MISMATCH');
      return fetch(url,{...init,cache:'no-store',redirect:'error',signal:init?.signal ?? AbortSignal.timeout(20000)});
    }},
  });
  const denied = () => new AccessError(403,'COMPANY_ACCESS_DENIED');
  const {data:binding,error} = await client.rpc('company_business_binding',{p_company:company});
  if (error) throw new AccessError(error.code === '42501' ? 403 : 503,'COMPANY_DATA_AUTHORIZATION_UNAVAILABLE');
  const delegated = profile.identityScope === 'management';
  if (!binding || binding.company !== company || binding.project_ref !== companyProjectRefs[company] ||
      binding.subject !== user.id || binding.identity_scope !== profile.identityScope ||
      binding.company_role !== actor.companyRole || binding.central_staff !== (delegated ? profile.masterStaffId : profile.id) ||
      (delegated && binding.central_org !== profile.organizationId)) throw denied();
  const local = delegated ? await client.rpc('app_master_company_access',{p_company:company})
                          : await client.rpc(companyServices[company].accessRpc);
  if (local.error) throw new AccessError(local.error.code === '42501' ? 403 : 503,'COMPANY_DATA_AUTHORIZATION_UNAVAILABLE');
  const grant = local.data;
  if (!grant || grant.company !== company || grant.role !== actor.companyRole ||
      String(delegated ? grant.staffId : grant.id) !== binding.target_staff ||
      (delegated && (grant.master !== true || grant.identityScope !== 'management' ||
        grant.authUserId !== user.id || grant.organizationId !== binding.target_org))) throw denied();
  const edgeUrl = (service: string) => {
    if (!['workspace','whatsapp','messenger','ai'].includes(service)) throw new AccessError(400,'INVALID_COMPANY_SERVICE');
    return config.url + '/functions/v1/' + companyServices[company].functionPrefix + '-' + service;
  };
  return {client, origin:config.url, publicKey:config.key, accessToken:session.access_token, edgeUrl};
}
