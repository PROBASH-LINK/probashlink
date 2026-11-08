import { requireRecord, accessFailure, AccessError } from '@/lib/security/access';
import { privateHeaders, readJson, recordId, textField } from '@/lib/security/http';
import { isUuid } from '@/lib/security/policy';
export async function POST(request: Request) {
  try {
    const input=await readJson(request);
    const id=recordId(input.lead_id);
    const actor=await requireRecord('leads.update','leads',id,request);
    const key=request.headers.get('idempotency-key');
    if(!isUuid(key))throw new AccessError(400,'IDEMPOTENCY_KEY_REQUIRED');
    if(!Number.isInteger(input.duration_seconds) || Number(input.duration_seconds)<0 || Number(input.duration_seconds)>86400)throw new AccessError(400,'INVALID_DURATION');
    const {error}=await actor.supabase.rpc('app_log_lead_call',{
      p_organization_id:actor.organizationId,p_lead_id:id,p_request_id:key,
      p_status:textField(input.call_status,50),p_duration:input.duration_seconds,
      p_note:textField(input.notes ?? '',2000,false),
      p_followup:input.next_followup_date || null,p_visit:input.visit_date || null,
    });
    if(error)throw new AccessError(error.code==='42501'?403:409,'CALL_LOG_NOT_APPLIED');
    return Response.json({success:true,notification:'not_queued',message:'Call log saved. Automated messaging requires an active mapped channel.'},{headers:privateHeaders});
  }catch(error){return accessFailure(error);}
}
