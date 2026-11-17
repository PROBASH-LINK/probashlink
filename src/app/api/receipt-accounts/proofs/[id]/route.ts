import {accessFailure} from '@/lib/security/access';
import {privateHeaders} from '@/lib/security/http';
import {receiptProofFile,requireReceiptAccountsActor} from '@/lib/receipt-accounts/server';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export async function GET(request:Request,{params}:{params:Promise<{id:string}>}){try{
 const actor=await requireReceiptAccountsActor('alislah',request),{id}=await params;
 const {proof,bytes}=await receiptProofFile(actor,id);
 return new Response(new Uint8Array(bytes).buffer,{headers:{...privateHeaders,'Content-Type':proof.mimeType,'Content-Length':String(bytes.length),'Content-Security-Policy':"default-src 'none'; sandbox",'Content-Disposition':`inline; filename="payment-proof.${proof.mimeType==='application/pdf'?'pdf':proof.mimeType==='image/jpeg'?'jpg':proof.mimeType==='image/png'?'png':'webp'}"`}});
}catch(error){return accessFailure(error);}}
