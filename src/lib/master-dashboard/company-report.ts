import 'server-only';
import {companyServices,type IsolatedCompanyId} from '@/lib/companies/catalog';
import {readScopedPortalCompanyReport,requirePortalReportActor,readFixedCompanyReport} from '@/lib/companies/report-gateway';
import {AccessError,authenticationFailureStatus} from '@/lib/security/access';
import {authConfiguration} from '@/lib/security/auth-config';
import {ownerPilotOrigin} from '@/lib/security/owner-pilot';
import type {VerifiedOwnerRequest} from '@/lib/security/preview-reader';
import {previewRuntime} from '@/lib/security/preview-write-policy';

export function masterOverviewSource(company:IsolatedCompanyId,env:NodeJS.ProcessEnv) {
  if (env.PROBASHLINK_DATABASE_MODE !== undefined) {
    if (env.PROBASHLINK_DATABASE_MODE !== 'central' || env.PROBASHLINK_DASHBOARD_READ_MODE !== undefined) {
      throw new AccessError(503,'MASTER_OVERVIEW_SOURCE_NOT_CONFIGURED');
    }
    return 'central-company-gateway';
  }
  if (env.PROBASHLINK_DASHBOARD_READ_MODE !== undefined) {
    if (env.PROBASHLINK_DASHBOARD_READ_MODE !== 'central-read-only') {
      throw new AccessError(503,'MASTER_OVERVIEW_SOURCE_NOT_CONFIGURED');
    }
    return 'central-company-gateway';
  }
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

// The Central aliases pin both the project and the company for this read.
// A source failure must remain unavailable rather than rerouting to another source.
export async function readCentralMasterReport(request:Request,company:IsolatedCompanyId,owner:VerifiedOwnerRequest) {
  if(owner.request!==request || request.method!=='GET' || owner.actor.membership.portal!=='management' ||
      !owner.actor.masterStaffId || !owner.actor.organizationId) throw new AccessError(403,'MASTER_ACCESS_DENIED');
  if(previewRuntime(process.env)) throw new AccessError(503,'MASTER_OVERVIEW_SOURCE_NOT_CONFIGURED');
  const config=await authConfiguration();
  if(config.preview || config.url!==ownerPilotOrigin) throw new AccessError(503,'MASTER_OVERVIEW_SOURCE_NOT_CONFIGURED');
  if (process.env.PROBASHLINK_DATABASE_MODE === 'central' ||
      process.env.PROBASHLINK_DASHBOARD_READ_MODE === 'central-read-only') {
    return readScopedPortalCompanyReport(request,company,owner.actor);
  }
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
  const url = ownerPilotOrigin+'/functions/v1/central-'+companyServices[company].functionPrefix+'-workspace';
  const report=await readFixedCompanyReport(company,url,config.key,session.access_token,request.signal,fetch);
  return {report,role:actor.companyRole};
}
