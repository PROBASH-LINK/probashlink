import {equalSecret,validMetaSignature} from '../security/secrets';
import {readBody} from '../security/http';
import {AccessError,accessFailure} from '../security/access';

// The reviewed central receiver owns persistence, deduplication, triage and audit.
// Never accept a caller-supplied URL or attach an independent agency database.
export const officialWhatsAppReceiver='https://qxuxaymcsrjpzjserwzd.supabase.co/functions/v1/official-meta-inbox';
const waba='1124770890155238',phone='1495328603655136';
type Env=(name:string)=>string|undefined;
const object=(value:unknown):Record<string,unknown>=>value!==null&&typeof value==='object'&&!Array.isArray(value)?value as Record<string,unknown>:{};
const records=(value:unknown)=>Array.isArray(value)?value.map(object):[];

function validateBatch(payload:unknown){
 const root=object(payload),entries=records(root.entry);
 if(root.object!=='whatsapp_business_account'||!entries.length)throw new AccessError(400,'INVALID_WHATSAPP_BATCH');
 for(const entry of entries){
  if(entry.id!==waba)throw new AccessError(403,'WHATSAPP_ACCOUNT_MISMATCH');
  const changes=records(entry.changes);
  if(!changes.length)throw new AccessError(400,'INVALID_WHATSAPP_BATCH');
  for(const change of changes){
   const value=object(change.value);
   if(change.field!=='messages'||value.messaging_product!=='whatsapp'||object(value.metadata).phone_number_id!==phone)
    throw new AccessError(403,'WHATSAPP_ACCOUNT_MISMATCH');
   if((value.messages!==undefined&&!Array.isArray(value.messages))||(value.statuses!==undefined&&!Array.isArray(value.statuses)))
    throw new AccessError(503,'WHATSAPP_EVENT_REVIEW_REQUIRED');
   const messages=records(value.messages),statuses=records(value.statuses);
   if(!messages.length&&!statuses.length)throw new AccessError(503,'WHATSAPP_EVENT_REVIEW_REQUIRED');
   // The existing durable contract requires numeric peers. Do not ACK/drop BSUID-only
   // identities or unsupported records; preserve retries until that contract is approved.
   for(const message of messages){
    if(typeof message.id!=='string'||! /^[\w.+=:/-]{1,500}$/.test(message.id)||typeof message.from!=='string'||!/^\d{5,30}$/.test(message.from))
     throw new AccessError(503,'WHATSAPP_EVENT_REVIEW_REQUIRED');
   }
   for(const status of statuses){
    if(typeof status.id!=='string'||! /^[\w.+=:/-]{1,500}$/.test(status.id)||typeof status.recipient_id!=='string'||!/^\d{5,30}$/.test(status.recipient_id)||!['sent','delivered','read','failed'].includes(String(status.status)))
     throw new AccessError(503,'WHATSAPP_EVENT_REVIEW_REQUIRED');
   }
  }
 }
}

export function createOfficialWhatsAppRelay(env:Env,transport:typeof fetch=fetch){
 return async(request:Request):Promise<Response>=>{
  try{
   if(env('OFFICIAL_META_NEXT_WEBHOOK_ENABLED')!=='true'||env('OFFICIAL_META_INGRESS_ENABLED')!=='true'||
     !env('OFFICIAL_META_ENABLED_CHANNELS')?.split(',').map(v=>v.trim()).includes('whatsapp')||
     env('VERCEL_ENV')==='preview'||env('UPGRADE_PREVIEW')==='true'||['preview','isolated','localqa','test'].includes(env('APP_ENV')??''))
    throw new AccessError(503,'OFFICIAL_WHATSAPP_RELAY_DISABLED');
   const secret=env('OFFICIAL_META_APP_SECRET'),token=env('OFFICIAL_META_VERIFY_TOKEN');
   if(!secret||!token||token.length<32)throw new AccessError(503,'OFFICIAL_WHATSAPP_CONFIGURATION_REQUIRED');
   const target=new URL(officialWhatsAppReceiver);
   let init:RequestInit;
   let challenge:string|null=null;
   if(request.method==='GET'){
    const query=new URL(request.url).searchParams;challenge=query.get('hub.challenge');
    if(query.get('hub.mode')!=='subscribe'||!challenge||challenge.length>1024||!equalSecret(query.get('hub.verify_token'),token))
     throw new AccessError(403,'INVALID_WEBHOOK_CHALLENGE');
    target.search=new URLSearchParams({'hub.mode':'subscribe','hub.challenge':challenge,'hub.verify_token':token}).toString();
    init={method:'GET'};
   }else if(request.method==='POST'){
    const raw=await readBody(request,262144),signature=request.headers.get('x-hub-signature-256');
    if(!validMetaSignature(raw,signature,secret))throw new AccessError(401,'INVALID_WEBHOOK_SIGNATURE');
    let payload:unknown;
    try{payload=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw));}catch{throw new AccessError(400,'INVALID_JSON');}
    validateBatch(payload);
    init={method:'POST',body:raw,headers:{'Content-Type':'application/json','x-hub-signature-256':signature!}};
   }else{return new Response(null,{status:405,headers:{Allow:'GET, POST','Cache-Control':'no-store'}});}
   // Await durable acceptance. A timeout or ambiguous response is retryable; the
   // receiver deduplicates provider IDs, including partially committed batches.
   try{
    const response=await transport(target,{...init,redirect:'error',cache:'no-store',signal:AbortSignal.timeout(10000)});
    if(response.status!==200||(challenge===null&&response.headers.get('x-official-meta-durable')!=='accepted')){await response.body?.cancel();throw Error('NOT_ACCEPTED');}
    if(challenge!==null){
     const raw=await readBody(response,4096);
     if(new TextDecoder().decode(raw)!==challenge)throw Error('CHALLENGE_MISMATCH');
    }else await response.body?.cancel();
   }catch{throw new AccessError(503,'OFFICIAL_WHATSAPP_STORAGE_UNAVAILABLE');}
   return new Response(challenge,{status:200,headers:{'Cache-Control':'no-store','Content-Type':'text/plain'}});
  }catch(error){return accessFailure(error);}
 };
}
