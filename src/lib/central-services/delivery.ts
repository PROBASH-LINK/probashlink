import 'server-only';
import {createHash,timingSafeEqual} from 'node:crypto';
import {centralCompanies,type CentralCompany} from './model';
import {centralUUID,centralDocumentBucket,centralDocumentMaxBytes,verifyCentralOrder,type CentralOrderRecord} from './contracts';

type RpcResult={data:unknown;error:{message?:string}|null};
const isRecord = (value: unknown): value is Record<string,unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
export type CentralDeliveryStore={
 rpc:(name:string,args:Record<string,unknown>)=>PromiseLike<RpcResult>;
 storage:{from:(bucket:string)=>{download:(path:string)=>PromiseLike<{data:Blob|null;error:unknown}>}};
};
export type CentralMetaConfig={token:string;phoneId:string;version:string;template:string;language:string;binding?:{source:'alislah';wabaId:string}};
type CentralBoundSender={source:'alislah';phoneId:string;wabaId:string;version:string;template:string;language:string};
export type CentralMetaSelection={source:'dedicated';config:CentralMetaConfig}|CentralBoundSender;
const designatedSender:CentralBoundSender={source:'alislah',phoneId:'1316430438228100',wabaId:'1388377416316756',version:'v25.0',template:'central_medical_passport_copy_v1',language:'bn'};
export function centralMetaConfig(env:NodeJS.ProcessEnv):CentralMetaConfig|null{
 if(env.CENTRAL_MEDICAL_WHATSAPP_SOURCE!==undefined&&env.CENTRAL_MEDICAL_WHATSAPP_SOURCE!=='dedicated')return null;
 const token=env.CENTRAL_MEDICAL_WHATSAPP_TOKEN,phoneId=env.CENTRAL_MEDICAL_WHATSAPP_PHONE_ID,
  version=env.CENTRAL_MEDICAL_WHATSAPP_VERSION,template=env.CENTRAL_MEDICAL_WHATSAPP_TEMPLATE,language=env.CENTRAL_MEDICAL_WHATSAPP_LANGUAGE;
 if(env.CENTRAL_MEDICAL_NOTIFICATIONS_ENABLED!=='true'||!token||token.length<20||!phoneId||!/^\d{5,30}$/.test(phoneId)||
  !version||!/^v\d{2,3}\.0$/.test(version)||!template||!/^[a-z][a-z0-9_]{2,511}$/.test(template)||!language||!/^[a-z]{2,3}(?:_[A-Z]{2})?$/.test(language))return null;
 return {token,phoneId,version,template,language};
}
/** Explicit server-only selection. No order company can select its own credential source. */
export function centralMetaSelection(env:NodeJS.ProcessEnv):CentralMetaSelection|null{
 if(env.CENTRAL_MEDICAL_WHATSAPP_SOURCE===undefined||env.CENTRAL_MEDICAL_WHATSAPP_SOURCE==='dedicated'){
  const config=centralMetaConfig(env);return config?{source:'dedicated',config}:null;
 }
 if(env.CENTRAL_MEDICAL_NOTIFICATIONS_ENABLED!=='true'||env.CENTRAL_MEDICAL_WHATSAPP_SOURCE!=='alislah'||
  env.CENTRAL_MEDICAL_WHATSAPP_PHONE_ID!==designatedSender.phoneId||env.CENTRAL_MEDICAL_WHATSAPP_WABA_ID!==designatedSender.wabaId||
  env.CENTRAL_MEDICAL_WHATSAPP_VERSION!==designatedSender.version||env.CENTRAL_MEDICAL_WHATSAPP_TEMPLATE!==designatedSender.template||
  env.CENTRAL_MEDICAL_WHATSAPP_LANGUAGE!==designatedSender.language)return null;
 return {...designatedSender};
}
/** Credentials remain in the privileged server request and never enter a UI/API response. */
export async function resolveCentralMetaConfig(store:CentralDeliveryStore,selection:CentralMetaSelection):Promise<CentralMetaConfig|null>{
 if(selection.source==='dedicated')return selection.config;
 if(Object.keys(designatedSender).some(key=>selection[key as keyof CentralBoundSender]!==designatedSender[key as keyof CentralBoundSender]))return null;
 const {data,error}=await store.rpc('app_central_service_sender',{p_source:selection.source,p_phone_id:selection.phoneId,p_waba_id:selection.wabaId,p_version:selection.version,p_template:selection.template,p_language:selection.language});
 if(error||!isRecord(data)||data.enabled!==true||data.verified!==true||typeof data.token!=='string'||data.token.length<20||data.token.length>4096||/\s/.test(data.token)||
  Object.keys(designatedSender).some(key=>data[key]!==designatedSender[key as keyof CentralBoundSender]))return null;
 return {token:data.token,phoneId:selection.phoneId,version:selection.version,template:selection.template,language:selection.language,binding:{source:'alislah',wabaId:selection.wabaId}};
}
export function centralCronAuthorized(header:string|null,secret:string|undefined):boolean{
 if(!secret||secret.length<32||!header)return false;
 const expected=Buffer.from(`Bearer ${secret}`),actual=Buffer.from(header);
 return actual.length===expected.length&&timingSafeEqual(actual,expected);
}
type Claim={send:true;jobId:string;claimId:string;destination:string;destinationVersion:string;bucket:string;objectKey:string;mime:string;size:number;sha256:string;order:CentralOrderRecord};
function claimVerified(value:unknown,candidate:{jobId:string;company:string;requestId:string;revision:number}):value is Claim{
 const c=value as Claim;
 if(!c||c.send!==true||c.jobId!==candidate.jobId||!centralUUID(c.claimId)||!centralUUID(c.destinationVersion)||!verifyCentralOrder(c.order)||c.order.company!==candidate.company||c.order.id!==candidate.requestId||c.order.revision!==candidate.revision+1||c.order.service!=='medical'||c.order.work.held||!['submitted','approved'].includes(c.order.fee.state)||!c.order.delivery||c.order.delivery.id!==c.jobId||c.order.delivery.state!=='sending'||
  !/^[1-9]\d{7,14}$/.test(c.destination)||c.bucket!==centralDocumentBucket||!['application/pdf','image/png','image/jpeg'].includes(c.mime)||!Number.isSafeInteger(c.size)||c.size<8||c.size>centralDocumentMaxBytes||!/^[0-9a-f]{64}$/.test(c.sha256))return false;
 const ext=c.mime==='application/pdf'?'pdf':c.mime==='image/png'?'png':'jpg';
 const parts=typeof c.objectKey==='string'?c.objectKey.split('/'):[];
 return parts.length===3&&parts[0]===candidate.company&&parts[1]===candidate.requestId&&parts[2].endsWith(`.${ext}`)&&centralUUID(parts[2].slice(0,-ext.length-1))&&
  c.order.documents.some(d=>d.kind==='passport_copy'&&d.sha256===c.sha256&&d.mime===c.mime&&d.size===c.size);
}
async function passportPdf(bytes:Uint8Array,mime:string):Promise<Uint8Array>{
 if(mime==='application/pdf')return bytes;
 const {PDFDocument}=await import('pdf-lib'),pdf=await PDFDocument.create();
 const image=mime==='image/png'?await pdf.embedPng(bytes):await pdf.embedJpg(bytes),scale=Math.min(523/image.width,770/image.height);
 const page=pdf.addPage([595.276,841.89]);page.drawImage(image,{x:(595.276-image.width*scale)/2,y:(841.89-image.height*scale)/2,width:image.width*scale,height:image.height*scale});
 return pdf.save();
}
class DeliveryStepError extends Error {constructor(readonly safeCode:string){super(safeCode);}}
export function companyMedicalSender(company:CentralCompany,env:NodeJS.ProcessEnv):CentralMetaSelection|null{
 if(company==='alislah')return centralMetaSelection(env);
 const config:NodeJS.ProcessEnv={NODE_ENV:env.NODE_ENV};
 const prefix=company.toUpperCase()+'_';
 for(const suffix of ['NOTIFICATIONS_ENABLED','WHATSAPP_SOURCE','WHATSAPP_TOKEN','WHATSAPP_PHONE_ID','WHATSAPP_VERSION','WHATSAPP_TEMPLATE','WHATSAPP_LANGUAGE']){
  const name='CENTRAL_MEDICAL_'+suffix;config[name]=env[prefix+name];
 }
 if(config.CENTRAL_MEDICAL_WHATSAPP_SOURCE!=='dedicated')return null;
 const dedicated=centralMetaConfig(config);
 if(!dedicated||dedicated.phoneId===designatedSender.phoneId||centralCompanies.some(other=>{
  if(other===company)return false;
  const base=other==='alislah'?'':other.toUpperCase()+'_';
  return env[base+'CENTRAL_MEDICAL_WHATSAPP_PHONE_ID']===dedicated.phoneId||env[base+'CENTRAL_MEDICAL_WHATSAPP_TOKEN']===dedicated.token;
 }))return null;
 return {source:'dedicated',config:dedicated};
}

export async function nextCompanyMedicalDelivery(store:CentralDeliveryStore,company:CentralCompany){
 const {data,error}=await store.rpc('company_medical_delivery_candidates',{p_company:company,p_limit:1});
 if(error||!Array.isArray(data)||data.length>1)throw new DeliveryStepError('DELIVERY_QUEUE_UNAVAILABLE');
 if(!data.length)return null;
 const job=data[0];
 if(!isRecord(job)||job.company!==company||!centralUUID(job.jobId)||!centralUUID(job.requestId)||typeof job.revision!=='number'||!Number.isSafeInteger(job.revision)||job.revision<1||typeof job.queuedAt!=='string'||!Number.isFinite(Date.parse(job.queuedAt)))throw new DeliveryStepError('DELIVERY_QUEUE_NOT_VERIFIED');
 return {jobId:job.jobId,company,requestId:job.requestId,revision:job.revision,queuedAt:job.queuedAt};
}
async function recheckCentralSender(store:CentralDeliveryStore,config:CentralMetaConfig):Promise<CentralMetaConfig>{
 if(!config.binding)return config;
 const fresh=await resolveCentralMetaConfig(store,{source:config.binding.source,phoneId:config.phoneId,wabaId:config.binding.wabaId,version:config.version,template:config.template,language:config.language});
 if(!fresh)throw new DeliveryStepError('CENTRAL_SENDER_NOT_READY');
 return fresh;
}
async function metaJson(response:Response):Promise<Record<string,unknown>>{
 // Provider errors can contain phone numbers or credential details; never log or
 // persist their raw text. A successful HTTP response still needs its ID checked.
 if(!response.ok)throw new DeliveryStepError('PROVIDER_REQUEST_NOT_CONFIRMED');
 try{const value:unknown=await response.json();if(!isRecord(value))throw Error('Invalid provider object');return value;}catch{throw new DeliveryStepError('PROVIDER_RESPONSE_UNREADABLE');}
}
export function centralTemplatePayload(config:CentralMetaConfig,claim:Claim,mediaId:string){
 return {messaging_product:'whatsapp',recipient_type:'individual',to:claim.destination,type:'template',biz_opaque_callback_data:`central-medical:${claim.jobId}`,
  template:{name:config.template,language:{code:config.language},components:[
   {type:'header',parameters:[{type:'document',document:{id:mediaId,filename:`medical-passport-${claim.order.id}.pdf`}}]},
   {type:'body',parameters:[
    {type:'text',text:claim.order.company.toUpperCase()},
    {type:'text',text:claim.order.reference},
    {type:'text',text:claim.order.candidateName},
    {type:'text',text:claim.order.fee.state==='approved'?'ফি অনুমোদিত':'ফি Pending — যাচাই হয়নি'},
   ]},
  ]}};
}
/** One durable claim per run. Never retry a message POST after an unknown result. */
export async function runCentralMedicalDelivery(store:CentralDeliveryStore,config:CentralMetaConfig,company:CentralCompany,transport:typeof fetch=fetch){
 config=await recheckCentralSender(store,config);
 const next=await nextCompanyMedicalDelivery(store,company);
 if(!next)return {state:'idle'};
 const claimed=await store.rpc('app_central_service_delivery_claim',{p_company:next.company,p_request_id:next.requestId,p_expected_revision:next.revision});
 if(claimed.error)return {state:'deferred'};
 if(isRecord(claimed.data)&&claimed.data.send===false)return {state:'deferred'};
 if(!claimVerified(claimed.data,{jobId:next.jobId,company:next.company,requestId:next.requestId,revision:next.revision}))throw new DeliveryStepError('DELIVERY_CLAIM_NOT_VERIFIED');
 const claim=claimed.data,endpoint=`https://graph.facebook.com/${config.version}/${config.phoneId}`;
 let messagePostStarted=false;
 const finish=async(status:'sent'|'failed'|'uncertain',providerId:string|null,reason:string|null)=>{
  try{
   const result=await store.rpc('app_central_service_delivery_result',{p_job_id:claim.jobId,p_claim_id:claim.claimId,p_status:status,p_provider_message_id:providerId,p_reason:reason});
   const outcome=isRecord(result.data)?result.data:null;
   const order=outcome?.order;
   if(result.error||outcome?.state!==status||!verifyCentralOrder(order)||order.company!==claim.order.company||order.id!==claim.order.id||order.revision<claim.order.revision+1||
    order.delivery?.id!==claim.jobId||order.delivery.state!==status||order.delivery.providerMessageId!==providerId)return {state:'pending_reconciliation'};
   return {state:status};
  }catch{
   // A lost result acknowledgement is not evidence that the provider request
   // failed. Do not replace accepted-message evidence with a second status write.
   return {state:'pending_reconciliation'};
  }
 };
 try{
  const document=await store.storage.from(centralDocumentBucket).download(claim.objectKey);
  if(document.error||!document.data||document.data.size!==claim.size)throw new DeliveryStepError('DOCUMENT_UNAVAILABLE');
  const bytes=new Uint8Array(await document.data.arrayBuffer());
  if(createHash('sha256').update(bytes).digest('hex')!==claim.sha256)throw new DeliveryStepError('DOCUMENT_INTEGRITY_FAILED');
  const pdf=await passportPdf(bytes,claim.mime),form=new FormData();
  form.set('messaging_product','whatsapp');form.set('type','application/pdf');
  form.set('file',new Blob([pdf as BlobPart],{type:'application/pdf'}),`medical-passport-${claim.order.id}.pdf`);
  config=await recheckCentralSender(store,config);
  const uploaded=await metaJson(await transport(`${endpoint}/media`,{method:'POST',headers:{Authorization:`Bearer ${config.token}`},body:form,redirect:'error',signal:AbortSignal.timeout(15000)}));
  if(typeof uploaded?.id!=='string'||!/^\d{1,100}$/.test(uploaded.id))throw new DeliveryStepError('MEDIA_UPLOAD_NOT_CONFIRMED');
  // A fee rejection, Master hold, recipient change or expired lease while the
  // file uploaded invalidates this attempt before any message is requested.
  const check=await store.rpc('app_central_service_delivery_recheck',{p_job_id:claim.jobId,p_claim_id:claim.claimId});
  if(check.error)throw new DeliveryStepError('DELIVERY_GATE_UNAVAILABLE');
  if(!isRecord(check.data)||check.data.send!==true)return {state:'deferred'};
  const checkedOrder=check.data.order;
  if(!verifyCentralOrder(checkedOrder)||checkedOrder.id!==claim.order.id||checkedOrder.company!==claim.order.company||checkedOrder.revision!==claim.order.revision||
   checkedOrder.service!=='medical'||checkedOrder.work.held||!['submitted','approved'].includes(checkedOrder.fee.state)||checkedOrder.delivery?.id!==claim.jobId||checkedOrder.delivery.state!=='sending'||
   !checkedOrder.documents.some(d=>d.kind==='passport_copy'&&d.sha256===claim.sha256&&d.mime===claim.mime&&d.size===claim.size))throw new DeliveryStepError('DELIVERY_GATE_NOT_VERIFIED');
  config=await recheckCentralSender(store,config);
  messagePostStarted=true;
  const sent=await metaJson(await transport(`${endpoint}/messages`,{method:'POST',headers:{Authorization:`Bearer ${config.token}`,'Content-Type':'application/json'},body:JSON.stringify(centralTemplatePayload(config,claim,uploaded.id)),redirect:'error',signal:AbortSignal.timeout(15000)}));
  const messages=sent.messages;
  const id=Array.isArray(messages)&&messages.length===1&&isRecord(messages[0])?messages[0].id:null;
  if(typeof id!=='string'||!/^wamid\.[A-Za-z0-9+/=_-]{1,190}$/.test(id))throw new DeliveryStepError('MESSAGE_ACCEPTANCE_NOT_VERIFIED');
  return await finish('sent',id,null);
 }catch(error){
  return finish(messagePostStarted?'uncertain':'failed',null,error instanceof DeliveryStepError?error.safeCode:messagePostStarted?'MESSAGE_RESULT_UNKNOWN':'DELIVERY_PREPARATION_FAILED');
 }
}
