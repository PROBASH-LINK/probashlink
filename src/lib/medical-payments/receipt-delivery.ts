import 'server-only';
import {createHash} from 'node:crypto';
import {whatsappSubmission} from '../../../supabase/functions/_shared/official-meta/whatsapp-ack';
import {isUuid} from '@/lib/security/policy';
import {validatePassportReaderBytes} from '@/lib/passport-reader/file-validation';
import {deliveryMedicalCenter} from './assigned-center';
import {savedMedicalReceipt} from './receipt-artifact';
import {medicalDocumentBrand} from './document-brand';
import type {MedicalPaymentDocumentData} from './pdf';

type Store={rpc:(name:string,args?:Record<string,unknown>)=>PromiseLike<{data:unknown;error:unknown}>;storage:{from:(bucket:string)=>{download:(path:string)=>PromiseLike<{data:Blob|null;error:unknown}>}}};
type DeliveryJob={company:'alislah';paymentId:string;leaseToken:string;destination:string;language:'en';passenger:Omit<MedicalPaymentDocumentData['passenger'],'photoBytes'>;document:MedicalPaymentDocumentData['document'];photo:{bucket:string;path:string;mimeType:string;byteSize:number;sha256:string};receipt?:NonNullable<MedicalPaymentDocumentData['receipt']>};
function object(value:unknown):Record<string,unknown>|null{return value!==null&&typeof value==='object'&&!Array.isArray(value)?value as Record<string,unknown>:null;}
type Sender={token:string;phoneId:string;wabaId:string;version:string;template:string;language:string};
export const receiptTemplateBody='সম্মানিত *{{1}}*, আপনার মেডিকেল ফি পেমেন্ট সম্পন্ন হয়েছে।\n\n_*নোটঃ* মেডিকেল ফি ও সার্ভিস চার্জ অফেরতযোগ্য_';
export const medicalTemplateFooter='AL ISLAH INTERNATIONAL RL-1628';
function senderValid(value:unknown):value is Sender{const s=value as Partial<Sender>|null;return !!s&&s.phoneId==='1316430438228100'&&s.wabaId==='1388377416316756'&&s.version==='v25.0'&&s.template==='alislah_medical_payment_receipt'&&s.language==='bn'&&typeof s.token==='string'&&s.token.length>=20&&s.token.length<=4096&&!/\s/.test(s.token);}
export function receiptTemplateApproved(value:unknown){
 const templates=object(value)?.data;if(!Array.isArray(templates))return false;
 const matches=templates.map(object).filter(t=>t?.name==='alislah_medical_payment_receipt'&&t.language==='bn');
 const t=matches.length===1?matches[0]:null;
 const components=t?.components;if(!t||t.status!=='APPROVED'||t.category!=='UTILITY'||!Array.isArray(components)||components.length!==3)return false;
 return components.some(raw=>{const c=object(raw);return c?.type==='HEADER'&&c.format==='DOCUMENT';})&&components.some(raw=>{const c=object(raw);return c?.type==='BODY'&&c.text===receiptTemplateBody;})&&components.some(raw=>{const c=object(raw);return c?.type==='FOOTER'&&c.text===medicalTemplateFooter;});
}
export function validReceiptClaim(value:unknown):value is DeliveryJob{
 const j=value as Partial<DeliveryJob>|null;
 const f=j?.photo;
 return !!j&&j.company==='alislah'&&isUuid(j.paymentId)&&isUuid(j.leaseToken)&&/^[1-9][0-9]{7,14}$/.test(j.destination??'')&&j.language==='en'&&
 typeof j.passenger?.name==='string'&&j.passenger.name.length>0&&j.passenger.name.length<=200&&typeof j.passenger.passportNo==='string'&&
 j.document?.reference===`MED-${j.paymentId.replaceAll('-','').toUpperCase()}`&&j.receipt?.status==='completed'&&Number.isSafeInteger(j.receipt.amountMinor)&&j.receipt.amountMinor>0&&j.receipt.amountMinor<=100000000&&j.receipt.currency==='BDT'&&typeof j.receipt.transactionReference==='string'&&j.receipt.transactionReference.length>0&&j.receipt.completedAt===j.document?.issuedAt&&typeof j.document.issuedAt==='string'&&Number.isFinite(Date.parse(j.document.issuedAt))&&
 f?.bucket==='passport-reader-private'&&typeof f.path==='string'&&f.path.split('/').length===3&&f.path.split('/')[0]==='alislah'&&f.path.split('/').slice(1).every(isUuid)&&
 ['image/jpeg','image/png','image/webp'].includes(f.mimeType)&&Number.isSafeInteger(f.byteSize)&&f.byteSize>0&&f.byteSize<=5242880&&/^[a-f0-9]{64}$/.test(f.sha256??'');
}
export function receiptMessagePayload(j:DeliveryJob,mediaId:string){
 return {messaging_product:'whatsapp',recipient_type:'individual',to:j.destination,type:'template',biz_opaque_callback_data:`medical-receipt:${j.paymentId}`,
 template:{name:'alislah_medical_payment_receipt',language:{code:'bn'},components:[
 {type:'header',parameters:[{type:'document',document:{id:mediaId,filename:`medical-receipt-${j.paymentId}.pdf`}}]},
 {type:'body',parameters:[{type:'text',text:j.passenger.name}]}
 ]}};
}
/** Verify approval before taking a job. A message with an unknown result is never retried. */
export async function runMedicalReceiptDelivery(store:Store,transport:typeof fetch=fetch,artifact=savedMedicalReceipt){
 const sender=await store.rpc('app_medical_receipt_sender');if(sender.error||!senderValid(sender.data))return {state:'setup_required'};
 const config=sender.data;
 const json=async(response:Response)=>{if(!response.ok)throw Error('PROVIDER_UNAVAILABLE');return response.json();};
 const options={headers:{Authorization:`Bearer ${config.token}`},redirect:'error' as const,cache:'no-store' as const,signal:AbortSignal.timeout(15000)};
 const templates=await json(await transport(`https://graph.facebook.com/v25.0/${config.wabaId}/message_templates?name=alislah_medical_payment_receipt&fields=name,status,category,language,components&limit=100`,options));
 if(!receiptTemplateApproved(templates))return {state:'template_pending'};
 const claim=await store.rpc('app_medical_receipt_claim');if(claim.error)throw Error('RECEIPT_QUEUE_UNAVAILABLE');if(claim.data===null)return {state:'idle'};
 const job=claim.data;if(!validReceiptClaim(job))throw Error('INVALID_RECEIPT_JOB');
 let phase:'preparation'|'begin'|'sending'='preparation';
 const transition=async(action:string,value:string|null=null)=>{const r=await store.rpc('app_medical_receipt_transition',{p_payment_id:job.paymentId,p_lease_token:job.leaseToken,p_action:action,p_value:value});if(r.error||typeof r.data!=='boolean')throw Error('DELIVERY_TRANSITION_UNCONFIRMED');return r.data;};
 try{
  const pdf=await artifact(job.company,job.paymentId,job.language,async():Promise<MedicalPaymentDocumentData>=>{
   const photo=await store.storage.from(job.photo.bucket).download(job.photo.path);if(photo.error||!photo.data)throw Error('PHOTO_UNAVAILABLE');
   const bytes=new Uint8Array(await photo.data.arrayBuffer());await validatePassportReaderBytes(bytes,{mime_type:job.photo.mimeType,byte_size:job.photo.byteSize});
   if(createHash('sha256').update(bytes).digest('hex')!==job.photo.sha256)throw Error('PHOTO_CHANGED');
   const center=await deliveryMedicalCenter(store,job.paymentId,job.leaseToken,'receipt');
   return {language:job.language,company:medicalDocumentBrand(job.company),clinic:center.clinic,passenger:{...job.passenger,photoBytes:bytes},document:job.document,receipt:job.receipt};
  });
  const form=new FormData();form.set('messaging_product','whatsapp');form.set('type','application/pdf');form.set('file',new Blob([new Uint8Array(pdf.bytes)],{type:'application/pdf'}),'medical-receipt.pdf');
  const media=await json(await transport(`https://graph.facebook.com/v25.0/${config.phoneId}/media`,{...options,signal:AbortSignal.timeout(15000),method:'POST',body:form}));
  if(typeof media.id!=='string'||!/^\d{1,100}$/.test(media.id))throw Error('MEDIA_UNCONFIRMED');
  // Revalidate the live sender switch after generation/upload, before committing send intent.
  const fresh=await store.rpc('app_medical_receipt_sender');if(fresh.error||!senderValid(fresh.data)||fresh.data.token!==config.token)throw Error('SENDER_CHANGED');
  phase='begin';
  if(!await transition('begin',pdf.sha256))return {state:'deferred'};
  phase='sending';
  const response=await transport(`https://graph.facebook.com/v25.0/${config.phoneId}/messages`,{...options,signal:AbortSignal.timeout(15000),method:'POST',headers:{...options.headers,'Content-Type':'application/json'},body:JSON.stringify(receiptMessagePayload(job,media.id))});
  const sent=await whatsappSubmission(response,job.destination);
  if(sent.state!=='accepted')throw Error('MESSAGE_UNCONFIRMED');
  try{return {state:await transition('accepted',sent.providerId)?'accepted':'pending_reconciliation'};}catch{return {state:'pending_reconciliation'};}
 }catch(error){
  const code=error instanceof Error&&/^(MEDICAL_[A-Z_]+|PHOTO_UNAVAILABLE|PHOTO_CHANGED|PROVIDER_UNAVAILABLE|MEDIA_UNCONFIRMED|SENDER_CHANGED|MESSAGE_UNCONFIRMED)$/.test(error.message)?error.message:'PRE_SEND_CHECK_FAILED';
  console.error('medical_delivery_failed',{kind:'receipt',phase,code});
  // A lost begin response may mean a durable send reservation was recorded.
  if(phase==='begin')return {state:'pending_reconciliation'};
  try{
   if(await transition(phase==='sending'?'uncertain':'release'))return {state:phase==='sending'?'uncertain':'deferred'};
  }catch{/* Preserve the existing lease or send reservation for reconciliation. */}
  return {state:'pending_reconciliation'};
 }
}
