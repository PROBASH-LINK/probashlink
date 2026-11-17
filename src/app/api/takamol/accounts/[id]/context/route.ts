import {AccessError,accessFailure} from '@/lib/security/access';
import {privateHeaders} from '@/lib/security/http';
import {isUuid} from '@/lib/security/policy';
import {requireMedicalPaymentActor} from '@/lib/medical-payments/server';
export const dynamic='force-dynamic';
export async function GET(request:Request,{params}:{params:Promise<{id:string}>}){
 try{
  if(process.env.TAKAMOL_ACCOUNT_API_ENABLED!=='true')throw new AccessError(503,'TAKAMOL_NOT_ENABLED');
  const {id}=await params;if(!isUuid(id))throw new AccessError(400,'INVALID_JOB');
  const actor=await requireMedicalPaymentActor('alislah',request);
  if(actor.appearanceRole!=='Operations')throw new AccessError(403,'TAKAMOL_IT_REQUIRED');
  const {data,error}=await actor.supabase.rpc('app_takamol_job_details',{p_job:id});
  if(error)throw new AccessError(error.code==='42501'?403:error.code==='PT404'?404:503,'TAKAMOL_UNAVAILABLE');
  if(data?.id!==id||!Number.isSafeInteger(data.passportId)||data.passportId<1||typeof data.name!=='string'||typeof data.passportNo!=='string')throw new AccessError(503,'INVALID_TAKAMOL_RESPONSE');
  return Response.json(data,{headers:privateHeaders});
 }catch(e){return accessFailure(e);}
}
