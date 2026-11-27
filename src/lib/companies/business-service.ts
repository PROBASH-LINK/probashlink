import 'server-only';
import type {exactFinanceResponse} from '@/lib/company-finance/exact-response';
import {createClient} from '@supabase/supabase-js';
import {AccessError} from '@/lib/security/access';
import {ownerPilotOrigin} from '@/lib/security/owner-pilot';
import {previewRuntime} from '@/lib/security/preview-write-policy';
import {businessProject, companyProjectRefs} from './business-project';
import {isCompanyId, type CompanyId, type IsolatedCompanyId} from './catalog';
import type {companyFinanceActor} from './finance-actor';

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

/** Read one object after a caller-JWT RPC resolved the finance service, document, company and digest. */
export async function readCentralFinanceProof(
  actor:Awaited<ReturnType<typeof companyFinanceActor>>, serviceId:string, documentId:string,
) {
  const company = actor.company;
  if (process.env.PROBASHLINK_DATABASE_MODE !== 'central') throw new AccessError(503,'COMPANY_SERVICE_NOT_CONFIGURED');
  const denied = () => new AccessError(403,'DOCUMENT_ACCESS_DENIED');
  const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
  if (!uuid.test(serviceId) || !uuid.test(documentId)) throw denied();
  const checked = async () => {
    const {data,error} = await actor.client.rpc('probashlink_finance_document',{p_company:company,p_service:serviceId,p_document:documentId});
    if (error) throw new AccessError(error.code === '42501' ? 403 : 503,'DOCUMENT_ACCESS_UNAVAILABLE');
    const record = data as {id?:unknown;bucket?:unknown;path?:unknown;mime?:unknown;size?:unknown;sha256?:unknown}|null;
    const ext = record?.mime === 'application/pdf' ? 'pdf' : record?.mime === 'image/png' ? 'png' : record?.mime === 'image/jpeg' ? 'jpg' : null;
    if (!record || record.id !== documentId || record.bucket !== company+'-finance-documents' || !ext ||
        record.path !== company+'/'+serviceId.toLowerCase()+'/'+documentId.toLowerCase()+'.'+ext ||
        typeof record.size !== 'number' || !Number.isSafeInteger(record.size) || record.size < 8 || record.size > 5242880 ||
        typeof record.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(record.sha256)) throw denied();
    return {bucket:record.bucket,path:record.path,mime:record.mime as string,size:record.size,sha256:record.sha256,extension:ext};
  };
  const record = await checked();
  const {data,error} = await verifiedService('alislah',false,process.env).storage.from(record.bucket).download(record.path);
  if (error || !data || data.size !== record.size) throw new AccessError(503,'DOCUMENT_UNAVAILABLE');
  const bytes = new Uint8Array(await data.arrayBuffer());
  const sha256 = Buffer.from(await crypto.subtle.digest('SHA-256',bytes)).toString('hex');
  const fresh = await checked();
  if (sha256 !== record.sha256 || fresh.sha256 !== sha256 || fresh.path !== record.path ||
      fresh.size !== record.size || fresh.mime !== record.mime) throw denied();
  return {bytes,mime:record.mime,extension:record.extension};
}

export function companyMasterWorkspaceService(company:IsolatedCompanyId,write:boolean,exactResponse?:typeof exactFinanceResponse) {
  const prefix=company.toUpperCase();
  const env=process.env;
  if(env[prefix+'_MASTER_WORKSPACE_MODE']!=='bound-master')throw new AccessError(503,'MASTER_WORKSPACE_NOT_CONFIGURED');
  return verifiedService(company,write,{...env,[prefix+'_WORKSPACE_DATA_MODE']:'destination',
    [prefix+'_DATA_WRITES_ENABLED']:env[prefix+'_MASTER_WORKSPACE_WRITES_ENABLED']},exactResponse);
}

function verifiedService(company: CompanyId, write: boolean, env: NodeJS.ProcessEnv,exactResponse?:typeof exactFinanceResponse) {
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
      const response=fetch(input, {...init, headers, cache:'no-store', redirect:'error', signal:init?.signal ?? AbortSignal.timeout(20000)});
      return exactResponse ? response.then(r=>exactResponse(input,init,r)) : response;
    }},
  });
}
