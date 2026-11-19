import { sendRoutedReply } from '../ai-channel/routed-reply.ts';
import { equalToken, validSignature, whatsappReply } from '../ai-channel/protocol.ts';
import { receiveMarketplacePage, officialPage } from './marketplace-messenger.ts';
import { drainMarketplaceAgent } from './marketplace-agent.ts';

const centralOrigin='https://qxuxaymcsrjpzjserwzd.supabase.co';
const centralNumber='1316430438228100';
const graph='https://graph.facebook.com/v22.0';
const json=(value:unknown,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'no-store'}});
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
async function read(req:Request,limit:number){
 if(Number(req.headers.get('content-length')||0)>limit)throw Error('TOO_LARGE');
 const reader=req.body?.getReader();if(!reader)throw Error('INVALID_BODY');
 const chunks:Uint8Array[]=[];let n=0;
 try{for(;;){const part=await reader.read();if(part.done)break;n+=part.value.length;if(n>limit)throw Error('TOO_LARGE');chunks.push(part.value);}}finally{await reader.cancel().catch(()=>{});}
 const bytes=new Uint8Array(n);let pos=0;for(const chunk of chunks){bytes.set(chunk,pos);pos+=chunk.length;}return bytes;
}
export function createMarketplaceChannel(env:(name:string)=>string|undefined,wait:(task:Promise<unknown>)=>void,transport:typeof fetch=fetch){
 const call=async(url:string,init:RequestInit)=>{
  const result=await transport(url,{...init,cache:'no-store',redirect:'error',signal:AbortSignal.timeout(12000)});
  if(!result.ok){void result.body?.cancel();throw Error('UPSTREAM_UNAVAILABLE');}return result.json();
 };
 const service=env('SUPABASE_SERVICE_ROLE_KEY')||'';
 const rpc=(name:string,args:Record<string,unknown>,jwt=service)=>call(centralOrigin+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:jwt===service?service:env('SUPABASE_ANON_KEY')||'',Authorization:'Bearer '+jwt,'Content-Type':'application/json'},body:JSON.stringify(args)});
 const pageReady=()=>(env('PROBASHLINK_MARKETPLACE_PAGE_ID')??officialPage)===officialPage;
 const send=async(packet:{channel:'whatsapp'|'messenger';recipient:string;text:string},key:string)=>{
   if(!/^\d{5,30}$/.test(packet.recipient))throw Error('RECIPIENT_UNVERIFIED');
   if(packet.channel==='messenger'){
     const token=env('PROBASHLINK_MARKETPLACE_PAGE_TOKEN');if(!pageReady()||!token)throw Error('PAGE_UNAVAILABLE');
     const sent=await call(`${graph}/${officialPage}/messages`,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({messaging_type:'RESPONSE',recipient:{id:packet.recipient},message:{text:packet.text}})});
     if(sent.recipient_id!==packet.recipient||!sent.message_id)throw Error('UNCONFIRMED');return sent.message_id as string;
   }
   if(packet.channel!=='whatsapp'||(env('PROBASHLINK_WA_ROUTING_BRIDGE')??'broker-v1')!=='broker-v1')throw Error('WA_UNAVAILABLE');
   const rows=await call(centralOrigin+'/rest/v1/ai_settings?select=key,value&key=in.(wa_phone_id,wa_token,wa_sender_changed_at,wa_previous_phone_id,training_mode)',{headers:{apikey:service,Authorization:'Bearer '+service}});
   const c:Record<string,string>=Object.fromEntries(rows.map((row:{key:string;value:string})=>[row.key,row.value]));
   if(c.wa_phone_id!==centralNumber||c.training_mode==='true')throw Error('WA_UNAVAILABLE');
   const migrated=Boolean(c.wa_sender_changed_at && c.wa_previous_phone_id && c.wa_token);
   const token=migrated?c.wa_token:env('WHATSAPP_ACCESS_TOKEN')||c.wa_token;if(!token)throw Error('WA_UNAVAILABLE');
   const sent=await call(`${graph}/${centralNumber}/messages`,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(whatsappReply({id:key,peer:packet.recipient},packet.text))});
   if(!sent.messages?.[0]?.id)throw Error('UNCONFIRMED');return sent.messages[0].id as string;
 };
 const drain=async()=>{
   if((env('PROBASHLINK_MARKETPLACE_AGENT_MODE')??'enabled')!=='enabled')return;
   const settings=await rpc('app_marketplace_channel_settings',{});
   if(!settings?.assistant_enabled)return;
   const key=env('OPENAI_API_KEY') || (await rpc('ai_openai_config',{}).catch(()=>null))?.key || '';
   await drainMarketplaceAgent(rpc,key,send,transport);
 };
 return async(req:Request)=>{
  try{
   if(!service||env('SUPABASE_URL')!==centralOrigin||(env('PROBASHLINK_COMMUNICATION_MODE')??'central')!=='central')return json({error:'CENTRAL_CHANNEL_NOT_CONFIGURED'},503);
   const url=new URL(req.url),path=url.pathname.split('/').at(-1),bearer=req.headers.get('Authorization')?.replace(/^Bearer /,'')||'';
   if(path==='drain'){
    if(req.method!=='POST'||!await equalToken(bearer,service))return json({error:'DENIED'},403);
    await drain();return json({processed:true});
   }
   if(path==='staff-wa-send'){
    if(req.method!=='POST'||!bearer||bearer===service)return json({error:'DENIED'},403);
    const input=JSON.parse(new TextDecoder().decode(await read(req,512)));
    if(!Number.isSafeInteger(input?.id)||input.id<1||!uuid(input.request_id)||Object.keys(input).some(k=>k!=='id'&&k!=='request_id'))return json({error:'INVALID_REQUEST'},400);
    if(!(await rpc('app_marketplace_channel_settings',{}))?.send_enabled)return json({error:'SEND_PAUSED'},503);
    const result=await sendRoutedReply(input,{
      env:k=>k==='PROBASHLINK_COMMUNICATION_MODE'?'central':k==='PROBASHLINK_ROUTED_REPLY_MODE'?(env(k)??'enabled'):env(k),
      identity:async id=>{const o=await rpc('app_marketplace_reply_identity',{p_id:id},bearer);return o?.channel==='whatsapp'?o:null;},
      rpc,readIntent:async()=>{throw Error('CENTRAL_INTENT_REQUIRED');},
      send:async(recipient,text,key,inquiry)=>{
       if(!(await rpc('app_marketplace_channel_settings',{}))?.send_enabled||!inquiry.staff)throw Error('SEND_PAUSED');
       const label='PROBASH LINK · '+inquiry.agency.toUpperCase()+' · Inquiry #'+inquiry.id+' · Staff #'+inquiry.staff;
       return send({channel:'whatsapp',recipient,text:label+'\n'+text},key);
      },
    });
    return json(result,result.state==='accepted'?200:409);
   }
   if(path==='staff-page-send'||path==='staff-contact-send'){
    const linked=path==='staff-contact-send';
    if(req.method!=='POST'||!bearer||bearer===service||(!linked&&!pageReady())||(env('PROBASHLINK_ROUTED_REPLY_MODE')??'enabled')!=='enabled')return json({error:'DENIED'},403);
    const input=JSON.parse(new TextDecoder().decode(await read(req,512)));
    if(!Number.isSafeInteger(input.id)||input.id<1||!uuid(input.request_id)||Object.keys(input).some(k=>k!=='id'&&k!=='request_id'))return json({error:'INVALID_REQUEST'},400);
    const identity=()=>rpc('app_marketplace_reply_identity',{p_id:input.id},bearer);
    const owner=await identity();if(!owner||!(linked?['messenger','website'].includes(owner.channel):owner.channel==='messenger')||!uuid(owner.subject))return json({error:'ASSIGNED_STAFF_REQUIRED'},403);
    const settings=await rpc('app_marketplace_channel_settings',{});if(!settings?.send_enabled)return json({error:'SEND_PAUSED'},503);
    const ledger=linked?'app_marketplace_contact_reply':'app_marketplace_page_reply';
    const attempt=await rpc(ledger+'_begin',{p_id:input.id,p_key:input.request_id,p_subject:owner.subject,p_agency:owner.agency,p_version:owner.version});
    if(attempt?.state==='accepted')return json({state:'accepted'});
    if(attempt?.state!=='ready')return json({state:'review'},409);
    let provider:string|null=null;
    try{const current=await identity();if(current?.subject!==owner.subject||current?.agency!==owner.agency||current?.version!==owner.version)throw Error('OWNER_CHANGED');
     if(linked&&await rpc('app_marketplace_contact_available',{p_agency:owner.agency,p_id:input.id},bearer)!==true)throw Error('CONTACT_EXPIRED');
     provider=await send({channel:linked?'whatsapp':'messenger',recipient:attempt.recipient,text:attempt.text},input.request_id);
    }catch{/* Graph may already have accepted this request. */}
    const saved=await rpc(ledger+'_finish',{p_key:input.request_id,p_provider:provider});
    return saved&&provider?json({state:'accepted'}):json({state:'review'},409);
   }
   if(path!=='page')return json({error:'NOT_FOUND'},404);
   const secret=env('PROBASHLINK_MARKETPLACE_PAGE_APP_SECRET');if(!pageReady()||!secret)return json({error:'CENTRAL_PAGE_NOT_CONFIGURED'},503);
   if(req.method==='GET'){
    const challenge=url.searchParams.get('hub.challenge')||'',verify=env('PROBASHLINK_MARKETPLACE_PAGE_VERIFY_TOKEN')||'';
    if(url.searchParams.get('hub.mode')!=='subscribe'||!/^\d{1,100}$/.test(challenge)||!await equalToken(url.searchParams.get('hub.verify_token')||'',verify))return json({error:'VERIFICATION_FAILED'},403);
    const token=env('PROBASHLINK_MARKETPLACE_PAGE_TOKEN');if(!token)return json({error:'PAGE_TOKEN_REQUIRED'},503);
    const identity=await call(`${graph}/me?fields=id`,{headers:{Authorization:'Bearer '+token}});
    if(identity.id!==officialPage||await rpc('app_marketplace_page_verify',{p_page:officialPage})!==true)return json({error:'CENTRAL_PAGE_NOT_VERIFIED'},503);
    return new Response(challenge,{headers:{'Cache-Control':'no-store','Content-Type':'text/plain'}});
   }
   if(req.method!=='POST')return json({error:'METHOD_NOT_ALLOWED'},405);
   const raw=await read(req,256000);
   if(!await validSignature(raw,req.headers.get('x-hub-signature-256'),secret))return json({error:'INVALID_SIGNATURE'},401);
   const envelope=JSON.parse(new TextDecoder().decode(raw));
   if(envelope?.object!=='page'||!Array.isArray(envelope.entry)||!envelope.entry.length||envelope.entry.some((e:{id?:string})=>e?.id!==officialPage))return json({error:'WRONG_PAGE'},403);
   await receiveMarketplacePage(envelope,officialPage,async args=>{
    const decision=await rpc('app_marketplace_messenger',args);
    if(decision==='legacy')throw Error('HISTORICAL_PAGE_OWNER_REVIEW');return decision;
   },args=>rpc('app_marketplace_transport_receipt',args));
   wait(drain().catch(()=>{}));return json({received:true});
  }catch(e){return json({error:e instanceof Error && e.message==='TOO_LARGE'?'BODY_TOO_LARGE':'CENTRAL_CHANNEL_UNAVAILABLE'},e instanceof Error && e.message==='TOO_LARGE'?413:503);}
 };
}
