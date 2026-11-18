import 'server-only';
import {createClient} from '@supabase/supabase-js';
import {AccessError,authenticationFailureStatus} from '@/lib/security/access';
import {companyServices} from './catalog';
import type {requireCompanyAccess} from './access';
import {businessProject, companyProjectRefs, nativeCentralIssuerConfigured} from './business-project';

type Actor = Awaited<ReturnType<typeof requireCompanyAccess>>;

/** The destination verifies the bearer and independently grants record access in its own RPCs/RLS. */
export async function companyBusinessData(actor: Actor, request: Request) {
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
