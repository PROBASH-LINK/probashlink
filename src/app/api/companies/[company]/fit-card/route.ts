import {originalWorkspaceMaster,masterWorkspaceRpc} from '@/lib/companies/master-workspace-rpc';
import {requireCompanyAccess} from '@/lib/companies/access';
import {companyBusinessService} from '@/lib/companies/business-service';
import {companyProjectRefs} from '@/lib/companies/business-project';
import {requestCompany} from '@/lib/companies/request-company';
import {requireCompanyWorkspaces} from '@/lib/companies/server-config';
import {AccessError,accessFailure} from '@/lib/security/access';
import {privateHeaders,readJson} from '@/lib/security/http';
import {PassportInputError,passportLookupInput} from '@/lib/tools/passport';
import {passportRecordLookup} from '@/lib/tools/passport-server';

export const dynamic='force-dynamic';

export async function POST(request:Request) {
  try {
    requireCompanyWorkspaces();
    const company=requestCompany(request);
    const actor=await requireCompanyAccess(company,request);
    const number=passportLookupInput(await readJson(request,1024));
    const profile=actor.profile, management=profile.identityScope==='management';
    const master=await originalWorkspaceMaster(actor,request);
    const {data,error}=master
      ?await masterWorkspaceRpc(master,actor,'company_master_fit_card',{p_number:number})
      :await companyBusinessService(company,false).rpc('company_fit_card_lookup',{
      p_subject:actor.user.id,p_company:company,p_scope:profile.identityScope,p_role:actor.companyRole,
      p_staff:management?profile.masterStaffId:profile.id,p_org:management?profile.organizationId:null,p_number:number,
    });
    if(error)throw new AccessError(error.code==='42501'?403:503,error.code==='42501'?'ACCESS_DENIED':'PASSPORT_DATA_UNAVAILABLE');
    if(data?.company!==company||data.project!==companyProjectRefs[company]||!Array.isArray(data.rows)||data.rows.length>2)
      throw new AccessError(503,'PASSPORT_DATA_UNAVAILABLE');
    if(data.rows.length===0)throw new AccessError(404,'PASSPORT_NOT_FOUND');
    if(data.rows.length!==1)throw new AccessError(409,'PASSPORT_AMBIGUOUS');
    const result=passportRecordLookup(data.rows[0],number);
    return Response.json({...result,company,source:{...result.source,href:`/management/companies/${company}?module=workflow`}}, {headers:privateHeaders});
  } catch(error) {
    return accessFailure(error instanceof PassportInputError?new AccessError(400,'INVALID_PASSPORT_NUMBER'):error);
  }
}
