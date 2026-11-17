import {AccessError,accessFailure} from '@/lib/security/access';
import {requireMasterOwner} from '@/lib/security/master-owner';
import {privateHeaders} from '@/lib/security/http';
import {parseDailyOperationsRequest,validateDailyOperationsReport} from '@/lib/reports/daily-operations';
export const dynamic='force-dynamic';
export async function GET(request:Request){
 try{
  const actor=await requireMasterOwner(request);
  let filters;
  try{filters=parseDailyOperationsRequest(new URL(request.url).searchParams);}catch{throw new AccessError(400,'INVALID_REPORT_FILTER');}
  const {data,error}=await actor.supabase.rpc('app_alislah_daily_operations',{
   p_organization_id:actor.organizationId,p_from:filters.from,p_to:filters.to,p_country:filters.country
  }).abortSignal(AbortSignal.any([request.signal,AbortSignal.timeout(20000)]));
  if(error){
   if(error.code==='42501')throw new AccessError(403,'MASTER_ACCESS_DENIED');
   if(error.code==='PGRST202'||error.code==='42883')throw new AccessError(503,'DAILY_REPORT_NOT_READY');
   if(error.code==='22023')throw new AccessError(400,'INVALID_REPORT_FILTER');
   throw new AccessError(503,'DAILY_REPORT_UNAVAILABLE');
  }
  if(!validateDailyOperationsReport(data,filters))throw new AccessError(503,'INVALID_DAILY_REPORT_RESPONSE');
  return Response.json(data,{headers:privateHeaders});
 }catch(error){return accessFailure(error);}
}

