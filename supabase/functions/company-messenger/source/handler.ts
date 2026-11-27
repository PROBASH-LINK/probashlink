import {validSignature} from '../company-whatsapp/handler.ts';
import {handleCompanyOverview} from '../company-workspace/handler.ts';
type Config=Parameters<typeof handleCompanyOverview>[1];
type Attachment={type?:string;payload?:{url?:string}};
type MessengerBody={object?:string;entry?:{id:string;messaging?:{
 recipient?:{id?:string};sender:{id:string};timestamp?:unknown;
 message?:{mid?:string;is_echo?:boolean;attachments?:Attachment[];text?:string};
 delivery?:{mids?:string[]};read?:{watermark?:number};
}[]}[]};
type MessengerEvent=
 | {kind:'message';key:string;id:string;from:string;at:string;type:string;content:string;media:{url?:string;attachments:Attachment[]}|null}
 | {kind:'delivery';key:string;id:string;from:string;at:string}
 | {kind:'read';key:string;from:string;at:string};
export function metaFailureCode(value: unknown, httpStatus: number): string {
 const e = value && typeof value === 'object' && 'error' in value ? (value as {error?: Record<string, unknown>}).error : undefined;
 const number = (v: unknown) => /^\d{1,10}$/.test(String(v ?? '')) ? String(v) : null;
 const code = number(e?.code) || String(httpStatus);
 const subcode = number(e?.error_subcode);
 // Store only fixed categories and numeric codes. Never persist provider text, tokens or customer identifiers.
 const message = typeof e?.message === 'string' ? e.message.toLowerCase() : '';
 const reason = /outside.*(?:messaging|allowed).*window|messaging window.*(?:closed|expired)/.test(message) ? 'WINDOW'
  : code === '190' ? 'AUTH'
  : /(?:does not have|missing|requires|required|lack).{0,50}permission|permission.{0,50}(?:denied|not granted)/.test(message) ? 'PERMISSION'
  : code === '551' ? 'RECIPIENT' : null;
 return `META_ERROR_${code}${subcode ? `_SUBCODE_${subcode}` : ''}${reason ? `_REASON_${reason}` : ''}`;
}

export function messengerEvents(payload:unknown,page:string){
 const body=payload as MessengerBody;
 const events:MessengerEvent[]=[];if(body.object!=='page')return events;
 for(const entry of body.entry||[]){if(entry.id!==page)continue;for(const m of entry.messaging||[]){
  if(m.recipient?.id!==page||!/^\d{5,40}$/.test(m.sender?.id||''))continue;
  const at=new Date(Number(m.timestamp)).toISOString();
  if(m.message?.mid&&!m.message.is_echo){const attachments=m.message.attachments||[];const first=attachments[0];const type=first?.type==='file'?'document':first?.type||'text';
   events.push({kind:'message',key:m.message.mid,id:m.message.mid,from:m.sender.id,at,type,content:m.message.text||`[${type}]`,media:first?{url:first.payload?.url,attachments}:null});
  }else if(m.delivery){for(const id of m.delivery.mids||[])events.push({kind:'delivery',key:`delivery:${id}`,id,from:m.sender.id,at});}
  else if(m.read?.watermark)events.push({kind:'read',key:`read:${m.sender.id}:${m.read.watermark}`,from:m.sender.id,at:new Date(Number(m.read.watermark)).toISOString()});
 }}return events;
}
export async function handleMessenger(request:Request,config:Config,transport:typeof fetch=fetch){
 const reply=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store'}});
 const rpc=async(name:string,args:unknown)=>{const r=await transport(`${config.databaseUrl}/rest/v1/rpc/${name}`,{method:'POST',headers:{apikey:config.serviceKey,Authorization:`Bearer ${config.serviceKey}`,'Content-Type':'application/json'},body:JSON.stringify(args),redirect:'error',signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error('DATABASE_REJECTED');return r.json();};
 const url=new URL(request.url);
 try{
 const c=await rpc('company_messenger_config',{});
 if(url.pathname.endsWith('/send')){
  if(request.method!=='POST')return reply({error:'METHOD_NOT_ALLOWED'},405);
  const authorization=request.headers.get('authorization')||'';const access=await handleCompanyOverview(new Request(request.url,{headers:{Authorization:authorization}}),config,transport);if(!access.ok)return access;await access.json();
  if(!c.enabled||!c.token)return reply({error:'CHANNEL_NOT_READY'},409);
  const raw=await request.text();if(raw.length>16000)return reply({error:'INVALID_INPUT'},400);const input=JSON.parse(raw),uuid=(v:unknown)=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
  if(!uuid(input.requestId)||!uuid(input.conversationId)||typeof input.body!=='string'||!input.body.trim()||input.body.trim().length>1900)return reply({error:'INVALID_INPUT'},400);
  const identity=await transport(`${config.centralUrl}/auth/v1/user`,{headers:{apikey:config.centralPublicKey,Authorization:authorization},redirect:'error',signal:AbortSignal.timeout(8000)});if(!identity.ok)return reply({error:'SIGN_IN_REQUIRED'},401);const user=await identity.json();
  const claim=await rpc('company_messenger_claim',{p_auth_user_id:user.id,p_request_id:input.requestId,p_conversation_id:input.conversationId,p_body:input.body});if(!claim.send)return reply({company:'thawabet',...claim});if(claim.account!==c.account)throw Error('CHANNEL_MISMATCH');
  let state='uncertain',providerId=null,error=null;
  try{const r=await transport(`https://graph.facebook.com/v25.0/${c.account}/messages`,{method:'POST',headers:{Authorization:`Bearer ${c.token}`,'Content-Type':'application/json'},body:JSON.stringify({recipient:{id:claim.to},messaging_type:'RESPONSE',message:{text:input.body.trim()}}),redirect:'error',signal:AbortSignal.timeout(20000)});const value=await r.json().catch(()=>null);if(r.ok&&typeof value?.message_id==='string'&&value.message_id){state='accepted';providerId=value.message_id;}else if(r.status>=400&&r.status<500){state='failed';error=metaFailureCode(value,r.status);}}catch{}
  const result=await rpc('company_whatsapp_complete',{p_request_id:input.requestId,p_state:state,p_provider_id:providerId,p_error:error});return reply({company:'thawabet',...result},state==='accepted'?200:state==='uncertain'?202:502);
 }
 if(request.method==='GET'){if(c.secret&&c.verify&&url.searchParams.get('hub.mode')==='subscribe'&&url.searchParams.get('hub.verify_token')===c.verify)return new Response(url.searchParams.get('hub.challenge')||'');return reply({error:'VERIFY_FAILED'},403);}
 if(request.method!=='POST')return reply({error:'METHOD_NOT_ALLOWED'},405);
 const raw=await request.text();if(raw.length>2000000)return reply({error:'PAYLOAD_TOO_LARGE'},413);if(!await validSignature(raw,request.headers.get('x-hub-signature-256')||'',c.secret||''))return reply({error:'INVALID_SIGNATURE'},401);
 for(const event of messengerEvents(JSON.parse(raw),c.account))await rpc('company_messenger_inbound',{p_account:c.account,p_event:event});return reply({received:true});
 }catch{return reply({error:'PROCESSING_NOT_CONFIRMED'},503);}
}
