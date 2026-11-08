import {AccessError,accessFailure} from '@/lib/security/access';
import {privateHeaders,readJson} from '@/lib/security/http';
import {requireMedicalPaymentActor} from '@/lib/medical-payments/server';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export async function GET(request:Request){try{
 if(process.env.TAKAMOL_WORKFLOW_API_ENABLED!=='true')throw new AccessError(503,'TAKAMOL_NOT_ENABLED');
 const params=new URL(request.url).searchParams,value=params.get('passportId');
 if(Array.from(params.keys()).some(k=>k!=='passportId')||params.getAll('passportId').length!==1||!value||!/^[1-9][0-9]*$/.test(value)||!Number.isSafeInteger(Number(value)))throw new AccessError(400,'INVALID_PASSPORT');
 const actor=await requireMedicalPaymentActor('alislah',request);
 const {data,error}=await actor.supabase.rpc('app_takamol_for_passport',{p_passport:Number(value)});
 if(error)throw new AccessError(error.code==='42501'?403:503,'TAKAMOL_LOOKUP_UNAVAILABLE');
 if(data!==null&&(!data||data.passportId!==Number(value)))throw new AccessError(503,'INVALID_TAKAMOL_RESPONSE');
 return Response.json({job:data,canEdit:actor.master},{headers:privateHeaders});
 }catch(e){return accessFailure(e)}
}
export async function POST(request:Request){try{
 if(process.env.TAKAMOL_WORKFLOW_API_ENABLED!=='true')throw new AccessError(503,'TAKAMOL_NOT_ENABLED');
 if(request.headers.get('origin')!==new URL(request.url).origin)throw new AccessError(403,'ORIGIN_DENIED');
 const actor=await requireMedicalPaymentActor('alislah',request),body=await readJson(request,1024);
 if(Object.keys(body).some(k=>k!=='passportId')||!Number.isSafeInteger(body.passportId)||Number(body.passportId)<1)throw new AccessError(400,'INVALID_PASSPORT');
 const {data,error}=await actor.supabase.rpc('app_takamol_start',{p_passport:body.passportId});
 if(error)throw new AccessError(error.code==='42501'?403:503,'TAKAMOL_START_UNAVAILABLE');
 return Response.json(data,{headers:privateHeaders});
 }catch(e){return accessFailure(e)}
}
