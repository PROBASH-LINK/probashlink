import { officialMetaChannelEnabled } from '../_shared/official-meta/channel-policy.ts';
import { equalToken } from '../ai-channel/protocol.ts';
import { messengerAttachmentPayload, type MessengerMediaType } from '../ai-channel/messenger-media.ts';
import { officialMetaAssets } from '../_shared/official-meta/ingress.ts';

type Job = {key:string; channel:string; account:string; peer:string; body:string; attempt:number};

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
      if(token&&item?.allowed===true&&/^\d{5,30}$/.test(job.peer)){
        let body:object=wa
          ? {messaging_product:'whatsapp',to:job.peer,type:'text',text:{body:job.body},biz_opaque_callback_data:job.key}
          : {messaging_type:'RESPONSE',recipient:{id:job.peer},message:{text:job.body}};
        if(item.kind==='template'){
          const managementToken=env('OFFICIAL_META_WABA_MANAGEMENT_TOKEN');
          if(!wa||!managementToken||!/^[a-z0-9_]{1,120}$/.test(item.key)||!/^[a-z]{2,3}(_[A-Z]{2})?$/.test(item.locale)){
            await rpc('official_meta_finish_reply',{p_key:job.key,p_attempt:job.attempt,p_status:'failed',p_provider_id:null});
            return new Response(null,{status:204});
          }
          const url=new URL('https://graph.facebook.com/'+version+'/'+officialMetaAssets.waba+'/message_templates');
          url.search=new URLSearchParams({name:item.key,language:item.locale,fields:'name,language,status,category,components'}).toString();
          const result=await transport(url,{headers:{Authorization:'Bearer '+managementToken},redirect:'error',signal:AbortSignal.timeout(8000)});
          const available=result.ok && (await result.json()).data?.some((template: {
            name:string;language:string;status:string;category:string;components?:{type:string;text?:string}[];
          })=>template.name===item.key&&template.language===item.locale&&template.status==='APPROVED'&&
            template.category==='UTILITY'&&template.components?.length===1&&
            template.components[0].type==='BODY'&&!template.components[0].text?.includes('{{'));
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
        status='uncertain';
        try{
          const response=await transport('https://graph.facebook.com/'+version+'/'+job.account+'/messages',{
            method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
            body:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(8000),
          });
          if(response.status===429)status='queued';
          else if(response.ok){
            const result=await response.json();
            const id=wa&&result.contacts?.[0]?.wa_id===job.peer?result.messages?.[0]?.id
              : messenger&&result.recipient_id===job.peer?result.message_id:null;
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
