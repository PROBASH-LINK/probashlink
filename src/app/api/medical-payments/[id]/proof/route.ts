import {accessFailure} from '@/lib/security/access';
import {privateHeaders} from '@/lib/security/http';
import {medicalPaymentFile,requireMedicalPaymentActor} from '@/lib/medical-payments/server';
export const runtime='nodejs';
export async function GET(request:Request,{params}:{params:Promise<{id:string}>}){try{
 const actor=await requireMedicalPaymentActor(new URL(request.url).searchParams.get('company'),request),{id}=await params;
 const file=await medicalPaymentFile(actor,id,'proof');
 return new Response(file.bytes as BodyInit,{headers:{...privateHeaders,'Content-Type':file.mimeType,'Content-Disposition':'inline','Cross-Origin-Resource-Policy':'same-origin'}});
}catch(error){return accessFailure(error);}}
