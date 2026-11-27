import {AccessError,accessFailure} from '@/lib/security/access';
import {requireMasterOwner} from '@/lib/security/master-owner';
import {privateHeaders} from '@/lib/security/http';
import {parseDailyAssignmentRequest,validateDailyAssignmentReport} from '@/lib/reports/daily-assignment';
import {executiveAssignments} from '@/lib/master-dashboard/executive';

export const dynamic='force-dynamic';

export async function GET(request:Request) {
  try {
    const actor=await requireMasterOwner(request);
    const query=new URL(request.url).searchParams;
    const summaries=query.getAll('summary');
    if(summaries.length && (summaries.length!==1||summaries[0]!=='executive'))throw new AccessError(400,'INVALID_REPORT_FILTER');
    query.delete('summary');
    let filters;
    try {filters=parseDailyAssignmentRequest(query);}
    catch {throw new AccessError(400,'INVALID_REPORT_FILTER');}
    const {data,error}=await actor.supabase.rpc('app_master_daily_assignments',{
      p_date:filters.date,p_company:filters.company==='all'?null:filters.company,
    }).abortSignal(AbortSignal.any([request.signal,AbortSignal.timeout(20000)]));
    if(error){
      if(error.code==='42501')throw new AccessError(403,'MASTER_ACCESS_DENIED');
      if(error.code==='22023')throw new AccessError(400,'INVALID_REPORT_FILTER');
      if(error.code==='PGRST202'||error.code==='42883')throw new AccessError(503,'DAILY_REPORT_NOT_READY');
      throw new AccessError(503,'DAILY_REPORT_UNAVAILABLE');
    }
    if(!validateDailyAssignmentReport(data,filters))throw new AccessError(503,'INVALID_DAILY_REPORT_RESPONSE');
    return Response.json(summaries.length?executiveAssignments(data):data,{headers:privateHeaders});
  }catch(error){return accessFailure(error);}
}
