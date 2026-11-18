import 'server-only';
import {createClient} from '@supabase/supabase-js';
import {AccessError} from '@/lib/security/access';
import {ownerPilotOrigin} from '@/lib/security/owner-pilot';
import {previewRuntime} from '@/lib/security/preview-write-policy';
import {businessProject, companyProjectRefs} from './business-project';
import {isCompanyId, type CompanyId, type IsolatedCompanyId} from './catalog';

/** Privileged transport only. Callers must authorize the actor and record before using it. */
export function companyBusinessService(company: CompanyId, write: boolean) {
  return verifiedService(company, write, process.env);
}

/** Called only after the finance RPC grants this specific document and path. */
export function companyFinanceStorage(company: 'mahmuda' | 'ayman', write: boolean) {
  const prefix = company.toUpperCase();
  const env = process.env;
  if (env[prefix + '_FINANCE_AUTH_MODE'] !== 'central-gateway') {
    return companyBusinessService(company, write).storage;
  }
  if (env[prefix + '_FINANCE_ENABLED'] !== 'true') throw new AccessError(503, 'COMPANY_SERVICE_NOT_CONFIGURED');
  const financeEnv = {...env, [prefix + '_WORKSPACE_DATA_MODE']: 'destination',
    [prefix + '_DATA_WRITES_ENABLED']: env[prefix + '_FINANCE_WRITES_ENABLED']};
  return verifiedService(company, write, financeEnv).storage;
}

export function companyMasterWorkspaceService(company:IsolatedCompanyId,write:boolean) {
  const prefix=company.toUpperCase();
  const env=process.env;
  if(env[prefix+'_MASTER_WORKSPACE_MODE']!=='bound-master')throw new AccessError(503,'MASTER_WORKSPACE_NOT_CONFIGURED');
  return verifiedService(company,write,{...env,[prefix+'_WORKSPACE_DATA_MODE']:'destination',
    [prefix+'_DATA_WRITES_ENABLED']:env[prefix+'_MASTER_WORKSPACE_WRITES_ENABLED']});
}

function verifiedService(company: CompanyId, write: boolean, env: NodeJS.ProcessEnv) {
  const unavailable = () => new AccessError(503, 'COMPANY_SERVICE_NOT_CONFIGURED');
  if (!isCompanyId(company)) throw unavailable();
  if (write && (previewRuntime(env) || env.VERCEL_ENV === 'preview')) throw new AccessError(403, 'PREVIEW_READ_ONLY');
  let origin: string;
  let key: string | undefined;
  if (company === 'alislah') {
    if (env.NEXT_PUBLIC_SUPABASE_URL !== ownerPilotOrigin) throw unavailable();
    origin = ownerPilotOrigin;
    key = env.SUPABASE_SERVICE_ROLE_KEY;
    if (key && !key.startsWith('sb_secret_')) {
      const parts=key.split('.');
      try {
        const claims=JSON.parse(Buffer.from(parts[1] ?? '', 'base64url').toString('utf8'));
        if (parts.length!==3 || claims.role!=='service_role' || claims.ref!==new URL(origin).hostname.split('.')[0]) throw unavailable();
      } catch { throw unavailable(); }
    }
  } else {
    try { origin = businessProject(company, write, env).url; }
    catch (error) {
      if (error instanceof Error && error.message === 'COMPANY_DATA_WRITES_DISABLED') throw new AccessError(403, error.message);
      throw unavailable();
    }
    key = env[company.toUpperCase() + '_DATA_SERVICE_ROLE_KEY'];
    if (!key?.startsWith('sb_secret_') || key === env.SUPABASE_SERVICE_ROLE_KEY ||
        Object.keys(companyProjectRefs).some(id => id !== company && env[id.toUpperCase() + '_DATA_SERVICE_ROLE_KEY'] === key)) throw unavailable();
  }
  if (!key || /\s/.test(key) || key === env.NEXT_PUBLIC_SUPABASE_ANON_KEY || key === env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) throw unavailable();
  return createClient(origin, key, {
    auth: {persistSession:false, autoRefreshToken:false, detectSessionInUrl:false},
    global: {fetch: (input, init) => {
      const url = new URL(input instanceof Request ? input.url : String(input));
      if (url.origin !== origin || url.username || url.password) throw unavailable();
      const headers = new Headers(init?.headers);
      if (key.startsWith('sb_secret_') && headers.get('authorization') === 'Bearer ' + key) headers.delete('authorization');
      return fetch(input, {...init, headers, cache:'no-store', redirect:'error', signal:init?.signal ?? AbortSignal.timeout(20000)});
    }},
  });
}
