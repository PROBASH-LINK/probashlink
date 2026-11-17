import 'server-only';
import {createHash,timingSafeEqual} from 'node:crypto';
import {AccessError} from '@/lib/security/access';
import {previewRuntime} from '@/lib/security/preview-write-policy';
import {isUuid} from '@/lib/security/policy';
import {passportReaderService} from '@/lib/passport-reader/server';
import {validatePassportReaderBytes} from '@/lib/passport-reader/file-validation';
import {ALISLAH_MEDICAL_CENTER_CATALOG} from './centers';
import {GULSHAN_MEDICAL_GROUP_ROUTE,ROYAL_MEDICAL_GROUP_ROUTE,normalizedMedicalGroupName} from './group-routing';

function destination(input:unknown){
 if(!input||typeof input!=='object'||Array.isArray(input))throw new AccessError(503,'INVALID_MEDICAL_GROUP_DESTINATION');
 const value=input as Record<string,unknown>;
 const center=ALISLAH_MEDICAL_CENTER_CATALOG.find(item=>item.id===value.centerId);
 if(!center||value.medicalCode!==center.clinic.code||!['passport','center-slip'].includes(String(value.kind))||!isUuid(value.sourceId)||
    typeof value.groupId!=='string'||!/^[0-9]{5,30}(?:-[0-9]{5,20})?@g\.us$/.test(value.groupId)||
    typeof value.groupName!=='string'||!value.groupName.trim()||value.groupName.length>300||/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(value.groupName)||
    !Number.isSafeInteger(value.routeVersion)||Number(value.routeVersion)<1)throw new AccessError(503,'INVALID_MEDICAL_GROUP_DESTINATION');
 const requested=[GULSHAN_MEDICAL_GROUP_ROUTE,ROYAL_MEDICAL_GROUP_ROUTE].find(route=>route.centerId===center.id);
 if(requested&&normalizedMedicalGroupName(value.groupName)!==normalizedMedicalGroupName(requested.requestedGroupName))throw new AccessError(503,'MEDICAL_GROUP_DESTINATION_CHANGED');
 return {kind:value.kind,sourceId:value.sourceId,centerId:center.id,medicalCode:center.clinic.code,groupId:value.groupId,groupName:value.groupName,routeVersion:value.routeVersion};
}

export function requireMedicalGroupWorker(request:Request){
 const key=process.env.MEDICAL_GROUP_WORKER_TOKEN;
 if(process.env.MEDICAL_GROUP_WORKER_ENABLED!=='true'||previewRuntime(process.env)||process.env.VERCEL_ENV==='preview')throw new AccessError(503,'MEDICAL_GROUP_WORKER_DISABLED');
 const token=/^Bearer ([a-f0-9]{64})$/.exec(request.headers.get('authorization')??'')?.[1]??'';
 if(!key||!/^[a-f0-9]{64}$/.test(key)||!/^[a-f0-9]{64}$/.test(token)||!timingSafeEqual(Buffer.from(token),Buffer.from(key)))throw new AccessError(401,'WORKER_AUTH_REQUIRED');
 if(request.headers.get('x-medical-worker-version')!=='2')throw new AccessError(409,'MEDICAL_WORKER_UPGRADE_REQUIRED');
}
export async function medicalGroupWorkerAction(body:Record<string,unknown>){
 const service=passportReaderService();
 if(body.action==='claim'){
  if(Object.keys(body).length!==1)throw new AccessError(400,'INVALID_WORKER_INPUT');
  const result=await service.rpc('app_medical_group_claim');
  if(result.error)throw new AccessError(503,'MEDICAL_GROUP_QUEUE_UNAVAILABLE');
  const job=result.data;
  if(job===null)return {job:null};
  const target=destination(job);
  const f=job?.file;
  if(job?.company!=='alislah'||!isUuid(job.paymentId)||target.sourceId!==job.paymentId||!isUuid(job.leaseToken)||typeof job.candidateName!=='string'||!job.candidateName.trim()||job.candidateName.length>160||/[\u0000-\u001f\u007f]/u.test(job.candidateName)||typeof job.passportNo!=='string'||!/^[A-Z0-9]{5,20}$/.test(job.passportNo)||
   f?.bucket!==(job.kind==='center-slip'?'medical-center-slips':'passport-reader-private')||!/^alislah\/[a-f0-9-]{36}\/[a-f0-9-]{36}$/.test(f.path??'')||
   !f.path.split('/').slice(1).every(isUuid)||!['image/jpeg','image/png','image/webp','application/pdf'].includes(f.mimeType)||
   !Number.isSafeInteger(f.byteSize)||f.byteSize<1||f.byteSize>5242880||!/^[a-f0-9]{64}$/.test(f.sha256??''))throw new AccessError(503,'INVALID_REFERRAL_JOB');
  const stored=await service.storage.from(f.bucket).download(f.path);
  if(stored.error||!stored.data)throw new AccessError(503,'REFERRAL_ATTACHMENT_UNAVAILABLE');
  const bytes=new Uint8Array(await stored.data.arrayBuffer());
  await validatePassportReaderBytes(bytes,{byte_size:f.byteSize,mime_type:f.mimeType});
  if(createHash('sha256').update(bytes).digest('hex')!==f.sha256)throw new AccessError(409,'REFERRAL_ATTACHMENT_CHANGED');
  // No Storage URL, payment amount, phone, or receipt is disclosed to this worker.
  return {job:{...target,paymentId:job.paymentId,company:job.company,leaseToken:job.leaseToken,candidateName:job.candidateName,passportNo:job.passportNo,
   file:{mimeType:f.mimeType,byteSize:f.byteSize,sha256:f.sha256,data:Buffer.from(bytes).toString('base64')}}};
 }
 if(body.action!=='transition'||Object.keys(body).some(k=>!['action','paymentId','leaseToken','transition','messageId'].includes(k))||
  !isUuid(body.paymentId)||!isUuid(body.leaseToken)||!['begin','sent','uncertain','release'].includes(String(body.transition))||
  (body.messageId!==undefined&&(typeof body.messageId!=='string'||body.messageId.length>250)))throw new AccessError(400,'INVALID_WORKER_INPUT');
 const result=await service.rpc('app_medical_group_transition',{p_payment_id:body.paymentId,p_lease_token:body.leaseToken,p_action:body.transition,p_message_id:body.messageId??null});
 if(result.error)throw new AccessError(503,'MEDICAL_GROUP_QUEUE_UNAVAILABLE');
 const response=result.data;
 if(!response||typeof response.ok!=='boolean'||response.ok&&body.transition==='begin'&&response.kind!=='center-slip'&&(!Number.isSafeInteger(response.dailyNumber)||response.dailyNumber<1||!/^\d{4}-\d{2}-\d{2}$/.test(response.deliveryDate??'')))throw new AccessError(503,'INVALID_WORKER_RESPONSE');
 if(response.ok&&body.transition==='begin'){
  const target=destination(response);
  if(target.sourceId!==body.paymentId)throw new AccessError(503,'INVALID_WORKER_RESPONSE');
 }
 return response;
}
