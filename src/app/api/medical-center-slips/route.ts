import {AccessError,accessFailure} from '@/lib/security/access';
import {privateHeaders,readBody} from '@/lib/security/http';
import {medicalPassportId,medicalPaymentId,medicalPaymentRpc,requireMedicalPaymentActor} from '@/lib/medical-payments/server';
import {readCenterSlip,uploadCenterSlip} from '@/lib/medical-payments/center-slip';
export const runtime='nodejs';
export const maxDuration=60;
export async function POST(request:Request){try{
 const contentType=request.headers.get('content-type');if(!contentType?.startsWith('multipart/form-data;'))throw new AccessError(415,'MULTIPART_REQUIRED');
 // Authenticate before parsing a potentially large body, then bind the posted record.
 const actor=await requireMedicalPaymentActor('alislah',request);
 const bytes=await readBody(request,4194304+32768);let form:FormData;
 try{form=await new Response(bytes as BodyInit,{headers:{'Content-Type':contentType}}).formData();}catch{throw new AccessError(400,'INVALID_CENTER_SLIP');}
 const replace=form.get('replace')==='1';if(form.has('replace')&&(!replace||form.getAll('replace').length!==1))throw new AccessError(400,'INVALID_CENTER_SLIP');if(replace&&!actor.master)throw new AccessError(403,'MEDICAL_PAYMENT_ACCESS_DENIED');
 const fields=['passportId','requestId','file'];if([...form.keys()].some(k=>!fields.includes(k)&&k!=='replace')||fields.some(k=>form.getAll(k).length!==1))throw new AccessError(400,'INVALID_CENTER_SLIP');
 const file=form.get('file');if(!(file instanceof File))throw new AccessError(400,'INVALID_CENTER_SLIP');
 return Response.json({slip:await uploadCenterSlip(actor,medicalPassportId(form.get('passportId')),medicalPaymentId(form.get('requestId')),file,request,replace)},{headers:privateHeaders});
}catch(error){return accessFailure(error);}}
export async function GET(request:Request){try{
 const url=new URL(request.url);if([...url.searchParams.keys()].some(k=>!['passportId','file','type'].includes(k))||url.searchParams.getAll('passportId').length!==1||url.searchParams.getAll('file').length>1||url.searchParams.getAll('type').length>1||(url.searchParams.has('type')&&!['original','combined'].includes(url.searchParams.get('type')!)))throw new AccessError(400,'INVALID_CENTER_SLIP');
 const actor=await requireMedicalPaymentActor('alislah',request),id=medicalPassportId(url.searchParams.get('passportId'));
 if(url.searchParams.get('file')==='1'){const f=await readCenterSlip(actor,id,url.searchParams.get('type')==='original'?'original':'combined');return new Response(f.bytes as BodyInit,{headers:{...privateHeaders,'Content-Type':f.mime,'Content-Disposition':`inline; filename="${f.filename}"`,'X-Content-Type-Options':'nosniff'}});}
 return Response.json({canReplace:actor.master,slip:await medicalPaymentRpc(actor,'app_medical_center_slip_get',{p_company:'alislah',p_passport_id:id})},{headers:privateHeaders});
}catch(error){return accessFailure(error);}}
