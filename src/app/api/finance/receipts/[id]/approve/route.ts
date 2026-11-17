import { accessFailure, AccessError, requireRecord } from '@/lib/security/access';
import { isUuid } from '@/lib/security/policy';
export const dynamic='force-dynamic';

export async function POST(request: Request, context: {params: Promise<{id:string}>}) {
 try {
  const {id}=await context.params;
  if(!/^[1-9]\d{0,17}$/.test(id)) throw new AccessError(400,'INVALID_RECEIPT');
  const actor=await requireRecord('finance.approve','money_receipts',id,request);
  const {data:mapping,error:mappingError}=await actor.supabase.from('app_memberships')
   .select('legacy_table,legacy_id,portal').eq('user_id',actor.user.id).eq('organization_id',actor.organizationId).single();
  if(mappingError || mapping?.legacy_table!=='staff_list' || mapping.portal!=='management')throw new AccessError(403,'ADMIN_REQUIRED');
  const {data:staff,error:staffError}=await actor.supabase.from('staff_list').select('role').eq('id',mapping.legacy_id).single();
  if(staffError || staff?.role!=='Admin')throw new AccessError(403,'ADMIN_REQUIRED');
  const requestId=request.headers.get('idempotency-key');
  if(!isUuid(requestId))throw new AccessError(400,'IDEMPOTENCY_KEY_REQUIRED');
  if(process.env.FINANCE_TRANSACTIONS_ENABLED!=='true')throw new AccessError(503,'FINANCE_ROLLOUT_NOT_READY');
  const {data,error}=await actor.supabase.rpc('app_approve_receipt',{
   p_organization_id:actor.organizationId,p_receipt_id:id,p_request_id:requestId,
  });
  if(error){
   if(error.code==='42501')throw new AccessError(403,'ACCESS_DENIED');
   if(error.code==='22023')throw new AccessError(409,'PAYMENT_REQUIRES_REVIEW');
   throw new AccessError(503,'APPROVAL_UNAVAILABLE');
  }
  return Response.json({success:true,...data},{headers:{'Cache-Control':'private, no-store'}});
 }catch(error){return accessFailure(error);}
}
