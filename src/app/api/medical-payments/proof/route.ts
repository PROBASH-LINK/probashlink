import {AccessError,accessFailure} from '@/lib/security/access';
import {privateHeaders,readBody} from '@/lib/security/http';
import {MEDICAL_PROOF_MAX_BYTES,medicalFeeMinor} from '@/lib/medical-payments/model';
import {medicalPaymentId,requireMedicalPaymentActor,getMedicalPayment,submitMedicalProof} from '@/lib/medical-payments/server';
export const runtime='nodejs';
export const maxDuration=60;
export async function POST(request:Request){try{
 const contentType=request.headers.get('content-type');if(!contentType?.startsWith('multipart/form-data;'))throw new AccessError(415,'MULTIPART_REQUIRED');
 const body=await readBody(request,MEDICAL_PROOF_MAX_BYTES+32768);
 let form:FormData;try{form=await new Response(body as BodyInit,{headers:{'Content-Type':contentType}}).formData();}catch{throw new AccessError(400,'INVALID_PAYMENT_PROOF');}
 const names=['company','paymentId','requestId','reference','amount','file'];
 const language=form.get('language')??'bn';if(!['bn','en'].includes(String(language))||form.getAll('language').length>1)throw new AccessError(400,'INVALID_PAYMENT_INPUT');
 if([...form.keys()].some(key=>key!=='language'&&!names.includes(key))||names.some(key=>form.getAll(key).length!==1))throw new AccessError(400,'INVALID_PAYMENT_PROOF');
 const actor=await requireMedicalPaymentActor(form.get('company'),request),file=form.get('file');
 if(!(file instanceof File)||file.size<1||file.size>MEDICAL_PROOF_MAX_BYTES)throw new AccessError(400,'INVALID_PAYMENT_PROOF');
 const paymentId=medicalPaymentId(form.get('paymentId'));
 let amountMinor:number;try{amountMinor=medicalFeeMinor(form.get('amount'));}catch{throw new AccessError(400,'PAYMENT_AMOUNT_MISMATCH');}
 const saved=await getMedicalPayment(actor,{paymentId});
 if(!saved)throw new AccessError(404,'PAYMENT_NOT_FOUND');
 if(saved.amountMinor!==amountMinor)throw new AccessError(400,'PAYMENT_AMOUNT_MISMATCH');
 const payment=await submitMedicalProof(actor,{paymentId,requestId:medicalPaymentId(form.get('requestId')),reference:form.get('reference'),file,language:language as 'bn'|'en'},request);
 return Response.json({payment},{headers:privateHeaders});
}catch(error){return accessFailure(error);}}
