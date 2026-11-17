import {transcribeVoice,synthesizeVoice,MAX_AUDIO_BYTES,inputAudioFormat,type VoiceCompany} from './openai-voice.ts';
type RPC=(name:string,args:unknown)=>Promise<VoiceState>;
type VoiceConfig={enabled:boolean;token:string;account:string};
type VoiceState={job_id:string;stage:string;transcript?:string;reply?:string;storage_path?:string;provider_media_id?:string;audio_sha256?:string;bucket:string;incoming:{media:{id?:string;url?:string}};channel:string;account:string;peer:string;company:VoiceCompany};
export type VoiceSession={state:VoiceState;io:(action:string,data?:unknown)=>Promise<VoiceState>};
const rpcNames={alislah:'ai_voice_state',thawabet:'company_ai_voice_state',srp:'srp_company_ai_voice_state'};
const sha256=async(bytes:Uint8Array)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes.slice().buffer as ArrayBuffer)),b=>b.toString(16).padStart(2,'0')).join('');
async function bytesBounded(response:Response,limit=MAX_AUDIO_BYTES){
 if(!response.ok||!response.body||Number(response.headers.get('content-length')||0)>limit)throw Error('VOICE_MEDIA_UNAVAILABLE');
 const reader=response.body.getReader(),chunks:Uint8Array[]=[];let size=0;
 try{for(;;){const v=await reader.read();if(v.done)break;size+=v.value.length;if(size>limit)throw Error('VOICE_INPUT_SIZE');chunks.push(v.value);}}finally{await reader.cancel().catch(()=>{});}
 const bytes=new Uint8Array(size);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.length;}return bytes;
}
function cdnURL(raw:unknown,messenger:boolean){
 if(typeof raw!=='string')throw Error('VOICE_MEDIA_UNAVAILABLE');
 const u=new URL(raw);if(u.protocol!=='https:'||u.username||u.password||u.port||!(u.hostname==='lookaside.fbsbx.com'||u.hostname.endsWith('.fbcdn.net')||(messenger&&u.hostname==='cdn.fbsbx.com')))throw Error('VOICE_MEDIA_UNAVAILABLE');return u.href;
}
async function metaJSON(response:Response){
 const bytes=await bytesBounded(response,100000);try{return JSON.parse(new TextDecoder().decode(bytes));}catch{throw Error('VOICE_META_RESPONSE_INVALID');}
}
function mediaToken(state:VoiceState,config:VoiceConfig){
 const token=config.token; if(!config.enabled||typeof token!=='string'||!token||config.account!==state.account)throw Error('VOICE_CHANNEL_NOT_READY');return token;
}
export async function openVoice(company:VoiceCompany,job:string,claim:string,rpc:RPC):Promise<VoiceSession>{
 const io=(action:string,data:unknown={})=>rpc(rpcNames[company],{p_job:job,p_claim:claim,p_action:action,p_data:data});
 return {state:await io('load'),io};
}
export async function understandVoice(session:VoiceSession,key:string,config:VoiceConfig,transport:typeof fetch=fetch){
 let state=session.state;if(state.transcript)return state.transcript;
 // A previous unknown transcription never starts the same external request again.
 if(state.stage!=='input')throw Error('VOICE_TRANSCRIPT_REVIEW_REQUIRED');
 state=await session.io('transcribing');session.state=state;
 const token=mediaToken(state,config),m=state.incoming;let response:Response;
 if(state.channel==='whatsapp'){
  if(!/^\d{5,40}$/.test(m.media?.id||''))throw Error('VOICE_MEDIA_UNAVAILABLE');
  const detail=await metaJSON(await transport(`https://graph.facebook.com/v25.0/${m.media.id}?phone_number_id=${state.account}`,{headers:{Authorization:`Bearer ${token}`},redirect:'error',signal:AbortSignal.timeout(10000)}));
  if(!Number.isFinite(detail.file_size)||detail.file_size>MAX_AUDIO_BYTES)throw Error('VOICE_INPUT_SIZE');
  response=await transport(cdnURL(detail.url,false),{headers:{Authorization:`Bearer ${token}`},redirect:'error',signal:AbortSignal.timeout(20000)});
 }else{
  // Never forward a Page token to CDN attachments. The URL came from the current authorized job.
  response=await transport(cdnURL(m.media?.url,true),{redirect:'error',credentials:'omit',signal:AbortSignal.timeout(20000)});
 }
 const mime=(response.headers.get('content-type')||'').split(';')[0],bytes=await bytesBounded(response);inputAudioFormat(bytes,mime);
 await session.io('load'); // Recheck staff pause before sending audio to the provider.
 const transcript=await transcribeVoice(key,bytes,mime,transport);
 session.state=await session.io('transcript',{text:transcript.text});return transcript.text;
}
export async function renderVoice(session:VoiceSession,key:string,text:string,base:string,service:string,config:VoiceConfig,transport:typeof fetch=fetch){
 let state=await session.io('load');session.state=state;
 if(state.stage==='ready')return state;
 if(state.reply&&state.reply!==text)throw Error('VOICE_REPLY_REVIEW_REQUIRED');
 const token=mediaToken(state,config);let bytes:Uint8Array;
 if(state.stage==='transcribed'){
  state=await session.io('reply',{text});session.state=state;
  const audio=await synthesizeVoice(key,text,state.company,transport);
  await session.io('load');
  const path=`ai-voice/${state.job_id}.ogg`;
  const storage=await transport(`${base}/storage/v1/object/${state.bucket}/${path}`,{method:'POST',headers:{apikey:service,Authorization:`Bearer ${service}`,'Content-Type':'audio/ogg','x-upsert':'false'},body:audio.bytes.slice().buffer as ArrayBuffer,redirect:'error',signal:AbortSignal.timeout(15000)});
  if(!storage.ok)throw Error('VOICE_STORAGE_UNCONFIRMED');await storage.body?.cancel();
  state=await session.io('audio',{sha256:await sha256(audio.bytes),bytes:audio.bytes.length,duration:audio.durationSeconds});bytes=audio.bytes;
 }else if(state.stage==='generated'){
  if(!/^ai-voice\/[0-9a-f-]{36}\.ogg$/.test(state.storage_path||''))throw Error('VOICE_MEDIA_UNAVAILABLE');
  bytes=await bytesBounded(await transport(`${base}/storage/v1/object/authenticated/${state.bucket}/${state.storage_path}`,{headers:{apikey:service,Authorization:`Bearer ${service}`},redirect:'error',signal:AbortSignal.timeout(15000)}));
  if(await sha256(bytes)!==state.audio_sha256)throw Error('VOICE_MEDIA_UNAVAILABLE');
 }else throw Error('VOICE_GENERATION_REVIEW_REQUIRED');
 state=await session.io('uploading');session.state=state;
 const form=new FormData();let endpoint:string;
 form.set(state.channel==='whatsapp'?'file':'filedata',new Blob([bytes.slice().buffer as ArrayBuffer],{type:'audio/ogg'}),'voice.ogg');
 if(state.channel==='whatsapp'){
  form.set('messaging_product','whatsapp');form.set('type','audio/ogg');endpoint=`https://graph.facebook.com/v25.0/${state.account}/media`;
 }else{
  form.set('message',JSON.stringify({attachment:{type:'audio',payload:{is_reusable:true}}}));endpoint=`https://graph.facebook.com/v25.0/${state.account}/message_attachments`;
 }
 const uploaded=await metaJSON(await transport(endpoint,{method:'POST',headers:{Authorization:`Bearer ${token}`},body:form,redirect:'error',signal:AbortSignal.timeout(20000)}));
 const id=state.channel==='whatsapp'?uploaded.id:uploaded.attachment_id;
 if(typeof id!=='string'||!/^\d{5,40}$/.test(id))throw Error('VOICE_UPLOAD_UNCONFIRMED');
 session.state=await session.io('ready',{id});return session.state;
}
export const voiceFailure=(error:unknown)=>error instanceof Error&&/^VOICE_[A-Z_]+$/.test(error.message)?error.message:'VOICE_PROCESSING_UNCONFIRMED';


