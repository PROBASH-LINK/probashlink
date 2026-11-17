import {legacyMediaReference,legacyAuthenticatedMediaUrl,LegacyMediaError} from './legacy-media-reference.ts';
/** Pure policy/validation plus injected server-only transport; no credentials enter model inputs. */
export type LocationInput = {latitude:number;longitude:number;name?:string;address?:string};
export type SendInput = {to:string;type:'text'|'image'|'document'|'video'|'audio'|'location';text?:string;caption?:string;media_url?:string;media_id?:string;filename?:string;voice?:boolean;location?:LocationInput;conversation_id?:string;reason:string};
export class SendError extends Error {constructor(readonly code:string){super(code);}}
export const agentInstruction=`You are the official AL ISLAH INTERNATIONAL WhatsApp communication agent.
When an authorized internal workflow explicitly asks you to send a WhatsApp message, determine the requested content and attachment and use send_whatsapp_message.
Never invent a phone number or silently change the recipient. Use only the supplied authorized recipient and attachment reference. Never expose tokens, credentials or internal secrets.
Rely on the backend to verify the 24-hour customer-service window. If TEMPLATE_REQUIRED is returned, do not retry free-form messaging or bypass WhatsApp rules.
Use a concise caption when appropriate. For a location, use only explicitly supplied coordinates; never infer or invent a person's location. Report the actual API result; never claim delivery without a Meta delivered/read receipt.`;
export const sendToolDeclaration={name:'send_whatsapp_message',description:'Send one explicitly authorized WhatsApp message through backend policy checks.',parameters:{type:'OBJECT',properties:{to:{type:'STRING'},type:{type:'STRING',enum:['text','image','document','location']},text:{type:'STRING'},caption:{type:'STRING'},media_url:{type:'STRING'},media_id:{type:'STRING'},filename:{type:'STRING'},location:{type:'OBJECT',properties:{latitude:{type:'NUMBER'},longitude:{type:'NUMBER'},name:{type:'STRING'},address:{type:'STRING'}},required:['latitude','longitude']},conversation_id:{type:'STRING'},reason:{type:'STRING'}},required:['to','type','reason']}};
export function normalizeDestination(value:unknown){
 if(typeof value!=='string'||!/^\+?[\d ()-]+$/.test(value))throw new SendError('INVALID_PHONE');
 let phone=value.replace(/\D/g,'');
 if(/^01[3-9]\d{8}$/.test(phone))phone='88'+phone;
 else if(/^1[3-9]\d{8}$/.test(phone))phone='880'+phone;
 if(!/^[1-9]\d{7,14}$/.test(phone)|| (phone.startsWith('880')&&!/^8801[3-9]\d{8}$/.test(phone)))throw new SendError('INVALID_PHONE');
 return phone;
}
export function storageReference(value:string,base:string){
 try{const legacy=legacyMediaReference(value);if(legacy)return legacyAuthenticatedMediaUrl(legacy,base);}catch{throw new SendError('INVALID_MEDIA');}
 let u:URL;try{u=new URL(value);}catch{throw new SendError('INVALID_MEDIA');}
 if(u.origin!==new URL(base).origin||u.protocol!=='https:'||u.username||u.password||u.search||u.hash||/%(?:2e|2f|5c)/i.test(u.pathname))throw new SendError('INVALID_MEDIA');
 const match=/^\/storage\/v1\/object\/(?:public|authenticated)\/(documents|passports)\/(.+)$/.exec(u.pathname);
 if(!match||match[2].split('/').some(p=>!p||p==='.'||p==='..')||match[2].includes('\\'))throw new SendError('INVALID_MEDIA');
 return `${base}/storage/v1/object/authenticated/${match[1]}/${match[2]}`;
}
export function validateSend(value:unknown,base:string):SendInput{
 if(!value||typeof value!=='object'||Array.isArray(value))throw new SendError('INVALID_MESSAGE');
 const v=value as Record<string,unknown>;const to=normalizeDestination(v.to);
 if(Object.keys(v).some(k=>!['to','type','text','caption','media_url','media_id','filename','voice','location','conversation_id','reason'].includes(k)))throw new SendError('INVALID_MESSAGE');
 if(!['text','image','document','video','audio','location'].includes(String(v.type)))throw new SendError('INVALID_MESSAGE');
 for(const [k,max] of Object.entries({text:4096,caption:1024,filename:150,reason:500,media_url:2048,media_id:40,conversation_id:36})){
  if(v[k]!==undefined&&(typeof v[k]!=='string'||!v[k].trim()||v[k].length>max||/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(v[k])))throw new SendError('INVALID_MESSAGE');
 }
 if(!v.reason)throw new SendError('INVALID_MESSAGE');
 if(v.conversation_id&&!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(String(v.conversation_id)))throw new SendError('INVALID_MESSAGE');
 if(v.type!=='location'&&v.location!==undefined)throw new SendError('INVALID_MESSAGE');
 if(v.voice!==undefined&&(v.type!=='audio'||typeof v.voice!=='boolean'))throw new SendError('INVALID_MESSAGE');
 if(v.type==='text'){
  if(!v.text||v.caption||v.media_id||v.media_url||v.filename)throw new SendError('INVALID_MESSAGE');
 }else if(v.type==='location'){
  if(v.text||v.caption||v.media_id||v.media_url||v.filename)throw new SendError('INVALID_MESSAGE');
  if(!v.location||typeof v.location!=='object'||Array.isArray(v.location))throw new SendError('INVALID_MESSAGE');
  const location=v.location as Record<string,unknown>;
  if(Object.keys(location).some(key=>!['latitude','longitude','name','address'].includes(key)))throw new SendError('INVALID_MESSAGE');
  for(const [key,limit] of [['latitude',90],['longitude',180]] as const){
   const coordinate=location[key];
   if(typeof coordinate!=='number'||!Number.isFinite(coordinate)||Math.abs(coordinate)>limit)throw new SendError('INVALID_MESSAGE');
  }
  for(const [key,limit] of [['name',120],['address',500]] as const){
   const value=location[key];
   if(value!==undefined&&(typeof value!=='string'||!value.trim()||value.length>limit||/[\x00-\x1f\x7f]/.test(value)))throw new SendError('INVALID_MESSAGE');
  }
 }else{
  if(v.type==='audio'&&(v.caption||v.filename))throw new SendError('INVALID_MEDIA');
  if(v.text||Boolean(v.media_id)===Boolean(v.media_url))throw new SendError('INVALID_MEDIA');
  if(v.media_id&&!/^\d{5,40}$/.test(String(v.media_id)))throw new SendError('INVALID_MEDIA');
  if(v.media_url)storageReference(String(v.media_url),base);
  if(v.filename&&(v.type!=='document'||/[\/\\\r\n]/.test(String(v.filename))||!String(v.filename).toLowerCase().endsWith('.pdf')))throw new SendError('INVALID_MEDIA');
 }
 return {...v,to} as SendInput;
}
/** Accept the recorder's two supported containers; Meta still verifies full codec validity. */
function isMonoOggOpus(bytes:Uint8Array){
 const ascii=(start:number,end:number)=>new TextDecoder().decode(bytes.subarray(start,end));
 if(bytes.length<47||ascii(0,4)!=='OggS'||bytes[4]!==0||(bytes[5]&2)===0||(bytes[5]&1)!==0)return false;
 const segments=bytes[26],body=27+segments;
 if(!segments||body>=bytes.length)return false;
 let packetLength=0,complete=false;
 for(let i=0;i<segments;i++){const size=bytes[27+i];packetLength+=size;if(size<255){complete=true;break;}}
 return complete&&packetLength>=19&&body+packetLength<=bytes.length&&ascii(body,body+8)==='OpusHead'
  &&bytes[body+8]===1&&bytes[body+9]===1&&bytes[body+18]===0;
}
function isMp4(bytes:Uint8Array){
 if(bytes.length<16)return false;
 const size=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength).getUint32(0);
 if(size<16||size>bytes.length||(size-16)%4!==0||new TextDecoder().decode(bytes.subarray(4,8))!=='ftyp')return false;
 const allowed=['isom','iso2','mp41','mp42','avc1','M4A '];
 const brand=(offset:number)=>new TextDecoder().decode(bytes.subarray(offset,offset+4));
 if(allowed.includes(brand(8)))return true;
 for(let offset=16;offset<size;offset+=4)if(allowed.includes(brand(offset)))return true;
 return false;
}
export function validateMedia(bytes:Uint8Array,mime:string,type:string){
 if(!bytes.length||bytes.length>5_000_000)throw new SendError('INVALID_MEDIA');
 const pdf=mime==='application/pdf'&&new TextDecoder().decode(bytes.subarray(0,5))==='%PDF-';
 const png=mime==='image/png'&&[137,80,78,71,13,10,26,10].every((b,i)=>bytes[i]===b);
 const jpg=mime==='image/jpeg'&&bytes[0]===255&&bytes[1]===216&&bytes[2]===255;
 const allowed=type==='document'?pdf:type==='image'?png||jpg:type==='video'?mime==='video/mp4'&&isMp4(bytes)
  :type==='audio'?(mime==='audio/ogg'&&isMonoOggOpus(bytes))||(mime==='audio/mp4'&&isMp4(bytes)):false;
 if(!allowed)throw new SendError('INVALID_MEDIA');
}
export function metaPayload(input:SendInput,job:{id:string;peer:string},mediaId?:string){
 const common={messaging_product:'whatsapp',recipient_type:'individual',to:job.peer,biz_opaque_callback_data:job.id,type:input.type};
 if(input.type==='text')return {...common,text:{body:input.text}};
 if(input.type==='location')return {...common,location:input.location};
 return {...common,[input.type]:{id:mediaId,...(input.type==='audio'&&input.voice===true?{voice:true}:{}),...(input.caption?{caption:input.caption}:{}),...(input.type==='document'?{filename:input.filename||'document.pdf'}:{})}};
}
type Job={id:string;lease:string;peer:string;account_id:string;ok:boolean;code?:string;duplicate?:boolean;status?:string};
type Ports={base:string;rpc:(action:string,data:unknown)=>Promise<Job>;media:(input:SendInput,account:string)=>Promise<string>;recheckMedia?:(input:SendInput)=>Promise<void>;send:(account:string,payload:unknown)=>Promise<{messages?:{id:string}[]}>;finish:(data:unknown)=>Promise<unknown>};
export async function send_whatsapp_message(raw:unknown,authority:{request_id:string;requested_by:string;source:'ai'|'manual'},ports:Ports){
 let input:SendInput|undefined,validation_error:string|undefined;
 try{input=validateSend(raw,ports.base);}catch(e){validation_error=e instanceof SendError?e.code:'INVALID_MESSAGE';}
 // Persist rejected attempts, but never persist arbitrary supplied fields/secrets.
 const v=(raw&&typeof raw==='object'?raw:{}) as Record<string,unknown>;
 const audit=input||{to:typeof v.to==='string'?v.to.slice(0,40):'',type:['text','image','document','video','audio','location'].includes(String(v.type))?v.type:'invalid',reason:'Rejected invalid input'};
 const j=await ports.rpc('prepare',{...authority,input:audit,validation_error});
 if(!j.ok||j.duplicate)return {ok:j.ok,code:j.code,status:j.code==='TEMPLATE_REQUIRED'?'template_required':j.status,duplicate:!!j.duplicate,job_id:j.id,...(j.code==='TEMPLATE_REQUIRED'?{message:'24-hour customer service window expired.'}:{})};
 if(!input)throw new SendError('INVALID_MESSAGE');
 let mediaId:string|undefined,stage='media';
 try{
  if(input.type!=='text'&&input.type!=='location')mediaId=await ports.media(input,j.account_id);
  // Recheck after potentially slow download/upload and immediately before Graph send.
  const check=await ports.rpc('check',{id:j.id,lease:j.lease});
  if(!check.ok)throw new SendError(check.code||'TEMPLATE_REQUIRED');
  if(input.media_url&&legacyMediaReference(input.media_url)){
   if(!ports.recheckMedia)throw new SendError('DOCUMENT_ACCESS_DENIED');
   try{await ports.recheckMedia(input);}catch{throw new SendError('DOCUMENT_ACCESS_DENIED');}
  }
  stage='send';const result=await ports.send(j.account_id,metaPayload(input,j,mediaId));
  const wamid=result.messages?.[0]?.id;if(typeof wamid!=='string'||!wamid.startsWith('wamid.'))throw new SendError('SEND_OUTCOME_UNKNOWN');
  stage='persist';await ports.rpc('result',{id:j.id,lease:j.lease,wamid,media_id:mediaId});
  await ports.finish({id:j.id,lease:j.lease,provider_id:wamid});
  return {ok:true,status:'accepted',wamid,job_id:j.id};
 }catch(e){
  const providerCode=(e as {code?:string})?.code;
  const code=e instanceof SendError||e instanceof LegacyMediaError?e.code:stage==='media'?'MEDIA_UPLOAD_FAILED':providerCode?.startsWith('META_ERROR_')?'META_API_ERROR':'SEND_OUTCOME_UNKNOWN';
  await ports.rpc('result',{id:j.id,lease:j.lease,code,media_id:mediaId});
  return {ok:false,code,status:code==='TEMPLATE_REQUIRED'?'template_required':code==='SEND_OUTCOME_UNKNOWN'?'needs_review':'failed',job_id:j.id};
 }
}





