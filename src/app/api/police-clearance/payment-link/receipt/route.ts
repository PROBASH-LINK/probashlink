import {AccessError,accessFailure} from '@/lib/security/access';
import {privateHeaders,readJson} from '@/lib/security/http';
import {policeService,policeToken,policeRpc} from '@/lib/police-clearance/server';
import {policeReceipt} from '@/lib/police-clearance/receipt';
export const runtime='nodejs';export const dynamic='force-dynamic';
export async function POST(request:Request){try{
 const s=policeService(request),b=await readJson(request,1024);if(Object.keys(b).length!==1)throw new AccessError(400,'INVALID_POLICE_INPUT');
 const receipt=await policeReceipt(s,await policeRpc(s,'app_police_clearance_receipt_context',{p_job:null,p_token:policeToken(b.token)}));
 return new Response(new Uint8Array(receipt.bytes),{headers:{...privateHeaders,'Content-Type':'application/pdf','Content-Disposition':`inline; filename="${receipt.receiptNumber}.pdf"`,'Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'}});
}catch(e){return accessFailure(e);}}
