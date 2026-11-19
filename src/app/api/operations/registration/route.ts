import {AccessError,accessFailure} from '@/lib/security/access';
import {operationsBusinessClient} from '@/lib/operations/business-client';
import {isCompanyId} from '@/lib/companies/catalog';
import {readJson,privateHeaders} from '@/lib/security/http';
import {isUuid} from '@/lib/security/policy';
function failure(error:{code?:string;message?:string}){
 const known=['PASSPORT_ALREADY_EXISTS','REQUEST_CONFLICT','CATEGORY_RATE_UNAVAILABLE','INVALID_PASSPORT','INVALID_DATE','SELECT_COMPANY_STAFF','CENTRAL_SERVICE_REQUIRED','CENTRAL_SERVICE_PAYMENT_REQUIRED'];
 const code=known.includes(error.message||'')?error.message!:'REGISTRATION_UNAVAILABLE';
 return new AccessError(error.code==='42501'?403:error.code==='PT409'||error.code==='23505'?409:error.code==='22023'?400:503,code);
}
export async function GET(request:Request){try{
 const company=new URL(request.url).searchParams.get('company');if(!isCompanyId(company))throw new AccessError(400,'INVALID_COMPANY');
 const client=await operationsBusinessClient(company,request),{data,error}=await client.rpc('app_operations_registration_options',{p_company:company});if(error)throw failure(error);
 if(data?.company!==company)throw new AccessError(503,'OPERATIONS_RESPONSE_NOT_VERIFIED');
 return Response.json(data,{headers:privateHeaders});
}catch(error){return accessFailure(error);}}
export async function POST(request:Request){try{
 const body=await readJson(request,4096);if(Object.keys(body).some(k=>!['company','requestId','input','confirmed','scanFile'].includes(k))||!isCompanyId(body.company)||!isUuid(body.requestId)||body.confirmed!==true||!body.input||typeof body.input!=='object'||Array.isArray(body.input))throw new AccessError(400,'INVALID_PASSPORT');
 const withScan=Object.hasOwn(body,'scanFile');
 if(withScan&&(body.company==='alislah'||!isUuid(body.scanFile)))throw new AccessError(400,'INVALID_PASSPORT_FILE');
 const client=await operationsBusinessClient(body.company,request);
 const args={p_company:body.company,p_request_id:body.requestId,p_input:body.input};
 const centralForm=body.company!=='alislah'&&process.env.PROBASHLINK_DATABASE_MODE==='central';
 const {data,error}=withScan||centralForm
  ?await client.rpc('app_operations_register_with_scan',{...args,p_file:withScan?body.scanFile:null})
  :await client.rpc('app_operations_register_passport',args);
 if(error)throw failure(error);
 if(withScan&&data?.fileId!==body.scanFile)throw new AccessError(503,'OPERATIONS_RESPONSE_NOT_VERIFIED');
 if(data?.company!==body.company||!Number.isSafeInteger(Number(data.id))||Number(data.id)<1)throw new AccessError(503,'OPERATIONS_RESPONSE_NOT_VERIFIED');
 return Response.json(data,{headers:privateHeaders});
}catch(error){return accessFailure(error);}}
