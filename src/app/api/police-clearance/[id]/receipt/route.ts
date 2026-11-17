import {accessFailure} from '@/lib/security/access';
import {privateHeaders} from '@/lib/security/http';
import {passportReaderService} from '@/lib/passport-reader/server';
import {policeActor,policeId,policeRpc} from '@/lib/police-clearance/server';
import {policeReceipt} from '@/lib/police-clearance/receipt';
export const runtime='nodejs';export const dynamic='force-dynamic';
export async function GET(request:Request,{params}:{params:Promise<{id:string}>}){try{
 const a=await policeActor(request),id=policeId((await params).id),context=await policeRpc(a.supabase,'app_police_clearance_receipt_context',{p_job:id,p_token:null});
 const receipt=await policeReceipt(passportReaderService(),context);
 return new Response(new Uint8Array(receipt.bytes),{headers:{...privateHeaders,'Content-Type':'application/pdf','Content-Disposition':`inline; filename="${receipt.receiptNumber}.pdf"`,'X-Content-Type-Options':'nosniff'}});
}catch(e){return accessFailure(e);}}
