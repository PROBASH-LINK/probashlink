import 'server-only';
import {companyServices,type IsolatedCompanyId} from '@/lib/companies/catalog';
import {requirePortalReportActor,verifiedCompanyReport} from '@/lib/companies/report-gateway';
import {AccessError,authenticationFailureStatus} from '@/lib/security/access';
import {authConfiguration} from '@/lib/security/auth-config';
import {ownerPilotOrigin} from '@/lib/security/owner-pilot';
import type {VerifiedOwnerRequest} from '@/lib/security/preview-reader';
import {previewRuntime} from '@/lib/security/preview-write-policy';

export function masterOverviewSource(company:IsolatedCompanyId,env:NodeJS.ProcessEnv) {
  const prefix=company.toUpperCase();
  const source=env[prefix+'_MASTER_OVERVIEW_SOURCE'];
  if(source===undefined || source==='destination') return 'destination';
  const writes=env[prefix+'_DATA_WRITES_ENABLED'];
  if(source!=='central-company-gateway' || env[prefix+'_WORKSPACE_DATA_MODE']!==undefined ||
      (writes!==undefined && writes!=='false')) {
    throw new AccessError(503,'MASTER_OVERVIEW_SOURCE_NOT_CONFIGURED');
  }
  return source;
}

// The deployed pre-cutover gateways have fixed company-specific report operations.
// Only Master Overview can select this path and it never retries a different source.
export async function readCentralMasterReport(request:Request,company:IsolatedCompanyId,owner:VerifiedOwnerRequest) {
  if(owner.request!==request || request.method!=='GET' || owner.actor.membership.portal!=='management' ||
      !owner.actor.masterStaffId || !owner.actor.organizationId) throw new AccessError(403,'MASTER_ACCESS_DENIED');
  if(previewRuntime(process.env)) throw new AccessError(503,'MASTER_OVERVIEW_SOURCE_NOT_CONFIGURED');
  const config=await authConfiguration();
  if(config.preview || config.url!==ownerPilotOrigin) throw new AccessError(503,'MASTER_OVERVIEW_SOURCE_NOT_CONFIGURED');
  const actor=await requirePortalReportActor(request,company,owner.actor);
  const {data:{session},error}=await actor.supabase.auth.getSession();
  if(error || !session || session.user.id!==owner.actor.user.id || !session.access_token) {
    throw new AccessError(401,'SIGN_IN_REQUIRED');
  }
  const {data:{user},error:identityError}=await actor.supabase.auth.getUser(session.access_token);
  if(identityError || user?.id!==owner.actor.user.id) {
    const status=authenticationFailureStatus(identityError);
    throw new AccessError(status,status===401?'SIGN_IN_REQUIRED':'AUTH_UNAVAILABLE');
  }
  const path=companyServices[company].functionPrefix+'-workspace?report=1';
  const response=await fetch(ownerPilotOrigin+'/functions/v1/'+path,{
    method:'GET',headers:{apikey:config.key,Authorization:'Bearer '+session.access_token},
    credentials:'omit',cache:'no-store',redirect:'error',
    signal:AbortSignal.any([request.signal,AbortSignal.timeout(40000)]),
  });
  if(!response.ok) {
    if(response.status===401) throw new AccessError(401,'SIGN_IN_REQUIRED');
    if(response.status===403) throw new AccessError(403,'COMPANY_ACCESS_DENIED');
    throw new AccessError(503,'COMPANY_DATA_UNAVAILABLE');
  }
  return verifiedCompanyReport(await response.json(),company);
}
