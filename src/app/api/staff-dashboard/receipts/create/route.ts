import { privateHeaders } from '@/lib/security/http';
import { AccessError, accessFailure } from '@/lib/security/access';
import { object, positiveId, staffRpcError, unavailable } from '@/lib/staff-dashboard/data';
import { receiptActor, receiptInput } from '@/lib/staff-dashboard/data-finance';
import { staffBody } from '@/lib/staff-dashboard/data-http';
export const dynamic='force-dynamic';
export async function POST(request:Request) {
  try {
    const input=receiptInput(await staffBody(request));
    const {actor,available}=await receiptActor(request,input.role,input.agency);
    if(!available)throw new AccessError(409,'STAFF_RECEIPT_SOURCE_UNAVAILABLE');
    const {data,error}=await actor.client.rpc('s15_staff_receipt_create',{p_role:input.role,p_agency:input.agency,
      p_passport:input.passportId,p_account:input.accountId,p_request:input.requestId,p_amount:input.amount,p_expected:input.expected,p_confirmed:true});
    if(error)return staffRpcError(error.code,error.message);
    const [whole,fraction='']=input.amount.split('.');
    const amount=whole+'.'+fraction.padEnd(2,'0');
    if(!object(data)||data.ok!==true||data.role!==input.role||data.agencyId!==input.agency||!positiveId(data.id)||data.status!=='approved'||data.amount!==amount)
      return unavailable();
    return Response.json({ok:true,role:input.role,agencyId:input.agency,id:data.id,status:'approved',amount},{headers:privateHeaders});
  }catch(error){return accessFailure(error);}
}
