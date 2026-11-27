import {nativeTextMayDispatch} from './native-text-dispatch.ts';
import {handleCompanyOverview} from '../company-workspace/handler.ts';
type Config=Parameters<typeof handleCompanyOverview>[1];
type WhatsAppValue={
 metadata?:{phone_number_id?:string};
 contacts?:{wa_id?:string;profile?:{name?:string}}[];
 messages?:({id?:unknown;from?:unknown;type:string;timestamp?:unknown;text?:{body?:string}} & Record<string,unknown>)[];
 statuses?:{id:string;status:string;timestamp?:unknown;errors?:{code?:string|number}[]}[];
};
type WhatsAppBody={object?:string;entry?:{id:string;changes?:{field:string;value?:WhatsAppValue}[]}[]};
type WhatsAppEvent=
 | {kind:'message';id:string;from:string;name:string|null;type:string;content:string;media:unknown;at:string}
 | {kind:'status';id:string;type?:never;status:string;error:string|null;at:string};
const uuid=(v:unknown)=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
export async function validSignature(raw:string,signature:string,secret:string){
 if(!secret||!/^sha256=[0-9a-f]{64}$/.test(signature))return false;
 const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['verify']);
 const bytes=Uint8Array.from(signature.slice(7).match(/../g)!,v=>parseInt(v,16));
 return crypto.subtle.verify('HMAC',key,bytes,new TextEncoder().encode(raw));
}
export function webhookEvents(payload:unknown,account:string,waba:string){
 const body=payload as WhatsAppBody;
 const result:WhatsAppEvent[]=[];
 if(body.object!=='whatsapp_business_account')return result;
 for(const entry of body.entry||[]){if(entry.id!==waba)continue;for(const change of entry.changes||[]){const v=change.value;if(change.field!=='messages'||v?.metadata?.phone_number_id!==account)continue;
 for(const m of v.messages||[]){if(typeof m.id!=='string'||typeof m.from!=='string')throw Error('INVALID_EVENT');const type=m.type;const media=(m[type]||{}) as {caption?:string};const at=new Date(Number(m.timestamp)*1000).toISOString();result.push({kind:'message',id:m.id,from:m.from,name:v.contacts?.find(c=>c.wa_id===m.from)?.profile?.name||null,type,content:type==='text'?m.text?.body||'':media.caption||`[${type}]`,media:type==='text'?null:media,at});}
 for(const s of v.statuses||[]){if(!['sent','delivered','read','failed'].includes(s.status))continue;result.push({kind:'status',id:s.id,status:s.status,error:s.errors?.[0]?.code?.toString()||null,at:new Date(Number(s.timestamp)*1000).toISOString()});}
 }}return result;
}
export async function handleWhatsApp(request:Request,config:Config,transport:typeof fetch=fetch){
 const reply=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
 const rpc=async(name:string,args:unknown)=>{const r=await transport(`${config.databaseUrl}/rest/v1/rpc/${name}`,{method:'POST',headers:{apikey:config.serviceKey,Authorization:`Bearer ${config.serviceKey}`,'Content-Type':'application/json'},body:JSON.stringify(args),signal:AbortSignal.timeout(15000),redirect:'error'});if(!r.ok)throw Error('DATABASE_REJECTED');return r.json();};
 const url=new URL(request.url);const sending=url.pathname.endsWith('/send');
 try{
 if(sending){
  if(request.method!=='POST')return reply({error:'METHOD_NOT_ALLOWED'},405);
  const access=await handleCompanyOverview(new Request(request.url,{headers:{Authorization:request.headers.get('authorization')||''}}),config,transport);if(!access.ok)return access;await access.json();
  const raw=await request.text();if(raw.length>20000)return reply({error:'INVALID_INPUT'},400);const input=JSON.parse(raw);
  if(!uuid(input.conversationId)||!uuid(input.requestId)||typeof input.body!=='string'||!input.body.trim()||input.body.trim().length>4096)return reply({error:'INVALID_INPUT'},400);
  const c=await rpc('company_whatsapp_config',{});if(!c.enabled||!c.token||!c.secret)return reply({error:'CHANNEL_NOT_READY'},409);
  const identity=await transport(`${config.centralUrl}/auth/v1/user`,{headers:{apikey:config.centralPublicKey,Authorization:request.headers.get('authorization')||''},signal:AbortSignal.timeout(8000),redirect:'error'});if(!identity.ok)return reply({error:'SIGN_IN_REQUIRED'},401);const user=await identity.json();
  const claim=await rpc('company_whatsapp_claim',{p_auth_user_id:user.id,p_request_id:input.requestId,p_conversation_id:input.conversationId,p_body:input.body});
  if(!claim.send)return reply({company:'thawabet',...claim});
  if(claim.account!==c.account)throw Error('CHANNEL_MISMATCH');
  if (!await nativeTextMayDispatch({centralUrl:config.centralUrl,publicKey:config.centralPublicKey,
    authorization:request.headers.get('authorization')||'',company:'thawabet',conversation:input.conversationId,
    requestId:input.requestId,account:c.account,peer:claim.to,body:input.body.trim()},transport)) {
    await rpc('company_whatsapp_complete',{p_request_id:input.requestId,p_state:'failed',p_provider_id:null,p_error:'DISPATCH_NOT_AUTHORIZED'});
    return reply({company:'thawabet',error:'ACCESS_DENIED'},403);
  }
  let state='uncertain',providerId:string|null=null,error:string|null=null;
  try{const sent=await transport(`https://graph.facebook.com/v25.0/${c.account}/messages`,{method:'POST',headers:{Authorization:`Bearer ${c.token}`,'Content-Type':'application/json'},body:JSON.stringify({messaging_product:'whatsapp',to:claim.to,type:'text',text:{body:input.body.trim()}}),signal:AbortSignal.timeout(20000),redirect:'error'});const value=await sent.json();if(sent.ok&&typeof value.messages?.[0]?.id==='string'){state='accepted';providerId=value.messages[0].id;}else if(sent.status>=400&&sent.status<500){state='failed';error=String(value.error?.code||sent.status);}}
  catch{/* Unknown provider outcome must not automatically resend. */}
  const result=await rpc('company_whatsapp_complete',{p_request_id:input.requestId,p_state:state,p_provider_id:providerId,p_error:error});return reply({company:'thawabet',...result},state==='accepted'?200:state==='uncertain'?202:502);
 }
 const c=await rpc('company_whatsapp_config',{});
 if(request.method==='GET'){if(url.searchParams.get('hub.mode')==='subscribe'&&c.verify&&url.searchParams.get('hub.verify_token')===c.verify&&c.secret)return new Response(url.searchParams.get('hub.challenge')||'',{headers:{'Cache-Control':'no-store'}});return reply({error:'VERIFY_FAILED'},403);}
 if(request.method!=='POST')return reply({error:'METHOD_NOT_ALLOWED'},405);
 const raw=await request.text();if(new TextEncoder().encode(raw).byteLength>2000000)return reply({error:'PAYLOAD_TOO_LARGE'},413);
 if(!await validSignature(raw,request.headers.get('x-hub-signature-256')||'',c.secret||''))return reply({error:'INVALID_SIGNATURE'},401);
 const events=webhookEvents(JSON.parse(raw),c.account,c.waba);for(const event of events)await rpc(event.type==='reaction'?'company_reaction_inbound':'company_whatsapp_inbound',{p_account:c.account,p_event:event});return reply({received:true});
 }catch{return reply({error:'PROCESSING_NOT_CONFIRMED'},503);}
}
