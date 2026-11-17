import {AccessError,accessFailure} from '@/lib/security/access';
import {privateHeaders,readJson} from '@/lib/security/http';
import {isUuid} from '@/lib/security/policy';
import {requireMedicalPaymentActor} from '@/lib/medical-payments/server';
export const runtime='nodejs';export const dynamic='force-dynamic';
async function context(request:Request,params:Promise<{id:string}>){
 if(process.env.TAKAMOL_WORKFLOW_API_ENABLED!=='true')throw new AccessError(503,'TAKAMOL_NOT_ENABLED');
 const {id}=await params;if(!isUuid(id))throw new AccessError(400,'INVALID_JOB');
 return {id,actor:await requireMedicalPaymentActor('alislah',request)};
}
function fail(e:{code?:string}):never{throw new AccessError(e.code==='42501'?403:e.code==='PT409'?409:e.code==='PT404'?404:e.code==='22023'?400:503,'TAKAMOL_OPERATION_UNAVAILABLE');}
export async function GET(request:Request,{params}:{params:Promise<{id:string}>}){try{
 const {id,actor}=await context(request,params);const {data,error}=await actor.supabase.rpc('app_takamol_summary',{p_job:id});if(error)fail(error);
 return Response.json(data,{headers:privateHeaders});
 }catch(e){return accessFailure(e)}
}
export async function POST(request:Request,{params}:{params:Promise<{id:string}>}){try{
 if(request.headers.get('origin')!==new URL(request.url).origin)throw new AccessError(403,'ORIGIN_DENIED');
 const {id,actor}=await context(request,params),body=await readJson(request,2048);
 const fields:Record<string,string[]>={proof_submitted:['documentId'],payment_approved:[],schedule_uploaded:['documentId','examDate'],result_saved:['result'],certificate_uploaded:['documentId']};
 if(typeof body.action!=='string'||!Object.hasOwn(fields,body.action)||!Number.isSafeInteger(body.revision)||Number(body.revision)<1)throw new AccessError(400,'INVALID_TRANSITION');
 if(Object.keys(body).some(k=>!['action','revision',...fields[body.action as string]].includes(k)))throw new AccessError(400,'INVALID_TRANSITION');
 const needed=fields[body.action];
 if(needed.includes('documentId')&&(typeof body.documentId!=='string'||!isUuid(body.documentId)))throw new AccessError(400,'INVALID_DOCUMENT');
 if(needed.includes('examDate')&&(typeof body.examDate!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(body.examDate)))throw new AccessError(400,'INVALID_EXAM_DATE');
 if(needed.includes('result')&&!['pass','fail'].includes(String(body.result)))throw new AccessError(400,'INVALID_RESULT');
 const {data,error}=await actor.supabase.rpc('app_takamol_advance',{p_job:id,p_revision:body.revision,p_action:body.action,p_document:body.documentId??null,p_exam_date:body.examDate??null,p_result:body.result??null});if(error)fail(error);
 return Response.json(data,{headers:privateHeaders});
 }catch(e){return accessFailure(e)}
}
