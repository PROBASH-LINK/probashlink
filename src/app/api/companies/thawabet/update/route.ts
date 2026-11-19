import {masterWorkspaceRpc,originalWorkspaceMaster} from '@/lib/companies/master-workspace-rpc';
import {readJson,privateHeaders} from '@/lib/security/http';
import {isUuid} from '@/lib/security/policy';
import {companyBusinessData} from '@/lib/companies/business-data';
import {requestCompany} from '@/lib/companies/request-company';
import {requireCompanyAccess} from '@/lib/companies/access';
import {AccessError,accessFailure} from '@/lib/security/access';
import {previewRuntime,previewBlockedResponse} from '@/lib/security/preview-write-policy';
import {requireCompanyWorkspaces} from '@/lib/companies/server-config';
export async function POST(request:Request){
 if(previewRuntime(process.env))return previewBlockedResponse();
 try{
  requireCompanyWorkspaces();const actor=await requireCompanyAccess(requestCompany(request),request);
  if(request.headers.get('content-type')?.split(';')[0]!=='application/json')throw new AccessError(400,'INVALID_INPUT');
  const payload=await readJson(request,4096);
  if (process.env.PROBASHLINK_DATABASE_MODE === undefined && process.env.PROBASHLINK_DASHBOARD_READ_MODE === 'central-read-only' && payload.action === 'lead.update') {
    throw new AccessError(403,'COMPANY_DATA_WRITES_DISABLED');
  }
  if(payload.action==='workflow.update'&&['police_status','fit_card_status'].includes(String(payload.field))){
   const master=await originalWorkspaceMaster(actor,request);
   if(master){
    if(!isUuid(payload.requestId)||!Number.isSafeInteger(payload.id)||Number(payload.id)<1||typeof payload.value!=='string'||
      !(payload.expected===null||typeof payload.expected==='string'&&payload.expected.length<=512))throw new AccessError(400,'INVALID_INPUT');
    const {data,error}=await masterWorkspaceRpc(master,actor,'company_master_passport_status',{p_id:payload.id,p_request:payload.requestId,p_field:payload.field,p_expected:payload.expected,p_value:payload.value});
    if(error)throw new AccessError(error.code==='42501'?403:error.code==='40001'?409:error.code==='22023'?400:error.code==='P0002'?404:503,'WORKFLOW_SAVE_UNCONFIRMED');
    if(data.saved!==true||data.id!==payload.id||data.field!==payload.field||data.value!==payload.value)throw new AccessError(503,'WORKFLOW_SAVE_UNCONFIRMED');
    return Response.json(data,{headers:privateHeaders});
   }
  }
  if(process.env.COMPANY_WORKSPACE_WRITES_ENABLED!=='true')throw new AccessError(403,'WRITES_NOT_ENABLED');
  const raw=JSON.stringify(payload);
  const business=await companyBusinessData(actor,request);
  if(actor.profile.role==='Operations'&&payload.action!=='lead.update')throw new AccessError(403,'COMPANY_ACCESS_DENIED');
  const response=await fetch(business.edgeUrl('workspace')+(actor.profile.role==='Operations'?'?view=lead-update':''),{method:'POST',headers:{apikey:business.publicKey,Authorization:`Bearer ${business.accessToken}`,'Content-Type':'application/json'},body:raw,cache:'no-store',redirect:'error',signal:AbortSignal.timeout(40000)});
  const data=await response.json();
  return Response.json(data,{status:response.status,headers:{'Cache-Control':'private, no-store','Vary':'Cookie'}});
 }catch(error){return accessFailure(error);}
}
