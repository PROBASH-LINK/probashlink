import 'server-only';
import {AccessError} from '@/lib/security/access';
import type {requireCompanyAccess} from './access';
import {requireMasterOwner} from '@/lib/security/master-owner';
import {companyMasterWorkspaceService} from './business-service';
import {companyProjectRefs} from './business-project';
import type {IsolatedCompanyId} from './catalog';
import type {exactFinanceResponse} from '@/lib/company-finance/exact-response';

export function masterWorkspaceMode(company:IsolatedCompanyId) {
  if (process.env.PROBASHLINK_DATABASE_MODE !== undefined) return false;
  const mode=process.env[company.toUpperCase()+'_MASTER_WORKSPACE_MODE'];
  if(!mode)return false;
  if(mode!=='bound-master')throw new AccessError(503,'MASTER_WORKSPACE_NOT_CONFIGURED');
  return true;
}

type Master=Awaited<ReturnType<typeof requireMasterOwner>>;
type CompanyActor=Awaited<ReturnType<typeof requireCompanyAccess>>;
export async function originalWorkspaceMaster(actor:CompanyActor,request:Request) {
  if(actor.companyRole!=='owner'||!masterWorkspaceMode(actor.company))return null;
  try {
    const master=await requireMasterOwner(request);
    return master.masterStaffId==='7'?master:null;
  } catch(error){
    if(error instanceof AccessError&&error.status===403)return null;
    throw error;
  }
}

type Operation='company_master_passport_page'|'company_master_workflow_page'|'company_master_passport_status'|'company_master_fit_card'|'company_master_finance_read'|'company_master_finance_save';

export async function masterWorkspaceRpc(master:Master,actor:CompanyActor,routine:Operation,input:Record<string,unknown>,exactResponse?:typeof exactFinanceResponse) {
  const company=actor.company;
  if(!masterWorkspaceMode(company)||master.user.id!==actor.user.id||actor.companyRole!=='owner'||master.masterStaffId!=='7'||
    (actor.profile.identityScope==='management'&&actor.profile.organizationId!==master.organizationId))
    throw new AccessError(403,'MASTER_ACCESS_DENIED');
  const {data:grant,error}=await master.supabase.rpc('company_master_workspace_caller',{p_company:company});
  if(error||grant?.company!==company||grant.subject!==actor.user.id||grant.organization!==master.organizationId||grant.staff!==7)
    throw new AccessError(error&&error.code!=='42501'?503:403,'MASTER_AUTHORITY_UNAVAILABLE');
  const write=routine==='company_master_finance_save'||routine==='company_master_passport_status';
  const client=companyMasterWorkspaceService(company,write,exactResponse);
  const result=await client.rpc(routine,{...input,p_company:company,p_authority:grant});
  if(!result.error&&(result.data?.company!==company||result.data.project!==companyProjectRefs[company]))
    throw new AccessError(503,'COMPANY_RESPONSE_NOT_VERIFIED');
  return result;
}
