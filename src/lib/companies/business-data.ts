import 'server-only';
import {createClient} from '@supabase/supabase-js';
import {AccessError,authenticationFailureStatus} from '@/lib/security/access';
import {companyServices} from './catalog';
import type {requireCompanyAccess} from './access';
import {businessProject, businessRequestEnvironment, centralBusinessMode, centralBusinessProject, centralBusinessReadProject, centralTenantRequest, companyProjectRefs, nativeCentralIssuerConfigured} from './business-project';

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
  if (process.env.PROBASHLINK_DATABASE_MODE !== undefined) return null;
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
  // In legacy mode the explicitly configured THAWABET inbox owns its leads,
  // including any denial for an invalid or incomplete destination binding.
  if (!staged && readModel && actor.company === 'thawabet' && process.env.THAWABET_INBOX_DATA_MODE !== undefined) return null;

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

function fixedDashboardSource(company: Actor['company'], staged: boolean) {
  const prefix = company.toUpperCase();
  const source = process.env[prefix + '_MASTER_OVERVIEW_SOURCE'];
  if (!staged && (source === undefined || source === 'destination')) return false;
  const writes = process.env[prefix + '_DATA_WRITES_ENABLED'];
  if ((!staged && source !== 'central-company-gateway') || process.env[prefix + '_WORKSPACE_DATA_MODE'] !== undefined ||
      (writes !== undefined && writes !== 'false') || (staged && process.env[prefix + '_INBOX_DATA_MODE'] !== undefined)) {
    throw new AccessError(503, 'COMPANY_DATA_NOT_CONFIGURED');
  }
  return true;
}

async function fixedDashboardAuth() {
  const [{authConfiguration}, {ownerPilotOrigin}, {previewRuntime}] = await Promise.all([
    import('@/lib/security/auth-config'), import('@/lib/security/owner-pilot'), import('@/lib/security/preview-write-policy'),
  ]);
  if (previewRuntime(process.env) || process.env.VERCEL_ENV === 'preview') throw new AccessError(503, 'COMPANY_DATA_NOT_CONFIGURED');
  const config = await authConfiguration();
  if (config.preview || config.url !== ownerPilotOrigin) throw new AccessError(503, 'COMPANY_DATA_NOT_CONFIGURED');
  return config;
}

async function fixedDashboardGateway(actor: Actor, staged: boolean) {
  if (!fixedDashboardSource(actor.company,staged)) return null;
  const config = await fixedDashboardAuth();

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
      return config.url + '/functions/v1/' + (staged ? 'central-' : '') + companyServices[actor.company].functionPrefix + '-workspace';
    },
  };
}

async function centralMasterFinanceRead(actor: Actor, request: Request) {
  if (request.method !== 'GET' || process.env.PROBASHLINK_DATABASE_MODE !== undefined) return false;
  const {pathname,searchParams} = new URL(request.url);
  if (pathname !== '/api/master/company-finance' || searchParams.get('company') !== actor.company ||
      (searchParams.get('view') || 'finance') !== 'finance') return false;
  if (searchParams.getAll('company').length !== 1 || searchParams.getAll('view').length > 1 ||
      searchParams.getAll('country').length > 1) throw new AccessError(400,'INVALID_INPUT');
  const rollout = process.env.PROBASHLINK_DASHBOARD_READ_MODE;
  if (rollout !== undefined && rollout !== 'central-read-only') throw new AccessError(503,'COMPANY_DATA_NOT_CONFIGURED');
  if (!fixedDashboardSource(actor.company,rollout === 'central-read-only')) return false;
  if (actor.companyRole !== 'owner') throw new AccessError(403,'COMPANY_ACCESS_DENIED');
  await fixedDashboardAuth();
  return true;
}

/** Authenticate the session again on the selected project and enforce the verified agency grant. */
export async function companyBusinessData(actor: Actor, request: Request, finance?:{
  country:string;
  exactResponse:(input:RequestInfo|URL,init:RequestInit|undefined,response:Response)=>Promise<Response>;
}) {
  const centralRead = await centralDashboardRead(actor, request);
  if (centralRead) return centralRead;
  const financeRead = await centralMasterFinanceRead(actor,request);
  const {company, profile} = actor;
  const write = !['GET','HEAD','OPTIONS'].includes(request.method);
  let central: boolean;
  let config: ReturnType<typeof businessProject>;
  let settings: ReturnType<typeof businessRequestEnvironment>;
  try {
    central = financeRead || centralBusinessMode(process.env);
    settings = central ? {env:process.env,inboxOnly:false} : businessRequestEnvironment(company, request, process.env);
    if (financeRead) config = centralBusinessReadProject(settings.env);
    else config = central ? centralBusinessProject(write,settings.env) : businessProject(company,write,settings.env);
  } catch (error) {
    if (error instanceof Error && error.message === 'COMPANY_DATA_WRITES_DISABLED') throw new AccessError(403,error.message);
    throw new AccessError(503,'COMPANY_DATA_NOT_CONFIGURED');
  }
  if (!central && !nativeCentralIssuerConfigured(company,settings.env)) throw new AccessError(503,'COMPANY_DESTINATION_ISSUER_NOT_VERIFIED');
  if (central && /\/(send|calling)\/?$/.test(new URL(request.url).pathname)) throw new AccessError(503,'CENTRAL_CHANNEL_NOT_CONFIGURED');
  const {data:{session},error:sessionError} = await actor.supabase.auth.getSession();
  if (sessionError || !session?.access_token || session.user.id !== actor.user.id) {
    const status = authenticationFailureStatus(sessionError);
    throw new AccessError(status,status === 503 ? 'AUTH_UNAVAILABLE' : 'SIGN_IN_REQUIRED');
  }
  const {data:{user},error:authError} = await actor.supabase.auth.getUser(session.access_token);
  if (authError || user?.id !== actor.user.id) {
    const status = authenticationFailureStatus(authError);
    throw new AccessError(status,status === 503 ? 'AUTH_UNAVAILABLE' : 'SIGN_IN_REQUIRED');
  }
  const client = createClient(config.url, config.key, {
    accessToken: async () => session.access_token,
    global: {fetch: async (url, init) => {
      const target = new URL(url instanceof Request ? url.url : String(url));
      if (target.origin !== config.url || target.username || target.password) throw Error('COMPANY_DESTINATION_MISMATCH');
      if (central) {
        const bound = await centralTenantRequest(company,actor.user.id,url,init,companyServices[company].accessRpc,write,finance?.country);
        if (bound.href !== target.href) url = url instanceof Request ? new Request(bound,url) : bound;
      }
      const response=await fetch(url,{...init,cache:'no-store',redirect:'error',signal:init?.signal ?? AbortSignal.timeout(20000)});
      return finance ? finance.exactResponse(url,init,response) : response;
    }},
  });
  const denied = () => new AccessError(403,'COMPANY_ACCESS_DENIED');
  const delegated = profile.identityScope === 'management';
  if (central) {
    const {data:grant,error} = delegated ? await client.rpc('app_master_company_access',{p_company:company})
      : await client.rpc(companyServices[company].accessRpc);
    if (error) throw new AccessError(error.code === '42501' ? 403 : 503,'COMPANY_DATA_AUTHORIZATION_UNAVAILABLE');
    if (!grant || grant.company !== company || grant.role !== actor.companyRole ||
        (delegated ? grant.master !== true || grant.identityScope !== 'management' || grant.authUserId !== user.id ||
          grant.organizationId !== profile.organizationId || String(grant.staffId) !== profile.masterStaffId :
          grant.id == null || String(grant.id) !== profile.id)) throw denied();
    return {client,origin:config.url,publicKey:config.key,accessToken:session.access_token,edgeUrl(service:string) {
      if (service !== 'workspace') throw new AccessError(503,'CENTRAL_CHANNEL_NOT_CONFIGURED');
      return config.url + '/functions/v1/central-' + companyServices[company].functionPrefix + '-workspace';
    }};
  }
  const {data:binding,error} = await client.rpc('company_business_binding',{p_company:company});
  if (error) throw new AccessError(error.code === '42501' ? 403 : 503,'COMPANY_DATA_AUTHORIZATION_UNAVAILABLE');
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
    if (settings.inboxOnly) {
      if (service !== 'workspace') throw new AccessError(403,'COMPANY_ACCESS_DENIED');
      return config.url + '/functions/v1/company-inbox-readonly';
    }
    if (!['workspace','whatsapp','messenger','ai'].includes(service)) throw new AccessError(400,'INVALID_COMPANY_SERVICE');
    return config.url + '/functions/v1/' + companyServices[company].functionPrefix + '-' + service;
  };
  return {client, origin:config.url, publicKey:config.key, accessToken:session.access_token, edgeUrl};
}

/** Only these GET routes may use the verified snapshot Edge. Record access is checked on each call there. */
export async function companyWorkspaceReader(actor: Actor, request: Request) {
  if (process.env.PROBASHLINK_DATABASE_MODE !== undefined || process.env.PROBASHLINK_DASHBOARD_READ_MODE !== undefined || actor.company !== 'thawabet' || request.method !== 'GET' ||
      process.env.THAWABET_INBOX_DATA_MODE !== 'verified-snapshot-read-only') return companyBusinessData(actor, request);
  const settings = businessRequestEnvironment(actor.company, request, process.env);
  if (!settings.inboxOnly) return companyBusinessData(actor, request);
  if (actor.profile.identityScope !== 'company' || !['staff','admin'].includes(actor.companyRole)) {
    throw new AccessError(403, 'COMPANY_ACCESS_DENIED');
  }
  let config: ReturnType<typeof businessProject>;
  try { config = businessProject(actor.company, false, settings.env); }
  catch { throw new AccessError(503, 'COMPANY_DATA_NOT_CONFIGURED'); }
  const {data:{session}, error} = await actor.supabase.auth.getSession();
  if (error || !session || session.user.id !== actor.user.id) {
    const status = authenticationFailureStatus(error);
    throw new AccessError(status, status === 503 ? 'AUTH_UNAVAILABLE' : 'SIGN_IN_REQUIRED');
  }
  return {
    publicKey: config.key, accessToken: session.access_token,
    edgeUrl(service: string) {
      if (service !== 'workspace') throw new AccessError(403, 'COMPANY_ACCESS_DENIED');
      return config.url + '/functions/v1/thawabet-inbox-snapshot';
    },
  };
}
