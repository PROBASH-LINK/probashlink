import 'server-only';
import {AccessError,type requirePermission} from '@/lib/security/access';
import {authConfiguration} from '@/lib/security/auth-config';
import type {LeadReportRequest} from './lead-performance';
import {verifyLeadReportResponse} from './lead-performance-validation';

export async function readLeadPerformance(actor:Awaited<ReturnType<typeof requirePermission>>,input:LeadReportRequest,signal?:AbortSignal){
 const config=await authConfiguration();
 const {data:{session}}=await actor.supabase.auth.getSession();
 if(!session||session.user.id!==actor.user.id)throw new AccessError(401,'SIGN_IN_REQUIRED');
 const timeout=AbortSignal.timeout(25000);
 const response=await fetch(`${config.url}/rest/v1/rpc/app_lead_report_v1`,{
  method:'POST',headers:{apikey:config.key,Authorization:`Bearer ${session.access_token}`,'Content-Type':'application/json'},
  body:JSON.stringify({p_organization_id:actor.organizationId,p_from:input.from,p_to:input.to,p_country:input.country,p_staff:input.staff,p_source:input.source,p_as_of:input.asOf||null,p_metric:input.metric||null,p_status:input.status||null,p_page:input.page,p_page_size:input.pageSize}),
  cache:'no-store',redirect:'error',signal:signal?AbortSignal.any([signal,timeout]):timeout,
 });
 if(!response.ok)throw new AccessError(response.status===401?401:response.status===403?403:503,'REPORT_UNAVAILABLE');
 const data:unknown=await response.json();
 if(!verifyLeadReportResponse(data,input,actor.organizationId))throw new AccessError(503,'REPORT_RESPONSE_NOT_VERIFIED');
 return data;
}
