import {synthesizeVoice,transcribeVoice,type VoiceCompany} from './openai-voice.ts';
// Only synthetic text is accepted; this helper cannot accept recipients or send messages.
export async function voiceSelfTest(company:VoiceCompany,key:string,channels:Array<{channel:string;account:string;enabled:boolean;token:string}>) {
 const diagnostics:Record<string,unknown>={};
 const transport:typeof fetch=async (url,init)=>{const response=await fetch(url,init);const stage=String(url).endsWith('/chat/completions')?'speech':'transcription';diagnostics[stage+'_http']=response.status;if(!response.ok){const raw=await response.clone().json().catch(()=>null);if(['unsupported_country_region_territory','insufficient_permissions','model_not_found','invalid_api_key','permission_denied'].includes(raw?.error?.code))diagnostics.provider_code=raw.error.code;}return response;};
 let audio,transcript;
 try { audio=await synthesizeVoice(key,'এটি একটি পরীক্ষামূলক ভয়েজ। মেডিকেল ফি পনেরো হাজার টাকা আলাদা।',company,transport);
 transcript=await transcribeVoice(key,audio.bytes,'audio/ogg',transport);
 }catch(error){return {synthetic:true,customer_send:false,company,...diagnostics,error:error instanceof Error&&/^VOICE_[A-Z_]+$/.test(error.message)?error.message:'VOICE_PROCESSING_UNCONFIRMED'};}
 const uploads=[];
 for(const c of channels){
  if(!c.enabled||!/^\d{5,40}$/.test(c.account||'')||!c.token){uploads.push({channel:c.channel,result:'not_configured'});continue;}
  const whatsapp=c.channel==='whatsapp',form=new FormData();
  form.set(whatsapp?'file':'filedata',new Blob([audio.bytes.slice().buffer as ArrayBuffer],{type:'audio/ogg'}),'synthetic-voice.ogg');
  if(whatsapp){form.set('messaging_product','whatsapp');form.set('type','audio/ogg');}
  else form.set('message',JSON.stringify({attachment:{type:'audio',payload:{is_reusable:true}}}));
  const response=await fetch(`https://graph.facebook.com/v25.0/${c.account}/${whatsapp?'media':'message_attachments'}`,{method:'POST',headers:{Authorization:`Bearer ${c.token}`},body:form,redirect:'error',signal:AbortSignal.timeout(20000)});
  const raw=await response.json().catch(()=>null),id=whatsapp?raw?.id:raw?.attachment_id;
  uploads.push({channel:c.channel,http:response.status,result:response.ok&&typeof id==='string'&&/^\d{5,40}$/.test(id)?'accepted':'not_confirmed'});
 }
 let binary='';for(const byte of audio.bytes)binary+=String.fromCharCode(byte);
 return {synthetic:true,customer_data_used:false,customer_send:false,company,...diagnostics,duration:audio.durationSeconds,transcript,uploads,audio:btoa(binary)};
}


