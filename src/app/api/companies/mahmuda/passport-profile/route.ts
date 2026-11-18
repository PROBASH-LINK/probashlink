import {companyBusinessData} from '@/lib/companies/business-data';
import {requireCompanyAccess}from '@/lib/companies/access';
import {requireCompanyWorkspaces}from '@/lib/companies/server-config';
import {AccessError,accessFailure}from '@/lib/security/access';
import {readJson,privateHeaders}from '@/lib/security/http';
import {previewRuntime,previewBlockedResponse}from '@/lib/security/preview-write-policy';
import {draftKeys,hasOnlyKeys,isPassportProfile,isPassportProfileSnapshot,profileRecord}from '@/lib/companies/mahmuda-passport-profile';
export const dynamic='force-dynamic';
export const maxDuration=30;
async function access(request:Request){
 requireCompanyWorkspaces();const actor=await requireCompanyAccess('mahmuda',request);
 if(!['owner','admin'].includes(actor.companyRole))throw new AccessError(403,'COMPANY_ADMIN_REQUIRED');
 const id=new URL(request.url).searchParams.get('id');
 if(!id||!/^[1-9]\d{0,14}$/.test(id)||!Number.isSafeInteger(Number(id)))throw new AccessError(400,'INVALID_PASSPORT_PROFILE');
 return{actor,id:Number(id)};
}
function fail(error:{code?:string;message?:string}):never{
 const codes=['COMPANY_ACCESS_DENIED','INVALID_PASSPORT_PROFILE','INVALID_PASSPORT_DATE','INVALID_PASSPORT_CATEGORY','PASSPORT_NOT_FOUND','PROFILE_REQUEST_CONFLICT','PASSPORT_PROFILE_CHANGED','DUPLICATE_PASSPORT'];
 const code=codes.includes(error.message??'')?error.message!:error.code==='42501'?'COMPANY_ACCESS_DENIED':['22007','22008'].includes(error.code??'')?'INVALID_PASSPORT_DATE':'PASSPORT_PROFILE_UNAVAILABLE';
 throw new AccessError(code==='COMPANY_ACCESS_DENIED'?403:code==='PASSPORT_NOT_FOUND'?404:code.startsWith('INVALID_')?400:['PROFILE_REQUEST_CONFLICT','PASSPORT_PROFILE_CHANGED','DUPLICATE_PASSPORT'].includes(code)?409:503,code);
}
export async function GET(request:Request){try{
 const{actor,id}=await access(request);const {client}=await companyBusinessData(actor,request);const{data,error}=await client.rpc('app_mahmuda_passport_profile_read',{p_id:id});if(error)fail(error);
 if(!isPassportProfileSnapshot(data)||data.profile.id!==id)throw new AccessError(503,'PASSPORT_PROFILE_RESPONSE_NOT_VERIFIED');
 return Response.json(data,{headers:privateHeaders});
}catch(error){return accessFailure(error);}}
export async function POST(request:Request){
 if(previewRuntime(process.env))return previewBlockedResponse();
 try{
 const{actor,id}=await access(request);if(process.env.COMPANY_WORKSPACE_WRITES_ENABLED!=='true')throw new AccessError(403,'WRITES_NOT_ENABLED');
 const body=await readJson(request,6000);
 if(!hasOnlyKeys(body,['requestId','revision','profile'])||typeof body.requestId!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(body.requestId)
  ||typeof body.revision!=='string'||!/^[0-9a-f]{32}$/.test(body.revision)||!profileRecord(body.profile)||!hasOnlyKeys(body.profile,draftKeys))throw new AccessError(400,'INVALID_PASSPORT_PROFILE');
 const draft=body.profile;
 if(!draftKeys.every(k=>typeof draft[k]==='string')||String(draft.name).trim().length<2||String(draft.name).length>160||!/^[A-Za-z0-9]{5,20}$/.test(String(draft.passportNo).trim())
  ||!/^\+?[0-9 ()-]{7,24}$/.test(String(draft.mobile).trim())||!String(draft.category).trim()||String(draft.category).length>160
  ||!['Normal','B2B'].includes(String(draft.rateType))||!/^\d{4}-\d{2}-\d{2}$/.test(String(draft.date))||String(draft.reason).trim().length<5||String(draft.reason).length>500)throw new AccessError(400,'INVALID_PASSPORT_PROFILE');
 const {client}=await companyBusinessData(actor,request);const{data,error}=await client.rpc('app_mahmuda_passport_profile_save',{p_request_id:body.requestId,p_id:id,p_revision:body.revision,p_profile:draft});if(error)fail(error);
 if(!profileRecord(data)||!hasOnlyKeys(data,['company','saved','profile'])||data.company!=='mahmuda'||data.saved!==true||!isPassportProfile(data.profile)||data.profile.id!==id)throw new AccessError(503,'PASSPORT_PROFILE_WRITE_NOT_CONFIRMED');
 return Response.json(data,{headers:privateHeaders});
 }catch(error){return accessFailure(error);}
}
