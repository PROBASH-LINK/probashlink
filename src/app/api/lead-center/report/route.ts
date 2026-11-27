import {AccessError,accessFailure,requirePermission} from '@/lib/security/access';
import {privateHeaders} from '@/lib/security/http';
import {parseLeadReportRequest} from '@/lib/reports/lead-performance';
import {readLeadPerformance} from '@/lib/reports/read-lead-performance';
export async function GET(request:Request){try{
 const actor=await requirePermission('portal.management',request);
 let input;
 try {input=parseLeadReportRequest(new URL(request.url).searchParams);} catch {throw new AccessError(400,'INVALID_FILTER');}
 const data=await readLeadPerformance(actor,input,request.signal);
 return Response.json(data,{headers:privateHeaders});
}catch(error){return accessFailure(error);}}
