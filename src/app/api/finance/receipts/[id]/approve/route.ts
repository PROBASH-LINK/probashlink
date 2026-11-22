import { accessFailure, AccessError } from '@/lib/security/access';
import {requireReceiptAdmin} from '@/lib/finance/receipt-admin';
import { isUuid } from '@/lib/security/policy';
export const dynamic='force-dynamic';

export async function POST(request: Request, context: {params: Promise<{id:string}>}) {
 try {
  const {id}=await context.params;
  const actor=await requireReceiptAdmin(id,request);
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
