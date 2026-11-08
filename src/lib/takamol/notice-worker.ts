import {decodeTakamolInlineFile} from './inline-file';
import 'server-only';
import {createHash} from 'node:crypto';
import type {SupabaseClient} from '@supabase/supabase-js';
import {isUuid} from '@/lib/security/policy';
import {validatePassportReaderBytes} from '@/lib/passport-reader/file-validation';
import {FINGER_SCHEDULE_MAX_BYTES,validateFingerScheduleBytes} from '@/lib/mofa-passengers/finger-validation';
import {persistTakamolReceipt} from './receipt-store';
import {approvedTakamolTemplateName,deliverTakamolNotice,type TakamolDeliveryPorts} from './delivery';
import {paymentReminderTemplateReady} from './payment-reminder-template';
import {fingerScheduleTemplateReady} from './finger-template';
import {takamolDeliveryLedger} from './delivery-store';
import {buildTakamolTemplatePlan,type TemplatePlanInput} from './template-plan';
import manifest from './template-manifest.json';
import {issueNoticeAccountCapability,noticeAccountCapabilityReady} from './account-link-issuer';
import {prepareTakamolPassportImage} from './passport-original-image';

type Ports={sender:TakamolDeliveryPorts['sender'];transport?:typeof fetch;scheduleCallingReady:boolean};
/** Resolves only server-owned context. Sends each recipient via the durable ledger. */
export async function processTakamolNotice(service:SupabaseClient,noticeId:string,ports:Ports){
 if(!isUuid(noticeId))throw Error('INVALID_NOTICE');
 const context=async()=>{const r=await service.rpc('app_takamol_notice_context',{p_notice:noticeId});if(r.error)throw Error('NOTICE_CONTEXT_FAILED');return r.data;};
 let n=await context();if(!n)return {state:'idle' as const};
 const validate=()=>{if(n.noticeId!==noticeId||n.companyId!=='alislah'||!isUuid(n.jobId)||!Number.isSafeInteger(n.passportId)||n.passportId<1||!Array.isArray(n.recipients)||n.recipients.length>100||n.recipients.some((p:unknown)=>typeof p!=='string'||!/^[1-9]\d{7,14}$/.test(p)))throw Error('INVALID_NOTICE_CONTEXT');};
 validate();
 if(n.kind==='payment_reminder'&&!paymentReminderTemplateReady())return {state:'template_unverified' as const};
 // Legacy job identifiers remain locators, never anonymous authorization.
 // Reuse one encrypted capability across durable retries of the same IT task.
 const accountLink=n.kind==='it_account'?await issueNoticeAccountCapability(service,noticeId,n.jobId):null;
 if(n.kind==='schedule'&&!ports.scheduleCallingReady)return {state:'calling_setup_required' as const};
 if(n.kind==='payment_receipt'&&!n.media){await persistTakamolReceipt(service,n.jobId);n=await context();if(!n)return {state:'idle' as const};validate();}
 const transport=ports.transport??fetch;
 // A pending Finger template is a recoverable queue state. Do not repeatedly
 // upload private PDFs while approval is missing or the template has drifted.
 if(n.kind==='finger_schedule'){
  if(!fingerScheduleTemplateReady())return {state:'template_unverified' as const};
  const sender=await ports.sender();
  if(!sender||!sender.enabled||sender.company!=='alislah'||sender.phoneId!=='1316430438228100'||sender.wabaId!=='1388377416316756'||sender.version!=='v25.0')return {state:'setup_required' as const};
  const definition=manifest.alislah_finger_schedule;
  try{
   const check=await transport(`https://graph.facebook.com/v25.0/${sender.wabaId}/message_templates?name=alislah_finger_schedule&fields=name,status,category,language,components&limit=100`,{headers:{Authorization:`Bearer ${sender.token}`},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)});
   if(!check.ok||!approvedTakamolTemplateName(await check.json(),'alislah_finger_schedule',definition.componentsSha256))return {state:'template_unverified' as const};
  }catch{return {state:'deferred' as const};}
 }
 let mediaId:string|undefined,mediaMime:string|undefined;
 if(n.kind!=='payment_request'&&n.kind!=='payment_reminder'){
  const m=n.media,passport=n.kind==='it_account';
  const expected=passport?'passport':n.kind==='payment_receipt'?'receipt':n.kind==='schedule'?'schedule':n.kind==='finger_schedule'?'finger_schedule':'certificate';
  if(!m||m.kind!==expected||!isUuid(m.id)||!/^[a-f0-9]{64}$/.test(m.sha256))throw Error('NOTICE_MEDIA_MISSING');
  if(passport?!['image/jpeg','image/png','image/webp'].includes(m.mime):m.mime!=='application/pdf')return {state:'media_format_required' as const};
  let bytes:Uint8Array;
  if(passport&&m.storage==='inline'){
   if(m.id!==n.jobId||m.jobId!==n.jobId||m.passportId!==n.passportId)throw Error('NOTICE_MEDIA_SCOPE');
   bytes=decodeTakamolInlineFile(m);
  }else{
   // Verified documents can have a distinct upload UUID in their stored path.
   // The canonical notice context binds document ID, job and SHA256; retain the
   // exact company/job boundary without confusing document ID with upload ID.
   const parts=typeof m.path==='string'?m.path.split('/'):[];
   if(passport?(m.bucket!=='passport-reader-private'||!isUuid(m.actorId)||m.path!==`alislah/${m.actorId}/${m.id}`):(m.bucket!=='takamol-documents'||parts.length!==3||parts[0]!=='alislah'||parts[1]!==n.jobId||!isUuid(parts[2])))throw Error('NOTICE_MEDIA_SCOPE');
   const file=await service.storage.from(m.bucket).download(m.path);
   if(file.error||!file.data||file.data.size>(n.kind==='finger_schedule'?FINGER_SCHEDULE_MAX_BYTES:10*1024*1024))throw Error('NOTICE_FILE_UNAVAILABLE');
   bytes=new Uint8Array(await file.data.arrayBuffer());
   if(createHash('sha256').update(bytes).digest('hex')!==m.sha256)throw Error('NOTICE_FILE_CHANGED');
  }
  if(n.kind==='finger_schedule')await validateFingerScheduleBytes(bytes,bytes.length);
  else await validatePassportReaderBytes(bytes,{mime_type:m.mime,byte_size:bytes.length});
  const sender=await ports.sender();
  if(!sender||!sender.enabled||sender.company!=='alislah'||sender.phoneId!=='1316430438228100'||sender.wabaId!=='1388377416316756'||sender.version!=='v25.0')return {state:'setup_required' as const};
  // Use the saved passport copy. AI/crop claims are not part of delivery.
  let uploadMime=m.mime;
  if(passport){
   const original=await prepareTakamolPassportImage(bytes,m.mime);
   bytes=original.bytes;uploadMime=original.mimeType;
  }
  // Recheck the source and live capability after the file read/format preparation.
  const fresh=await context();if(!fresh||JSON.stringify(fresh.media)!==JSON.stringify(m)||['jobId','passportId','name','passport'].some(k=>fresh[k]!==n[k])||(accountLink&&!await noticeAccountCapabilityReady(service,accountLink.hash,n.jobId)))throw Error('NOTICE_CONTEXT_CHANGED');
  const form=new FormData();form.set('messaging_product','whatsapp');form.set('type',uploadMime);form.set('file',new Blob([new Uint8Array(bytes)],{type:uploadMime}),passport?'passport-image':n.kind==='finger_schedule'?'finger-schedule.pdf':`takamol-${expected}.pdf`);
  const r=await transport(`https://graph.facebook.com/v25.0/${sender.phoneId}/media`,{method:'POST',body:form,headers:{Authorization:`Bearer ${sender.token}`},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)});
  if(!r.ok)throw Error('NOTICE_MEDIA_UPLOAD_FAILED');const uploaded=await r.json();
  if(typeof uploaded.id!=='string'||!/^\d{1,100}$/.test(uploaded.id))throw Error('NOTICE_MEDIA_UNCONFIRMED');mediaId=uploaded.id;mediaMime=uploadMime;
 }
 const results=[];
 for(const phone of n.recipients as string[]){
  const input:TemplatePlanInput={companyId:n.companyId,jobId:n.jobId,passportId:n.passportId,kind:n.kind,attempt:n.attempt,name:n.name,passport:n.passport,examDate:n.examDate??undefined,fingerDate:n.fingerDate??undefined,linkToken:accountLink?.token??n.linkToken??undefined,recipient:{companyId:n.companyId,audience:n.audience,phone,active:true},...(mediaId?{media:{companyId:n.companyId,jobId:n.jobId,passportId:n.passportId,kind:n.media.kind,mime:mediaMime!,id:mediaId}}:{})};
  buildTakamolTemplatePlan(input);
  const ledger=takamolDeliveryLedger(service,noticeId);
  results.push(await deliverTakamolNotice(input,{sender:ports.sender,transport,templateHash:async name=>manifest[name as keyof typeof manifest]?.componentsSha256??null,...ledger,begin:async(key,hash,payloadText)=>{const fresh=await context();if(!fresh||!fresh.recipients.includes(phone)||['jobId','passportId','kind','audience','attempt','name','passport','examDate','fingerDate','linkToken','media'].some(k=>JSON.stringify(fresh[k])!==JSON.stringify(n[k]))||(accountLink&&!await noticeAccountCapabilityReady(service,accountLink.hash,n.jobId)))return false;return ledger.begin(key,hash,payloadText);}}));
 }
 return {state:'processed' as const,results};
}
