import { inboxDeliveryLabel, inquiryTimeZone } from '@/lib/lead-routing/inbox-work';
import {Paperclip} from 'lucide-react';
import styles from './messenger.module.css';

const dhakaDisplay = new Intl.DateTimeFormat('bn-BD', {
  timeZone: inquiryTimeZone, dateStyle: 'medium', timeStyle: 'short',
});

export function dhakaTime(value: string) {
  return dhakaDisplay.format(new Date(value));
}

export type HandoverDetail = {
 state:'ai'|'awaiting_staff'|'staff_active'; reason:string|null; language:string|null; country:string|null;
 work:string|null; requestedAgency:string|null; summary:string|null; updatedAt:string|null;
};
export type InboxMessage = {
 provider_event:string; occurred_at:string; body:string; kind:string;
 source?:'customer'|'ai'|'staff'|'system'; channel?:string; direction?:'inbound'|'outbound';
 delivery_status?:string|null; delivery_at?:string|null;
};

const deliveryLabels:Record<string,string>={
 queued:'সারিতে',draft:'খসড়া',sending:'পাঠানো হচ্ছে',accepted:'API গ্রহণ করেছে',sent:'পাঠানো হয়েছে',
 delivered:'পৌঁছেছে',read:'দেখেছেন',failed:'পাঠানো ব্যর্থ',review:'পাঠানোর ফল যাচাই প্রয়োজন',published:'ওয়েবসাইটে প্রকাশিত',
};
const channelLabels:Record<string,string>={website:'ওয়েবসাইট',whatsapp:'WhatsApp',messenger:'Messenger',lead_ads:'Facebook Lead Ads'};
export function channelName(channel?: string) {
 return channel && (channelLabels[channel] ?? channel);
}
const actors={customer:'গ্রাহক',staff:'স্টাফ',ai:'AI',system:'সিস্টেম'};
function legacySource(kind:string){
 if(kind==='assistant')return 'ai';
 if(['linked_whatsapp_reply','linked_whatsapp_draft','staff_reply','staff_draft'].includes(kind))return 'staff';
 if(['text','image','document','audio','video','sticker','location','contact','button','interactive'].includes(kind))return 'customer';
 return null;
}
export function ConversationHistory({messages,mediaUrl}:{messages:InboxMessage[];mediaUrl?:(event:string)=>string}){
 return <section aria-label="কথোপকথনের ইতিহাস" className="space-y-2">
   <h3 className="font-semibold">কথোপকথনের ইতিহাস</h3>
   {!messages.length&&<p>এই পাতায় কোনো বার্তা নেই।</p>}
   <div className={styles.messageList}>{messages.slice().reverse().map(m=>{
     const source=m.source||legacySource(m.kind);
     const channel=m.channel || (m.kind.startsWith('linked_whatsapp_')?'whatsapp':'');
     const delivery=m.delivery_status ? deliveryLabels[m.delivery_status] ?? m.delivery_status : undefined;
     const status = m.direction === 'outbound' && channel ? inboxDeliveryLabel(channel, m.delivery_status ?? null, m.delivery_at ?? null) : delivery;
     const media=mediaUrl && ['document','image','audio','video','sticker'].includes(m.kind);
     const side = source === 'system' ? 'system' : (m.direction ?? (source === 'staff' || source === 'ai' ? 'outbound' : 'inbound'));
     return <article className={styles.message} data-side={side} key={m.provider_event}>
       <p className={styles.messageMeta}><strong>{source?actors[source]:'বার্তা'}</strong>{channel&&' · '+(channelLabels[channel]||channel)}
         {m.direction&&' · '+(m.direction==='inbound'?'প্রাপ্ত':'বহির্গামী')} · <time dateTime={m.occurred_at}>{dhakaTime(m.occurred_at)}</time></p>
       <p className={styles.messageBody}>{media&&mediaUrl?<a className={styles.attachment} href={mediaUrl(m.provider_event)} target="_blank" rel="noopener noreferrer"><Paperclip size={17} aria-hidden="true"/><span>{m.body.trim() || 'সংযুক্তি খুলুন'}</span></a>:m.body}</p>
       {status&&<p className={styles.messageMeta}>{status}{m.delivery_at&&<> · <time dateTime={m.delivery_at}>{dhakaTime(m.delivery_at)}</time></>}</p>}
     </article>;
   })}</div>
 </section>;
}
export function HandoverCard({detail,onTakeover,busy=false}:{detail:HandoverDetail;onTakeover?:()=>void;busy?:boolean}){
 const labels={ai:'AI পরিচালনায়',awaiting_staff:'স্টাফের অপেক্ষায়',staff_active:'স্টাফ পরিচালনা করছেন'};
 const context=[detail.language==='bn'?'বাংলা':detail.language==='en'?'English':null,detail.country,detail.work,detail.requestedAgency].filter(Boolean);
 return <section aria-label="কথোপকথনের দায়িত্ব" className="space-y-2 rounded border p-3">
   <h3 className="font-semibold">কথোপকথনের দায়িত্ব · {labels[detail.state]}</h3>
   {detail.reason&&<p>হস্তান্তরের কারণ · {detail.reason.replaceAll('_',' ')}</p>}
   {context.length>0&&<p>{context.join(' · ')}</p>}
   {detail.summary&&<p className="whitespace-pre-wrap break-words">সারাংশ · {detail.summary}</p>}
   {detail.updatedAt&&<time className="text-sm" dateTime={detail.updatedAt}>{dhakaTime(detail.updatedAt)}</time>}
   {onTakeover&&detail.state!=='staff_active'&&<div><button className="rounded border px-3 py-1" disabled={busy} type="button" onClick={onTakeover}>কথোপকথনের দায়িত্ব নিন</button></div>}
 </section>;
}
