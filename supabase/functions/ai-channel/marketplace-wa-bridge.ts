import { contactDigest, recordSignedEvent } from '../marketplace-channel/signed-event.ts';
import { parseMeta,parseReactions,type Binding } from './protocol.ts';
import { holdUnresolvedWhatsAppIdentities,validateBoundEnvelope } from './inbound-dispatch.ts';

const account='1316430438228100';
const business='1388377416316756';
type Value=Record<string,unknown>;
const object=(v:unknown):Value=>v && typeof v==='object' && !Array.isArray(v)?v as Value:{};
type Rpc=(name:string,args:Value)=>Promise<unknown>;

/** Only the signed webhook calls this after account-specific operational messages were processed.
 * Old peers feed the original handler. New peers are consumed only after an atomic routing decision. */
export async function partitionMarketplaceWhatsApp(input:unknown,bindings:Binding[],rpc:Rpc) {
 if(!validateBoundEnvelope(input,'broker-v1'))return {body:input,central:false};
 if(!bindings.some(b=>b.channel==='whatsapp'&&b.account_id===account&&b.enabled&&b.verified_at&&b.webhook_verified_at))throw Error('CHANNEL_NOT_READY');
 const hold=async(args:Value)=>{
  await recordSignedEvent(rpc,'whatsapp','identity_hold',args);
  return true;
 };
 const clean=object(await holdUnresolvedWhatsAppIdentities(input,hold));
 const entries=[];let central=false;
 for(const rawEntry of clean.entry as unknown[]){
  const entry=object(rawEntry);
  if(entry.id!==business||!Array.isArray(entry.changes)){entries.push(rawEntry);continue;}
  const changes=[];
  for(const rawChange of entry.changes){
   const change=object(rawChange),value=object(change.value);
   if(change.field!=='messages'||object(value.metadata).phone_number_id!==account||!Array.isArray(value.messages)){changes.push(rawChange);continue;}
   const kept=[];
   for(const rawMessage of value.messages){
    const m=object(rawMessage);
    if(m.type==='interactive'&&object(m.interactive).type==='call_permission_reply'){kept.push(rawMessage);continue;}
    const one={...clean,entry:[{...entry,changes:[{...change,value:{...value,messages:[rawMessage]}}]}]};
    const normalized=parseMeta(one,bindings)[0];
    const reaction=m.type==='reaction'?parseReactions(one,bindings)[0]:null;
    const event=normalized || (reaction?{peer:reaction.peer,event_id:reaction.event_id,event_time:reaction.event_time,text:reaction.emoji||'[reaction removed]',message_type:'reaction',routing:{replyTo:reaction.target_wamid},media:undefined}:null);
    if(!event){
     if(typeof m.id!=='string'||!m.id||await hold({p_business:business,p_account:account,p_event:m.id,p_kind:'message',p_payload:{reason:'unparsed_provider_message',event:{id:m.id,type:m.type,timestamp:m.timestamp}}})!==true)throw Error('UNRESOLVED_PROVIDER_MESSAGE');
     continue;
    }
    const proof=/PL-CONNECT/i.test(event.text);
    const token=proof && event.message_type==='text' && !event.routing ? /^PL-CONNECT ([a-f0-9]{64})$/.exec(event.text.trim())?.[1]:null;
    const result=await recordSignedEvent(rpc,'whatsapp','message',{
      p_account:account,p_event:event.event_id,p_recipient:event.peer,p_at:event.event_time,
      p_content:proof?{type:'contact_request',text:'[Contact proof withheld]'}:
        {text:event.text,type:event.message_type||'text',...(event.routing?{routing:event.routing}:{}),...(event.media?{media:event.media}:{})},
      ...(proof?{proof_digest:await contactDigest(token||'')}:
        reaction?{reaction_emoji:reaction.emoji}:{legacy_name:normalized?.name||''}),
    });
    // The SQL transaction records legacy traffic in its original CRM lane too.
    // Keep other operational messages in this envelope for their native handlers.
    if(result!=='legacy_saved')central=true;
   }
   changes.push({...change,value:{...value,messages:kept}});
  }
  entries.push({...entry,changes});
 }
 return {body:{...clean,entry:entries},central};
}
