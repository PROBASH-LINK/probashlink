import {AccessError,accessFailure} from '@/lib/security/access';
import {privateHeaders,readJson} from '@/lib/security/http';
import {isSupportedCountry} from '@/lib/finance/country-scope';
import {requireMedicalPaymentActor,medicalPassportId} from '@/lib/medical-payments/server';
export const dynamic='force-dynamic';
const stages=['medical','takamol','mofa','okala','visa','manpower'];
function stage(v:unknown){if(typeof v!=='string'||!stages.includes(v))throw new AccessError(400,'INVALID_WORKFLOW_INPUT');return v;}
function country(v:unknown){if(!isSupportedCountry(v))throw new AccessError(400,'INVALID_COUNTRY');return v;}
async function context(request:Request){return requireMedicalPaymentActor('alislah',request);}
async function call(actor:Awaited<ReturnType<typeof context>>,name:string,args:Record<string,unknown>){
 const {data,error}=await actor.supabase.rpc(name,args);
 if(error){const allowed=['MANPOWER_EC_REQUIRED','WORKFLOW_WRITE_DENIED','WORKFLOW_NOT_FOUND','WORKFLOW_CHANGED','INVALID_WORKFLOW_INPUT','INVALID_WORKFLOW_DATE','PASSPORT_NOT_FOUND','MEDICAL_PAYMENT_ACCESS_DENIED'];const code=allowed.includes(error.message)?error.message:'WORKFLOW_UNAVAILABLE';throw new AccessError(error.code==='42501'?403:error.code==='PT409'?409:error.code==='PT404'?404:error.code==='22023'?400:503,code);}
 return data;
}
export async function GET(request:Request){try{
 const actor=await context(request),q=new URL(request.url).searchParams;
 if([...q.keys()].some(k=>!['stage','country','after'].includes(k)||q.getAll(k).length!==1))throw new AccessError(400,'INVALID_WORKFLOW_INPUT');
 const raw=q.get('after')??'0';if(!/^\d{1,16}$/.test(raw)||!Number.isSafeInteger(Number(raw)))throw new AccessError(400,'INVALID_WORKFLOW_INPUT');
 const result=await call(actor,'app_workflow_records',{p_stage:stage(q.get('stage')),p_country:country(q.get('country')),p_after:Number(raw)});
 if(!result||!Array.isArray(result.records)||typeof result.canEdit!=='boolean')throw new AccessError(503,'WORKFLOW_UNAVAILABLE');
 const records=result.records.slice(0,50);return Response.json({records,canEdit:result.canEdit,nextCursor:result.records.length>50?records.at(-1).id:null},{headers:privateHeaders});
}catch(e){return accessFailure(e);}}
export async function POST(request:Request){try{
 const actor=await context(request),v=await readJson(request,4096);let result;
 if(v.action==='add'){
  if(Object.keys(v).some(k=>!['action','stage','country','passportId'].includes(k)))throw new AccessError(400,'INVALID_WORKFLOW_INPUT');
  result=await call(actor,'app_workflow_add',{p_stage:stage(v.stage),p_country:country(v.country),p_passport_id:medicalPassportId(v.passportId)});
 }else if(v.action==='update'){
  if(Object.keys(v).some(k=>!['action','id','country','revision','status','reportDate'].includes(k))||!Number.isSafeInteger(v.revision)||Number(v.revision)<1||typeof v.status!=='string'||!['Pending','Not Ready','Ready','Processing','Done','FIT'].includes(v.status))throw new AccessError(400,'INVALID_WORKFLOW_INPUT');
  if(v.reportDate!==undefined&&v.reportDate!==null&&(typeof v.reportDate!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v.reportDate)))throw new AccessError(400,'INVALID_WORKFLOW_DATE');
  result=await call(actor,'app_workflow_update',{p_id:medicalPassportId(v.id),p_country:country(v.country),p_revision:v.revision,p_status:v.status,p_report_date:v.reportDate??null});
 }else throw new AccessError(400,'INVALID_WORKFLOW_INPUT');
 return Response.json({result},{headers:privateHeaders});
}catch(e){return accessFailure(e);}}
