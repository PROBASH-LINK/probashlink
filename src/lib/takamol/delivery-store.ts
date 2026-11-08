import 'server-only';
import {takamolInboxSnapshot} from './inbox-snapshot';
import type {TakamolDeliveryPorts} from './delivery';
/** The resolver supplies a real outbox ID. SQL independently checks its current
 * recipient and canonical key; a UI cannot select a phone or manufacture a send. */
export function takamolDeliveryLedger(store:{rpc:(name:string,args:Record<string,unknown>)=>PromiseLike<{data:unknown;error:unknown}>},noticeId:string):Pick<TakamolDeliveryPorts,'begin'|'finish'>{
 if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(noticeId))throw Error('INVALID_NOTICE_ID');
 return {
  async begin(key,payloadHash,payloadText){
   const phone=key.split(':').at(-1);
   if(!payloadText)throw Error('DELIVERY_SNAPSHOT_REQUIRED');
   const display=takamolInboxSnapshot(JSON.parse(payloadText));
   const result=await store.rpc('app_takamol_delivery_begin_snapshot',{p_notice:noticeId,p_phone:phone,p_key:key,p_hash:payloadHash,p_payload:payloadText,p_display:display});
   if(result.error||typeof result.data!=='boolean')throw Error('DELIVERY_BEGIN_UNCONFIRMED');
   return result.data;
  },
  async finish(key,state,providerId){
   const result=await store.rpc('app_takamol_delivery_finish',{p_key:key,p_state:state,p_provider:providerId});
   if(result.error||typeof result.data!=='boolean')throw Error('DELIVERY_FINISH_UNCONFIRMED');
   return result.data;
  },
 };
}
