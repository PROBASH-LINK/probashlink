import {messengerAttachmentPayload} from './messenger-media.ts';
import {SendError, send_whatsapp_message, validateMedia, validateSend} from './send-whatsapp.ts';

type Actor={user_id:string;session_id:string;conversation_id:string;to:string};
type AttachmentResult=Awaited<ReturnType<Parameters<typeof send_whatsapp_message>[2]['rpc']>>&{channel?:string;upload_id?:string};
type Ports={base:string;authorize:(conversation:string)=>Promise<Actor>;rpc:(action:string,data:Record<string,unknown>)=>Promise<AttachmentResult>;upload:(account:string,bytes:Uint8Array,mime:string,type:string,channel?:string)=>Promise<string>;send:(account:string,payload:unknown,channel?:string)=>Promise<{messages?:{id:string}[];message_id?:string;recipient_id?:string}>;finish:(data:unknown)=>Promise<unknown>};
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v);
/** Only manually selected files/locations. Identity and recipient are obtained from caller-JWT RPC. */
export async function chatAttachment(body:Record<string,unknown>,ports:Ports){
 if(!body||!['upload','send'].includes(String(body.action)))throw new SendError('INVALID_MESSAGE');
 const raw=body.input as Record<string,unknown>|undefined;
 const messenger=typeof raw?.to==='string'&&/^fb:[0-9]{5,30}:[0-9]{5,30}$/.test(raw.to);
 // Validate the common file fields without changing the authoritative Messenger key.
 const input=body.action==='send'?validateSend(messenger?{...raw,to:'8801700000000'}:raw,ports.base):null;
 if(input&&messenger)input.to=String(raw!.to);
 const conversation=input?.conversation_id||body.conversation_id;
 if(!uuid(conversation))throw new SendError('NOT_AUTHORIZED');
 const actor=await ports.authorize(conversation);
 if(!uuid(actor.user_id)||!uuid(actor.session_id)||actor.conversation_id!==conversation)throw new SendError('NOT_AUTHORIZED');
 const authority={requested_by:actor.user_id,session_id:actor.session_id,source:'manual' as const};
 if(body.action==='upload'){
  if(typeof body.data!=='string'||body.data.length>5_333_336||!body.data.length||body.data.length%4!==0||!/^[A-Za-z0-9+/]*={0,2}$/.test(body.data))throw new SendError('INVALID_MEDIA');
  const bytes=Uint8Array.from(atob(body.data),c=>c.charCodeAt(0));
  if(bytes.length>4_000_000)throw new SendError('INVALID_MEDIA');
  validateMedia(bytes,String(body.mime),String(body.type));
  const permit=await ports.rpc('upload',{...authority,conversation_id:conversation,mime:body.mime,type:body.type,size:bytes.length});
  if(!permit.ok)return {ok:false,code:permit.code};
  try{
   const media_id=await ports.upload(permit.account_id,bytes,String(body.mime),String(body.type),permit.channel);
   if(!/^\d{5,40}$/.test(media_id))throw new SendError('MEDIA_UPLOAD_FAILED');
   const saved=await ports.rpc('upload-result',{...authority,id:permit.upload_id,media_id});
   if(!saved.ok)return {ok:false,code:saved.code};
   return {ok:true,media_id};
  }catch{return {ok:false,code:'MEDIA_UPLOAD_FAILED'};}
 }
 if(!input||input.to!==actor.to||!uuid(body.request_id))throw new SendError('NOT_AUTHORIZED');
 if(!['image','document','audio','video','location'].includes(input.type)||input.media_url)throw new SendError('INVALID_MEDIA');
 if(messenger){
  if(input.caption||input.type==='location'||input.type==='text')throw new SendError('INVALID_MEDIA');
  const job=await ports.rpc('prepare',{...authority,request_id:body.request_id,input});
  if(!job.ok||job.duplicate)return {ok:job.ok,code:job.code,status:job.status,duplicate:!!job.duplicate,job_id:job.id};
  let stage='check';
  try{
   const check=await ports.rpc('check',{id:job.id,lease:job.lease});
   if(!check.ok)throw new SendError(check.code||'RESPONSE_WINDOW_CLOSED');
   stage='send';
   const result=await ports.send(job.account_id,messengerAttachmentPayload(job.peer,input.type,input.media_id!),job.channel);
   if(typeof result.message_id!=='string'||!result.message_id||result.message_id.length>512||result.recipient_id!==job.peer)throw new SendError('SEND_OUTCOME_UNKNOWN');
   stage='persist';
   await ports.rpc('result',{id:job.id,lease:job.lease,wamid:result.message_id,media_id:input.media_id});
   await ports.finish({id:job.id,lease:job.lease,provider_id:result.message_id});
   return {ok:true,status:'accepted',job_id:job.id};
  }catch(error){
   const provider=(error as {code?:string})?.code;
   const code=error instanceof SendError?error.code:stage==='send'&&provider?.startsWith('META_ERROR_')?'META_API_ERROR':'SEND_OUTCOME_UNKNOWN';
   await ports.rpc('result',{id:job.id,lease:job.lease,code});
   return {ok:false,code,status:code==='SEND_OUTCOME_UNKNOWN'?'needs_review':'failed',job_id:job.id};
  }
 }
 return send_whatsapp_message(input,{...authority,request_id:body.request_id},{
  base:ports.base,rpc:(action,data)=>ports.rpc(action,data as Record<string,unknown>),
  media:async value=>{if(!value.media_id)throw new SendError('INVALID_MEDIA');return value.media_id;},
  send:ports.send,finish:ports.finish,
 });
}

