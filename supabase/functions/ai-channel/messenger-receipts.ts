import type {Binding} from './protocol.ts';

export type MessengerReceipt = {
 channel:'facebook_1'|'facebook_2';account_id:string;peer:string;
 receipt_kind:'delivery'|'read';event_time:string;provider_ids?:string[];
};
type Obj=Record<string,unknown>;
const obj=(v:unknown):Obj=>v&&typeof v==='object'&&!Array.isArray(v)?v as Obj:{};
const arr=(v:unknown):unknown[]=>Array.isArray(v)?v:[];
const str=(v:unknown)=>typeof v==='string'?v:'';
const id=(v:unknown):v is string=>typeof v==='string'&&v.length>0&&v.length<=500&&!/[\u0000-\u001f\u007f]/.test(v)&&v.trim()===v;
/** Called only after the existing raw-body Meta HMAC check.
 * Sender is the customer PSID; both entry and recipient must name the bound Page.
 * A read/delivery watermark is evidence only for earlier, provider-accepted messages.
 */
export function parseMessengerReceipts(body:unknown,bindings:Binding[],now=Date.now()):MessengerReceipt[]{
 const root=obj(body),out:MessengerReceipt[]=[];
 if(root.object!=='page')return out;
 for(const ev of arr(root.entry).slice(0,50)){
  const entry=obj(ev),account=str(entry.id);
  const binding=bindings.find(b=>(b.channel==='facebook_1'||b.channel==='facebook_2')&&b.account_id===account);
  if(!binding||!/^\d{5,30}$/.test(account))continue;
  for(const mv of arr(entry.messaging).slice(0,100)){
   const m=obj(mv),peer=str(obj(m.sender).id);
   if(str(obj(m.recipient).id)!==account||!/^\d{5,30}$/.test(peer)||m.message!==undefined)continue;
   const delivery=obj(m.delivery),read=obj(m.read);
   const kind=m.delivery!==undefined&&m.read===undefined?'delivery':m.read!==undefined&&m.delivery===undefined?'read':null;
   if(!kind)continue;
   const detail=kind==='delivery'?delivery:read,stamp=detail.watermark;
   if(typeof stamp!=='number'||!Number.isSafeInteger(stamp)||stamp<946684800000||stamp>now+300_000)continue;
   let providerIds:string[]|undefined;
   if(kind==='delivery'&&detail.mids!==undefined){
    if(!Array.isArray(detail.mids)||detail.mids.length<1||detail.mids.length>100||!detail.mids.every(id))continue;
    providerIds=[...new Set(detail.mids as string[])];
   }
   if(kind==='read'&&detail.mids!==undefined)continue;
   out.push({channel:binding.channel as MessengerReceipt['channel'],account_id:account,peer,receipt_kind:kind,event_time:new Date(stamp).toISOString(),...(providerIds?{provider_ids:providerIds}:{})});
  }
 }
 return out;
}


