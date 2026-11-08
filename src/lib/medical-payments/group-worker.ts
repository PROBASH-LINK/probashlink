import 'server-only';
import {createHash,timingSafeEqual} from 'node:crypto';
import {AccessError} from '@/lib/security/access';
import {previewRuntime} from '@/lib/security/preview-write-policy';
import {isUuid} from '@/lib/security/policy';
import {passportReaderService} from '@/lib/passport-reader/server';
import {validatePassportReaderBytes} from '@/lib/passport-reader/file-validation';

export function requireMedicalGroupWorker(request:Request){
 const key=process.env.MEDICAL_GROUP_WORKER_TOKEN;
 if(process.env.MEDICAL_GROUP_WORKER_ENABLED!=='true'||previewRuntime(process.env)||process.env.VERCEL_ENV==='preview')throw new AccessError(503,'MEDICAL_GROUP_WORKER_DISABLED');
 const token=/^Bearer ([a-f0-9]{64})$/.exec(request.headers.get('authorization')??'')?.[1]??'';
 if(!key||!/^[a-f0-9]{64}$/.test(key)||!/^[a-f0-9]{64}$/.test(token)||!timingSafeEqual(Buffer.from(token),Buffer.from(key)))throw new AccessError(401,'WORKER_AUTH_REQUIRED');
}
export async function medicalGroupWorkerAction(body:Record<string,unknown>){
 const service=passportReaderService();
 if(body.action==='claim'){
  if(Object.keys(body).length!==1)throw new AccessError(400,'INVALID_WORKER_INPUT');
  const result=await service.rpc('app_medical_group_claim');
  if(result.error)throw new AccessError(503,'MEDICAL_GROUP_QUEUE_UNAVAILABLE');
  const job=result.data;
  if(job===null)return {job:null};
  const f=job?.file;
  if((job?.kind!==undefined&&job.kind!=='center-slip')||job?.company!=='alislah'||!isUuid(job.paymentId)||!isUuid(job.leaseToken)||typeof job.candidateName!=='string'||typeof job.passportNo!=='string'||
   f?.bucket!==(job.kind==='center-slip'?'medical-center-slips':'passport-reader-private')||!/^alislah\/[a-f0-9-]{36}\/[a-f0-9-]{36}$/.test(f.path??'')||
   !f.path.split('/').slice(1).every(isUuid)||!['image/jpeg','image/png','image/webp','application/pdf'].includes(f.mimeType)||
   !Number.isSafeInteger(f.byteSize)||f.byteSize<1||f.byteSize>5242880||!/^[a-f0-9]{64}$/.test(f.sha256??''))throw new AccessError(503,'INVALID_REFERRAL_JOB');
  const stored=await service.storage.from(f.bucket).download(f.path);
  if(stored.error||!stored.data)throw new AccessError(503,'REFERRAL_ATTACHMENT_UNAVAILABLE');
  const bytes=new Uint8Array(await stored.data.arrayBuffer());
  await validatePassportReaderBytes(bytes,{byte_size:f.byteSize,mime_type:f.mimeType});
  if(createHash('sha256').update(bytes).digest('hex')!==f.sha256)throw new AccessError(409,'REFERRAL_ATTACHMENT_CHANGED');
  // No Storage URL, payment amount, phone, or receipt is disclosed to this worker.
  return {job:{...(job.kind==='center-slip'?{kind:'center-slip'}:{}),paymentId:job.paymentId,company:job.company,leaseToken:job.leaseToken,candidateName:job.candidateName,passportNo:job.passportNo,
   file:{mimeType:f.mimeType,byteSize:f.byteSize,sha256:f.sha256,data:Buffer.from(bytes).toString('base64')}}};
 }
 if(body.action!=='transition'||Object.keys(body).some(k=>!['action','paymentId','leaseToken','transition','messageId'].includes(k))||
  !isUuid(body.paymentId)||!isUuid(body.leaseToken)||!['begin','sent','uncertain','release'].includes(String(body.transition))||
  (body.messageId!==undefined&&(typeof body.messageId!=='string'||body.messageId.length>250)))throw new AccessError(400,'INVALID_WORKER_INPUT');
 const result=await service.rpc('app_medical_group_transition',{p_payment_id:body.paymentId,p_lease_token:body.leaseToken,p_action:body.transition,p_message_id:body.messageId??null});
 if(result.error)throw new AccessError(503,'MEDICAL_GROUP_QUEUE_UNAVAILABLE');
 const response=result.data;
 if(!response||typeof response.ok!=='boolean'||response.ok&&body.transition==='begin'&&response.kind!=='center-slip'&&(!Number.isSafeInteger(response.dailyNumber)||response.dailyNumber<1||!/^\d{4}-\d{2}-\d{2}$/.test(response.deliveryDate??'')))throw new AccessError(503,'INVALID_WORKER_RESPONSE');
 return response;
}
