import {AccessError,accessFailure,requirePermission} from '@/lib/security/access';
import {requireCompanyAccess} from '@/lib/companies/access';
import {isCompanyId,type CompanyId} from '@/lib/companies/catalog';
import {readJson,privateHeaders} from '@/lib/security/http';
import {isUuid} from '@/lib/security/policy';
import {previewRuntime} from '@/lib/security/preview-write-policy';
import {authConfiguration} from '@/lib/security/auth-config';
async function actorFor(company:CompanyId,request:Request){
 const actor=company==='alislah'?await requirePermission('portal.management',request):await requireCompanyAccess(company,request);
 // Database operations_actor verifies the current Operations role and tenant independently.
 return actor;
}
function failure(error:{code?:string;message?:string}){
 const known=['PASSPORT_ALREADY_EXISTS','REQUEST_CONFLICT','CATEGORY_RATE_UNAVAILABLE','INVALID_PASSPORT','INVALID_DATE','SELECT_COMPANY_STAFF','CENTRAL_SERVICE_REQUIRED','CENTRAL_SERVICE_PAYMENT_REQUIRED'];
 const code=known.includes(error.message||'')?error.message!:'REGISTRATION_UNAVAILABLE';
 return new AccessError(error.code==='42501'?403:error.code==='PT409'||error.code==='23505'?409:error.code==='22023'?400:503,code);
}
export async function GET(request:Request){try{
 const company=new URL(request.url).searchParams.get('company');if(!isCompanyId(company))throw new AccessError(400,'INVALID_COMPANY');
 const actor=await actorFor(company,request),{data,error}=await actor.supabase.rpc('app_operations_registration_options',{p_company:company});if(error)throw failure(error);
 return Response.json(data,{headers:privateHeaders});
}catch(error){return accessFailure(error);}}
export async function POST(request:Request){try{
 const body=await readJson(request,4096);if(Object.keys(body).some(k=>!['company','requestId','input','confirmed'].includes(k))||!isCompanyId(body.company)||!isUuid(body.requestId)||body.confirmed!==true||!body.input||typeof body.input!=='object'||Array.isArray(body.input))throw new AccessError(400,'INVALID_PASSPORT');
 const actor=await actorFor(body.company,request);
 if(previewRuntime(process.env)||(await authConfiguration()).preview)throw new AccessError(403,'PREVIEW_READ_ONLY');
 const {data,error}=await actor.supabase.rpc('app_operations_register_passport',{p_company:body.company,p_request_id:body.requestId,p_input:body.input});if(error)throw failure(error);
 return Response.json(data,{headers:privateHeaders});
}catch(error){return accessFailure(error);}}
