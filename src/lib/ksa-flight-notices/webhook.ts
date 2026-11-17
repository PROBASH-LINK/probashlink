import 'server-only';
import {FLIGHT_PHONE,FLIGHT_WABA,ID,WAID,templates} from './model';
import {validMetaSignature} from '@/lib/security/secrets';
import {AccessError} from '@/lib/security/access';

type Store={rpc:(name:string,input:Record<string,unknown>)=>PromiseLike<{data:unknown;error:unknown}>};
const obj=(v:unknown):Record<string,unknown>=>v!==null&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:{};
const array=(v:unknown):unknown[]=>Array.isArray(v)?v:[];
const boundPhone=(v:unknown):string|null=>typeof v==='string'&&/^[1-9]\d{7,14}$/.test(v)?'+'+v:null;

/** Accepts the ORIGINAL Meta envelope. Receipt prose, button titles alone, transformed
 * relays and delivery/read events can never mark a passenger received. */
export async function flightWebhook(raw:Uint8Array,signature:string|null,secret:string|undefined,store:Store){
  if(!validMetaSignature(raw,signature,secret))throw new AccessError(401,'INVALID_WEBHOOK_SIGNATURE');
  let envelope:Record<string,unknown>;
  try{envelope=obj(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw)));}catch{throw new AccessError(400,'INVALID_EVENT');}
  let handled=0,other=0;
  if(envelope.object!=='whatsapp_business_account')return {handled,other:1};
  for(const item of array(envelope.entry)){
    const entry=obj(item);
    if(entry.id!==FLIGHT_WABA){other++;continue;}
    for(const item of array(entry.changes)){
      const change=obj(item),value=obj(change.value);
      if(change.field!=='messages'||value.messaging_product!=='whatsapp'||obj(value.metadata).phone_number_id!==FLIGHT_PHONE){other++;continue;}
      for(const item of array(value.statuses)){
        const status=obj(item),opaque=typeof status.biz_opaque_callback_data==='string'?status.biz_opaque_callback_data:'';
        if(typeof status.id!=='string'||!WAID.test(status.id)||typeof status.status!=='string'||!['sent','delivered','read','failed'].includes(status.status)||!boundPhone(status.recipient_id)){other++;continue;}
        const known=opaque.startsWith('ksa-flight:')&&ID.test(opaque.slice('ksa-flight:'.length));
        if(opaque&&!known){other++;continue;}
        if(status.status==='sent'){if(known)handled++;else other++;continue;}
        const r=await store.rpc('alislah_ksa_notice_delivery',{p_provider_id:status.id,p_status:status.status});
        if(r.error)throw new AccessError(503,'FLIGHT_STATUS_UNAVAILABLE');
        if(r.data===true)handled++;
        else if(known)throw new AccessError(503,'FLIGHT_STATUS_AWAITING_PROVIDER_BINDING');
        else other++;
      }
      for(const item of array(value.messages)){
        const message=obj(item),button=obj(message.button),from=boundPhone(message.from),context=obj(message.context);
        const payload=typeof button.payload==='string'?button.payload:'';
        if(message.type!=='button'||!payload.startsWith('ksa-received:')){other++;continue;}
        const token=payload.slice('ksa-received:'.length);
        if(!ID.test(token)||button.text!==templates.arrival.button||!from||typeof message.id!=='string'||!WAID.test(message.id)||typeof context.id!=='string'||!WAID.test(context.id)){other++;continue;}
        const result=await store.rpc('alislah_ksa_arrival_reply',{p_token:token,p_from:from,p_provider_id:message.id,p_received:true,p_context_provider_id:context.id});
        if(result.error)throw new AccessError(503,'FLIGHT_RECEIPT_UNAVAILABLE');
        // Expired/reassigned tokens are consumed as obsolete. The DB verifies sender,
        // assignment, context wamid, version and repeat-event identity before changing state.
        if(obj(result.data).ok===true)handled++;else other++;
      }
      if(!array(value.messages).length&&!array(value.statuses).length)other++;
    }
  }
  return {handled,other};
}
