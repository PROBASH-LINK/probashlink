import 'server-only';
import {createHash} from 'node:crypto';
import type {SupabaseClient} from '@supabase/supabase-js';
import {isUuid} from '@/lib/security/policy';
import {approvedTakamolTemplateName} from '@/lib/takamol/delivery';
import {checkedPoliceRow,type PoliceRow} from './model';
import {policeRpc,policeToken} from './server';
import {policeReceipt} from './receipt';
import {policeDocumentBytes} from './documents';
import {policeTemplate,policeTemplateHash,type PoliceNoticeKind,type PoliceAudience} from './templates';
type Sender={enabled:true;company:'alislah';phoneId:string;wabaId:string;token:string;version:'v25.0'};
type Notice={noticeId:string;jobId:string;kind:PoliceNoticeKind;audience:PoliceAudience;destination:string;token:string|null;payment:PoliceRow};
function sender(value:unknown):Sender|null{const s=value as Sender|null;return s?.enabled===true&&s.company==='alislah'&&s.phoneId==='1316430438228100'&&s.wabaId==='1388377416316756'&&s.version==='v25.0'&&typeof s.token==='string'&&s.token.length>=20&&s.token.length<=4096&&!/\s/.test(s.token)?s:null;}
function notice(value:unknown,id:string):Notice|null{
 if(value===null)return null;const n=value as Notice;
 if(!n||n.noticeId!==id||!isUuid(n.jobId)||!['payment_request','payment_receipt','documents_request','clearance_complete'].includes(n.kind)||!['passenger','staff'].includes(n.audience)||!/^[1-9][0-9]{7,14}$/.test(n.destination))throw Error('INVALID_POLICE_NOTICE');
 checkedPoliceRow(n.payment);if(n.payment.id!==n.jobId||n.kind==='payment_receipt'&&(n.audience!=='passenger'||n.payment.state!=='paid')||n.kind==='payment_request'&&n.payment.state!=='awaiting_proof')throw Error('INVALID_POLICE_NOTICE');
 if(n.kind==='payment_request')policeToken(n.token);
 if(n.kind==='documents_request'&&n.audience==='passenger')policeToken(n.token);
 if(n.kind==='clearance_complete'&&n.payment.workflowState!=='completed')throw Error('INVALID_POLICE_NOTICE');
 if(n.kind==='documents_request'&&(!n.payment.receiptAcceptedAt||!n.payment.documentsRequestAt||Date.parse(n.payment.documentsRequestAt)>Date.now()))throw Error('POLICE_REMINDER_NOT_DUE');
 return n;
}
async function clearancePdf(bytes:Uint8Array,mime:string):Promise<Uint8Array>{
 if(mime==='application/pdf')return bytes;
 const sharp=(await import('sharp')).default,source=await sharp(bytes,{limitInputPixels:20000000,failOn:'error'}).rotate().flatten({background:'#ffffff'}).jpeg({quality:94}).toBuffer();
 const {PDFDocument}=await import('pdf-lib'),pdf=await PDFDocument.create(),image=await pdf.embedJpg(source),scale=Math.min(555/image.width,802/image.height),page=pdf.addPage([595.276,841.89]);
 page.drawImage(image,{x:(595.276-image.width*scale)/2,y:(841.89-image.height*scale)/2,width:image.width*scale,height:image.height*scale});return pdf.save();
}
/** Explicitly callable, default-disabled. Does not register a scheduler or activate a provider. */
export async function processPoliceNotice(service:SupabaseClient,id:string,transport:typeof fetch=fetch){
 if(!isUuid(id))throw Error('INVALID_POLICE_NOTICE');
 const get=async()=>notice(await policeRpc(service,'app_police_clearance_notice',{p_id:id}),id);
 const n=await get();if(!n)return {state:'idle' as const};
 const s=sender(await policeRpc(service,'app_police_clearance_sender'));if(!s)return {state:'disabled' as const};
 const template=policeTemplate(n.kind,n.audience),hash=policeTemplateHash(n.kind,n.audience);
 const options=()=>({headers:{Authorization:`Bearer ${s.token}`},cache:'no-store' as const,redirect:'error' as const,signal:AbortSignal.timeout(15000)});
 try{
  const r=await transport(`https://graph.facebook.com/${s.version}/${s.wabaId}/message_templates?name=${template.name}&fields=name,status,category,language,components&limit=100`,options());
  if(!r.ok||!approvedTakamolTemplateName(await r.json(),template.name,hash))return {state:'template_pending' as const};
 }catch{return {state:'deferred' as const};}
 let mediaId:string|null=null;
 if(n.kind==='payment_receipt'||n.kind==='clearance_complete'){
  let bytes:Uint8Array,filename:string;
  if(n.kind==='payment_receipt'){const receipt=await policeReceipt(service,await policeRpc(service,'app_police_clearance_receipt_context',{p_job:n.jobId,p_token:null}));bytes=receipt.bytes;filename=`${receipt.receiptNumber}.pdf`;}
  else{const file=await policeDocumentBytes(service,await policeRpc(service,'app_police_clearance_completion_file',{p_job:n.jobId}));bytes=await clearancePdf(file.bytes,file.mime);filename='police-clearance.pdf';}
  const form=new FormData();form.set('messaging_product','whatsapp');form.set('type','application/pdf');form.set('file',new Blob([new Uint8Array(bytes)],{type:'application/pdf'}),filename);
  try{const r=await transport(`https://graph.facebook.com/${s.version}/${s.phoneId}/media`,{...options(),method:'POST',body:form});if(!r.ok)return {state:'deferred' as const};const data=await r.json();if(typeof data.id!=='string'||!/^\d{1,100}$/.test(data.id))return {state:'deferred' as const};mediaId=data.id;}catch{return {state:'deferred' as const};}
 }
 const components:unknown[]=[];
 if(mediaId)components.push({type:'header',parameters:[{type:'document',document:{id:mediaId,filename:n.kind==='payment_receipt'?`${n.payment.receiptNumber}.pdf`:'police-clearance.pdf'}}]});
 components.push({type:'body',parameters:[n.payment.name,n.payment.passportNo,...(['documents_request','clearance_complete'].includes(n.kind)?[]:['১০,০০০'])].map(text=>({type:'text',text}))});
 if(n.kind==='payment_request')components.push({type:'button',sub_type:'url',index:'0',parameters:[{type:'text',text:n.token}]});
 if(n.kind==='documents_request')components.push({type:'button',sub_type:'url',index:'0',parameters:[{type:'text',text:n.audience==='staff'?n.jobId:n.token}]});
 const payload={messaging_product:'whatsapp',recipient_type:'individual',to:n.destination,type:'template',biz_opaque_callback_data:`police:${id}`,template:{name:template.name,language:{code:'bn'},components}};
 const freshSender=sender(await policeRpc(service,'app_police_clearance_sender')),fresh=await get();
 if(!freshSender||freshSender.token!==s.token||!fresh||JSON.stringify(fresh)!==JSON.stringify(n))return {state:'deferred' as const};
 const digest=createHash('sha256').update(JSON.stringify(payload)).digest('hex');
 // No message POST follows an ambiguous begin response; the durable sending state blocks retries.
 try{if(await policeRpc(service,'app_police_clearance_delivery_begin',{p_notice:id,p_destination:n.destination,p_hash:digest})!==true)return {state:'deferred' as const};}catch{return {state:'pending_reconciliation' as const};}
 let providerId:string;
 try{
  const r=await transport(`https://graph.facebook.com/${s.version}/${s.phoneId}/messages`,{...options(),method:'POST',headers:{...options().headers,'Content-Type':'application/json'},body:JSON.stringify(payload)});
  if(!r.ok)throw Error('UNCONFIRMED');const data=await r.json(),candidate=data?.messages?.length===1?data.messages[0]?.id:null;
  if(typeof candidate!=='string'||!/^wamid\.[A-Za-z0-9+/=_-]{1,190}$/.test(candidate))throw Error('UNCONFIRMED');providerId=candidate;
 }catch{
  try{await policeRpc(service,'app_police_clearance_delivery_finish',{p_notice:id,p_state:'uncertain',p_provider:null});}catch{/* Sending remains non-retryable. */}
  return {state:'uncertain' as const};
 }
 try{return {state:await policeRpc(service,'app_police_clearance_delivery_finish',{p_notice:id,p_state:'accepted',p_provider:providerId})===true?'accepted' as const:'pending_reconciliation' as const};}catch{return {state:'pending_reconciliation' as const};}
}
export async function processPoliceNoticeBatch(service:SupabaseClient,transport:typeof fetch=fetch){
 const configured=sender(await policeRpc(service,'app_police_clearance_sender'));if(!configured)return {state:'disabled' as const,results:[]};
 const ids=await policeRpc(service,'app_police_clearance_notice_batch');if(!Array.isArray(ids)||ids.length>3||ids.some(id=>!isUuid(id)))throw Error('POLICE_QUEUE_UNAVAILABLE');
 const results=[];for(const id of ids){try{results.push(await processPoliceNotice(service,id,transport));}catch{results.push({state:'deferred' as const});}}
 return {state:'processed' as const,results};
}
