import { isReservedMedicalTemplate } from '../_shared/official-meta/medical-notices.ts';
import { officialMetaChannelEnabled } from '../_shared/official-meta/channel-policy.ts';
import { equalToken } from '../ai-channel/protocol.ts';
import { messengerAttachmentPayload, messengerAttachmentForm, type MessengerMediaType } from '../ai-channel/messenger-media.ts';
import { officialMetaAssets } from '../_shared/official-meta/ingress.ts';
import { whatsappSubmission } from '../_shared/official-meta/whatsapp-ack.ts';

type JobMedia = {bucket:string; path:string; mime:string; size:number; name?:string|null; duration?:number|null};
type Job = {key:string; channel:string; account:string; peer:string; body:string|null; attempt:number;
  kind?:'text'|'image'|'document'|'audio'|'location'; media?:JobMedia|null; location?:{latitude:number;longitude:number;name?:string}|null};
const staffMediaMimes:Record<string,string>={'image/jpeg':'jpg','image/png':'png','image/webp':'webp','application/pdf':'pdf','audio/ogg':'ogg','audio/webm':'webm','audio/mp4':'m4a'};
/** Byte signatures of the only Staff media types the queue accepts. */
function staffMediaSignature(bytes:Uint8Array,mime:string){
  const ascii=(start:number,text:string)=>bytes.length>=start+text.length&&[...text].every((ch,i)=>bytes[start+i]===ch.charCodeAt(0));
  switch(mime){
    case 'image/jpeg': return bytes[0]===0xff&&bytes[1]===0xd8&&bytes[2]===0xff;
    case 'image/png': return [137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v);
    case 'image/webp': return ascii(0,'RIFF')&&ascii(8,'WEBP');
    case 'application/pdf': return ascii(0,'%PDF-');
    case 'audio/ogg': return ascii(0,'OggS');
    case 'audio/webm': return [26,69,223,163].every((v,i)=>bytes[i]===v);
    case 'audio/mp4': return ascii(4,'ftyp');
    default: return false;
  }
}

export function createOfficialMetaSender(env:(name:string)=>string|undefined, transport=fetch){
  const origin=env('SUPABASE_URL');
  const key=env('SUPABASE_SERVICE_ROLE_KEY');
  const workerKey=env('OFFICIAL_META_WORKER_TOKEN');
  const version=env('OFFICIAL_META_GRAPH_VERSION')??'';
  const rpc=async(name:string,body:object)=>{
    const response=await transport(new URL('/rest/v1/rpc/'+name,origin),{
      method:'POST',headers:{apikey:key!,Authorization:'Bearer '+key,'Content-Type':'application/json'},
      body:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(8000),
    });
    if(!response.ok)throw Error('QUEUE_UNAVAILABLE');
    return name==='official_meta_finish_reply' ? null : response.json();
  };
  return async (req:Request)=>{
    if(req.method!=='POST')return new Response(null,{status:405});
    if(env('OFFICIAL_META_SEND_ENABLED')!=='true'||!origin||!key||!workerKey||!/^v\d+\.\d+$/.test(version))
      return new Response(null,{status:503});
    if(!await equalToken(req.headers.get('authorization')??'','Bearer '+workerKey)||workerKey.length<24)
      return new Response(null,{status:403});
    try{
      await rpc('official_meta_recover_replies',{});
      const job:Job|null=await rpc('official_meta_claim_reply',{});
      if(!job)return new Response(null,{status:204});
      const wa=job.channel==='whatsapp'&&job.account===officialMetaAssets.phone;
      const messenger=job.channel==='messenger'&&job.account===officialMetaAssets.page;
      const token=!officialMetaChannelEnabled(env,job.channel)?null:wa?env('OFFICIAL_META_WHATSAPP_TOKEN'):messenger?env('OFFICIAL_META_PAGE_TOKEN'):null;
      let status='failed',providerId:string|null=null;
      const item=await rpc('official_meta_catalog_for_claim',{p_key:job.key,p_attempt:job.attempt});
      const staffKind=job.kind&&job.kind!=='text'?job.kind:null;
      if(token&&item?.allowed===true&&/^\d{5,30}$/.test(job.peer)){
        let body:object=wa
          ? {messaging_product:'whatsapp',to:job.peer,type:'text',text:{body:job.body},biz_opaque_callback_data:job.key}
          : {messaging_type:'RESPONSE',recipient:{id:job.peer},message:{text:job.body}};
        if(staffKind==='location'&&job.location){
          // Staff-sent location: native pin on WhatsApp, map link text on Messenger (body already holds it).
          const {latitude,longitude,name}=job.location;
          if(!Number.isFinite(latitude)||!Number.isFinite(longitude)||Math.abs(latitude)>90||Math.abs(longitude)>180||(name!==undefined&&(typeof name!=='string'||name.length>120))){
            await rpc('official_meta_finish_reply',{p_key:job.key,p_attempt:job.attempt,p_status:'failed',p_provider_id:null});
            return new Response(null,{status:204});
          }
          if(wa)body={messaging_product:'whatsapp',to:job.peer,type:'location',biz_opaque_callback_data:job.key,
            location:{latitude,longitude,...(name?{name}:{})}};
        }else if(staffKind&&job.media){
          // Staff-sent file: read the private object with the service key, upload it to Meta, then send by id.
          const media=job.media;
          const extension=staffMediaMimes[media.mime];
          if(!extension||media.bucket!=='official-meta-outbound'||!/^[a-z0-9_-]+\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.[a-z0-9]{2,4}$/.test(media.path)
            ||!(staffKind==='image'&&media.mime.startsWith('image/')||staffKind==='document'&&media.mime==='application/pdf'||staffKind==='audio'&&media.mime.startsWith('audio/'))){
            await rpc('official_meta_finish_reply',{p_key:job.key,p_attempt:job.attempt,p_status:'failed',p_provider_id:null});
            return new Response(null,{status:204});
          }
          const object=await transport(new URL('/storage/v1/object/'+media.bucket+'/'+media.path,origin),{headers:{apikey:key!,Authorization:'Bearer '+key},redirect:'error',signal:AbortSignal.timeout(20000)});
          const bytes=object.ok?new Uint8Array(await object.arrayBuffer()):new Uint8Array();
          if(!object.ok||bytes.length===0||bytes.length>4_000_000||bytes.length!==media.size||!staffMediaSignature(bytes,media.mime)){
            await rpc('official_meta_finish_reply',{p_key:job.key,p_attempt:job.attempt,p_status:object.status>=500?'queued':'failed',p_provider_id:null});
            return new Response(null,{status:204});
          }
          let mediaId:string|null=null,uploadStatus=0;
          try{
            if(wa){
              const form=new FormData();
              form.set('messaging_product','whatsapp');
              form.set('type',media.mime);
              form.set('file',new Blob([bytes.slice().buffer],{type:media.mime}),'staff.'+extension);
              const upload=await transport('https://graph.facebook.com/'+version+'/'+job.account+'/media',{method:'POST',headers:{Authorization:'Bearer '+token},body:form,redirect:'error',signal:AbortSignal.timeout(30000)});
              uploadStatus=upload.status;
              if(upload.ok){const result=await upload.json();if(/^\d{5,40}$/.test(String(result?.id)))mediaId=String(result.id);}
            }else{
              // Messenger accepts jpeg/png, pdf, ogg/mp4 audio; webp and webm cannot be sent there.
              const type=(staffKind==='document'?'document':staffKind) as MessengerMediaType;
              const form=messengerAttachmentForm(bytes,media.mime,type);
              const upload=await transport('https://graph.facebook.com/'+version+'/'+job.account+'/message_attachments',{method:'POST',headers:{Authorization:'Bearer '+token},body:form,redirect:'error',signal:AbortSignal.timeout(30000)});
              uploadStatus=upload.status;
              if(upload.ok){const result=await upload.json();if(/^\d{5,40}$/.test(String(result?.attachment_id)))mediaId=String(result.attachment_id);}
            }
          }catch{/* Treated as a retryable upload failure below. */}
          if(!mediaId){
            await rpc('official_meta_finish_reply',{p_key:job.key,p_attempt:job.attempt,p_status:uploadStatus===429||uploadStatus>=500||uploadStatus===0?'queued':'failed',p_provider_id:null});
            return new Response(null,{status:204});
          }
          const caption=typeof job.body==='string'&&job.body.trim()?job.body.trim().slice(0,1024):null;
          body=wa
            ? {messaging_product:'whatsapp',to:job.peer,type:staffKind,biz_opaque_callback_data:job.key,
               [staffKind]:{id:mediaId,...(staffKind==='audio'?{}:caption?{caption}:{}),...(staffKind==='document'&&media.name?{filename:media.name.slice(0,200)}:{})}}
            : messengerAttachmentPayload(job.peer,staffKind as MessengerMediaType,mediaId);
        }else if(item.kind==='template'){
          const managementToken=env('OFFICIAL_META_WABA_MANAGEMENT_TOKEN');
          // Medical requires its own current order, consent and recipient claim before dispatch.
          if(!wa||!managementToken||isReservedMedicalTemplate(item.key)||!/^[a-z0-9_]{1,120}$/.test(item.key)||!/^[a-z]{2,3}(_[A-Z]{2})?$/.test(item.locale)){
            await rpc('official_meta_finish_reply',{p_key:job.key,p_attempt:job.attempt,p_status:'failed',p_provider_id:null});
            return new Response(null,{status:204});
          }
          const url=new URL('https://graph.facebook.com/'+version+'/'+officialMetaAssets.waba+'/message_templates');
          url.search=new URLSearchParams({name:item.key,language:item.locale,fields:'name,language,status,category,components'}).toString();
          const result=await transport(url,{headers:{Authorization:'Bearer '+managementToken},redirect:'error',signal:AbortSignal.timeout(8000)});
          const inventory=result.ok?(await result.json().catch(()=>null))?.data:null;
          const matches=Array.isArray(inventory)?inventory.filter(template=>template?.name===item.key&&template.language===item.locale):[];
          const template=matches.length===1?matches[0]:null;
          const components=template?.components;
          const available=template?.status==='APPROVED'&&template.category==='UTILITY'&&Array.isArray(components)&&components.length===1&&
            components[0]?.type==='BODY'&&typeof components[0].text==='string'&&Boolean(components[0].text.trim())&&!components[0].text.includes('{{');
          if(!available){
            await rpc('official_meta_finish_reply',{p_key:job.key,p_attempt:job.attempt,
              p_status:result.status===429||result.status>=500?'queued':'failed',p_provider_id:null});
            return new Response(null,{status:204});
          }
          body={messaging_product:'whatsapp',to:job.peer,type:'template',biz_opaque_callback_data:job.key,
            template:{name:item.key,language:{code:item.locale}}};
        }else if(['image','video','audio','document'].includes(item.kind)&&/^\d{5,40}$/.test(item.key)){
          body=wa?{messaging_product:'whatsapp',to:job.peer,type:item.kind,
            [item.kind]:{id:item.key},biz_opaque_callback_data:job.key}
            :messengerAttachmentPayload(job.peer,item.kind as MessengerMediaType,item.key);
        }else if(item.kind){
          await rpc('official_meta_finish_reply',{p_key:job.key,p_attempt:job.attempt,p_status:'failed',p_provider_id:null});
          return new Response(null,{status:204});
        }
        if(wa){
          // Template verification and media preparation may be slow. Recheck the
          // existing claim gate before the irreversible message submission.
          const current=await rpc('official_meta_catalog_for_claim',{p_key:job.key,p_attempt:job.attempt});
          if(current?.allowed!==true||current.kind!==item.kind||current.key!==item.key||current.locale!==item.locale){
            await rpc('official_meta_finish_reply',{p_key:job.key,p_attempt:job.attempt,p_status:'failed',p_provider_id:null});
            return new Response(null,{status:204});
          }
        }
        status='uncertain';
        try{
          const response=await transport('https://graph.facebook.com/'+version+'/'+job.account+'/messages',{
            method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
            body:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(8000),
          });
          if(wa){
            const outcome=await whatsappSubmission(response,job.peer,true);
            if(outcome.state==='accepted'){providerId=outcome.providerId;status='accepted';}
            else if(outcome.state==='rate_limited')status='queued';
            else if(outcome.state==='rejected')status='failed';
          }else if(response.status===429)status='queued';
          else if(response.ok){
            const result=await response.json();
            const id=messenger&&result.recipient_id===job.peer?result.message_id:null;
            if(typeof id==='string'&&id.length>0&&id.length<=500){providerId=id;status='accepted';}
          }else if(response.status>=400&&response.status<500&&response.status!==408)status='failed';
        }catch{/* The provider may have accepted the request. */}
      }
      await rpc('official_meta_finish_reply',{p_key:job.key,p_attempt:job.attempt,p_status:status,p_provider_id:providerId});
      return new Response(null,{status:204});
    }catch{
      return new Response(null,{status:503});
    }
  };
}
