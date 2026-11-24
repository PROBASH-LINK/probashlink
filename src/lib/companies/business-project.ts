import type {IsolatedCompanyId} from './catalog';
import {publicAuthConfiguration} from '../security/public-auth-config';

export const companyProjectRefs = {
  thawabet: 'yuiwevtkskpnadgxshoz',
  srp: 'ubeopzisaiymwguqchvm',
  mahmuda: 'pkvklrqjievifymscozs',
  ayman: 'xwrkcgiqbeksczvwqgux',
} as const;

export const centralBusinessOrigin = 'https://qxuxaymcsrjpzjserwzd.supabase.co';

export function centralBusinessMode(env: NodeJS.ProcessEnv) {
  if (env.PROBASHLINK_DATABASE_MODE === undefined) return false;
  if (env.PROBASHLINK_DATABASE_MODE !== 'central' || env.PROBASHLINK_DASHBOARD_READ_MODE !== undefined) {
    throw Error('COMPANY_DATA_NOT_CONFIGURED');
  }
  return true;
}

export function centralBusinessProject(write: boolean, env: NodeJS.ProcessEnv) {
  if (!centralBusinessMode(env) || env.NEXT_PUBLIC_SUPABASE_URL !== centralBusinessOrigin) throw Error('COMPANY_DATA_NOT_CONFIGURED');
  if (write && (env.PROBASHLINK_CENTRAL_WRITES_ENABLED !== 'true' || env.VERCEL_ENV === 'preview' ||
      env.APP_ENV === 'isolated' || env.UPGRADE_PREVIEW === 'true')) throw Error('COMPANY_DATA_WRITES_DISABLED');
  return centralBusinessReadProject(env);
}

export function centralBusinessReadProject(env: NodeJS.ProcessEnv) {
  if (env.NEXT_PUBLIC_SUPABASE_URL !== centralBusinessOrigin) throw Error('COMPANY_DATA_NOT_CONFIGURED');
  return publicAuthConfiguration({url:centralBusinessOrigin, publishableKey:env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    anonKey:env.NEXT_PUBLIC_SUPABASE_ANON_KEY});
}

// Route adapters use the caller JWT. Restrict its transport to the selected tenant as well:
// the same person can legitimately hold memberships in more than one company.
const centralScopedReads = new Set([
  'app_master_company_access','master_company_finance_read','probashlink_finance_document',
  'app_central_service_read','app_central_service_document_path','app_medical_payment_context','app_medical_payment_company_list',
  'app_medical_payment_get','app_medical_payment_document','app_medical_entry_status','app_medical_entry_saved',
  'app_paid_service_context','app_paid_service_payment_binding','app_paid_service_passports','app_paid_service_requests',
  'app_paid_service_document_path','app_paid_service_upload_check','app_passport_reader_actor','app_passport_reader_file',
  'app_passport_reader_record','app_passport_reader_saved','app_operations_document','app_operations_passport_page',
  'app_operations_registration_options','app_operations_attachment_capabilities','app_operations_work',
]);
const centralScopedWrites = new Set([
  'master_company_finance_save','app_central_service_command','app_paid_service_create','app_paid_service_work_status',
  'app_operations_work_update','app_operations_register_passport','app_operations_register_with_scan','app_operations_passport_attach',
  'app_medical_entry_register','app_medical_payment_register','app_medical_payment_create','app_medical_payment_complete',
  'app_passport_reader_register','probashlink_passport_reader_reserve',
]);

export async function centralTenantRequest(
  company:IsolatedCompanyId, subject:string, input:RequestInfo|URL, init:RequestInit|undefined, accessRpc:string, writeAllowed:boolean,
  financeCountry?:string,
) {
  const url = new URL(input instanceof Request ? input.url : String(input));
  const denied = () => Error('COMPANY_ACCESS_DENIED');
  if (url.origin !== centralBusinessOrigin || url.username || url.password || url.hash) throw denied();
  const method = init?.method ?? (input instanceof Request ? input.method : 'GET');
  const rpc = /^\/rest\/v1\/rpc\/([a-z][a-z0-9_]*)$/.exec(url.pathname)?.[1];
  if (rpc) {
    if (method !== 'POST' || url.search) throw denied();
    const body = init?.body ?? (input instanceof Request ? await input.clone().text() : null);
    const args = body == null ? {} : typeof body === 'string' ? JSON.parse(body) : null;
    if (!args || typeof args !== 'object' || Array.isArray(args) ||
        ('p_company' in args && args.p_company !== company) || ('p_actor' in args && args.p_actor !== subject)) throw denied();
    if (rpc === accessRpc) return url;
    // Enumerate the tenant-specific routines called by the website. A matching
    // tenant prefix alone does not establish the purpose or privileges of a routine.
    if (company === 'thawabet') {
      if (['app_thawabet_chat_inbox','app_thawabet_navigation_counts','thawabet_receipts_read'].includes(rpc)) return url;
      if (writeAllowed && rpc === 'thawabet_receipts_save') return url;
    }
    if (company === 'mahmuda' || company === 'ayman') {
      const prefix = 'app_' + company + '_';
      if (['finance_read','passport_profile_read','work_categories_read'].some(name => rpc === prefix + name)) return url;
      if (writeAllowed && ['finance_command','passport_profile_save','work_categories_save'].some(name => rpc === prefix + name)) return url;
    }
    if (args.p_company !== company) throw denied();
    if (rpc === 'master_company_finance_receipts') {
      if (!financeCountry || args.p_country !== financeCountry || Object.keys(args).length !== 2) throw denied();
      return url;
    }
    // These reservations would require a later generic service-role upload. Keep the
    // workflow closed before it creates a partial order or changes its revision.
    if (rpc === 'app_central_service_command' && args.p_command === 'reserve_document') throw denied();
    if (rpc === 'probashlink_staff_account') {
      if (args.p_update !== false && !(writeAllowed && args.p_update === true)) throw denied();
    } else if (!centralScopedReads.has(rpc) && !(writeAllowed && centralScopedWrites.has(rpc))) throw denied();
    return url;
  }
  const bucket = company === 'thawabet' ? 'thawabet-receipts' : company + '-operations';
  if (method === 'POST' && (url.pathname.startsWith('/storage/v1/object/sign/'+bucket+'/') ||
      (writeAllowed && url.pathname.startsWith('/storage/v1/object/upload/sign/'+bucket+'/')))) return url;
  const workspace = (company === 'thawabet' ? 'company' : company) + '-workspace';
  if (method !== 'GET' || url.pathname !== '/functions/v1/'+workspace) throw denied();
  url.pathname = '/functions/v1/central-'+workspace;
  return url;
}

export function companyDataOrigin(company: IsolatedCompanyId) {
  if (!Object.hasOwn(companyProjectRefs, company)) throw Error('COMPANY_DATA_NOT_CONFIGURED');
  return `https://${companyProjectRefs[company]}.supabase.co`;
}

const inboxViews = new Set(['chat-inbox', 'lead-inbox', 'chat', 'chat-receipts', 'chat-context']);

// These private reads can move independently of Master reporting, the public channel and writes.
export function businessRequestEnvironment(company: IsolatedCompanyId, request: Request, env: NodeJS.ProcessEnv) {
  const standard = {env, inboxOnly: false};
  if (company !== 'thawabet' || env.THAWABET_INBOX_DATA_MODE === undefined) return standard;
  const {pathname, searchParams} = new URL(request.url);
  const leadChat = pathname === '/api/companies/thawabet/lead-chat';
  if (leadChat && request.method === 'POST') throw Error('COMPANY_DATA_WRITES_DISABLED');
  if (request.method !== 'GET') return standard;
  const views = searchParams.getAll('view');
  const listOrHistory = pathname === '/api/companies/thawabet/read-model' && views.length === 1 && inboxViews.has(views[0]);
  if (!listOrHistory && !leadChat) return standard;
  if (!['destination-read-only','verified-snapshot-read-only'].includes(env.THAWABET_INBOX_DATA_MODE)) throw Error('COMPANY_DATA_NOT_CONFIGURED');
  return {
    inboxOnly: true,
    env: {
      ...env,
      THAWABET_WORKSPACE_DATA_MODE: 'destination',
      THAWABET_DATA_URL: companyDataOrigin(company),
      THAWABET_DATA_PUBLIC_KEY: env.THAWABET_INBOX_DATA_PUBLIC_KEY,
      THAWABET_VERIFIED_CENTRAL_ISSUER: env.THAWABET_INBOX_VERIFIED_CENTRAL_ISSUER,
      THAWABET_DATA_WRITES_ENABLED: 'false',
    },
  };
}

export function businessProject(company: IsolatedCompanyId, write: boolean, env: NodeJS.ProcessEnv) {
  // This function is the physical secondary-project adapter. A stale per-agency flag cannot reopen it.
  if (centralBusinessMode(env)) throw Error('COMPANY_DATA_NOT_CONFIGURED');
  const prefix = company.toUpperCase();
  const origin = companyDataOrigin(company);
  if (env[prefix + '_WORKSPACE_DATA_MODE'] !== 'destination' || env[prefix + '_DATA_URL'] !== origin) {
    throw Error('COMPANY_DATA_NOT_CONFIGURED');
  }
  if (write && env[prefix + '_DATA_WRITES_ENABLED'] !== 'true') throw Error('COMPANY_DATA_WRITES_DISABLED');
  const config = publicAuthConfiguration({url: origin, publishableKey: env[prefix + '_DATA_PUBLIC_KEY']});
  if (config.key === env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() || config.key === env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim()) {
    throw Error('COMPANY_DATA_NOT_CONFIGURED');
  }
  return config;
}


// Set this only after the destination issuer acceptance and its authenticated ACLs
// have been independently reviewed. The separately restricted gateway needs no issuer enrollment.
export function nativeCentralIssuerConfigured(company: IsolatedCompanyId, env: NodeJS.ProcessEnv) {
  return env[company.toUpperCase() + '_VERIFIED_CENTRAL_ISSUER'] === 'https://qxuxaymcsrjpzjserwzd.supabase.co/auth/v1';
}
