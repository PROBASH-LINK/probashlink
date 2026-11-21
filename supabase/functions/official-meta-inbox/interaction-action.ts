import { officialMetaChannelEnabled } from '../_shared/official-meta/channel-policy.ts';
import { validSdp } from '../ai-channel/calling-protocol.ts';
import { dispatchOfficialInteraction } from './interactions.ts';

export type InteractionRequest =
  | {surface:'comment';id:string;action:'reply';body:string;key:string}
  | {surface:'call';id:string;action:'accept'|'reject'|'terminate';sdp?:string;key:string};

export function interactionRequest(value:unknown):InteractionRequest|null {
  if(!value||typeof value!=='object')return null;
  const input=value as Partial<InteractionRequest>;
  if(typeof input.key!=='string'||!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(input.key)||
    typeof input.id!=='string')return null;
  if(input.surface==='comment'&&input.action==='reply'&&/^[0-9_]{5,100}$/.test(input.id)&&
    typeof input.body==='string'&&input.body.trim()&&input.body.length<=1900)
    return {...input,body:input.body.trim()} as InteractionRequest;
  if(input.surface==='call'&&['accept','reject','terminate'].includes(input.action??'')&&
    /^wacid\.[A-Za-z0-9_+=/.-]{1,490}$/.test(input.id)&&
    (input.action!=='accept'||validSdp(input.sdp)))
    return input as InteractionRequest;
  return null;
}

export async function runInteraction(request:InteractionRequest,options:{
  reserve:()=>Promise<boolean>;
  finish:(confirmed:boolean,id:string|null)=>Promise<void>;
  version:string; token:string; transport?:typeof fetch;
}){
  if(!await options.reserve())return false;
  let id:string|null;
  try{
    id=await dispatchOfficialInteraction(request,options.version,options.token,options.transport);
  }catch{
    await options.finish(false,null);
    throw Error('META_INTERACTION_UNCERTAIN');
  }
  await options.finish(true,id);
  return true;
}

export function createOfficialInteractionAction(env:(name:string)=>string|undefined,transport=fetch){
  return async (req:Request)=>{
    const response=(status:number)=>new Response(null,{status,headers:{'Cache-Control':'no-store'}});
    if(req.method!=='POST')return response(405);
    if(env('OFFICIAL_META_INTERACTIONS_ENABLED')!=='true')return response(503);
    const origin=env('SUPABASE_URL'),service=env('SUPABASE_SERVICE_ROLE_KEY'),anon=env('SUPABASE_ANON_KEY');
    const authorization=req.headers.get('authorization');
    if(!origin||!service||!anon||!authorization?.startsWith('Bearer '))return response(401);
    const rpc=async(name:string,args:object,privileged=false)=>{
      const result=await transport(new URL('/rest/v1/rpc/'+name,origin),{
        method:'POST',headers:{apikey:privileged?service:anon,Authorization:privileged?'Bearer '+service:authorization,
          'Content-Type':'application/json'},body:JSON.stringify(args),redirect:'error',signal:AbortSignal.timeout(6000),
      });
      if(!result.ok)throw Error(result.status===401||result.status===403?'INQUIRY_ACCESS_REQUIRED':'RPC_FAILED');
      return name==='official_meta_finish_interaction'?null:result.json();
    };
    try{
      const raw=await req.text();
      if(raw.length>75000)return response(413);
      const body=JSON.parse(raw);
      const input=interactionRequest(body);
      if(!input||typeof body.agency!=='string'||!/^[a-z0-9-]{1,40}$/.test(body.agency))return response(400);
      if(!officialMetaChannelEnabled(env,input.surface))return response(503);
      const token=env(input.surface==='comment'?'OFFICIAL_META_PAGE_TOKEN':'OFFICIAL_META_WHATSAPP_TOKEN');
      const version=env('OFFICIAL_META_GRAPH_VERSION');
      if(!token||!version)return response(503);
      const result=await runInteraction(input,{version,token,transport,
        reserve:()=>rpc('official_meta_reserve_interaction',{p_agency:body.agency,p_surface:input.surface,
          p_id:input.id,p_action:input.action,p_key:input.key}),
        finish:async(confirmed,id)=>{await rpc('official_meta_finish_interaction',{p_key:input.key,p_success:confirmed,p_reply:id},true);},
      });
      return response(result?204:409);
    }catch(error){return response(error instanceof Error&&error.message==='INQUIRY_ACCESS_REQUIRED'?403:503);}
  };
}
