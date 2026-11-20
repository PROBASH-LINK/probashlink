export type Channel = 'whatsapp'|'facebook_1'|'facebook_2'|'ultramsg';
export type Binding = {channel:Channel;account_id:string;enabled:boolean;verified_at:string;webhook_verified_at:string|null};
export type Incoming = {channel:Channel;account_id:string;event_id:string;peer:string;name:string;text:string;event_time:string;message_type?:string;media?:Record<string,string|boolean>;routing?:{replyTo?:string;source?:string;click?:string;uncertain?:boolean}};
export type Receipt = {channel:'whatsapp';account_id:string;provider_id:string;peer:string;status:'sent'|'delivered'|'read'|'failed';event_time:string;job_id?:string;error_code?:string};
type Obj=Record<string,unknown>;
const obj=(v:unknown):Obj=>v&&typeof v==='object'&&!Array.isArray(v)?v as Obj:{};
const arr=(v:unknown):unknown[]=>Array.isArray(v)?v:[];
const str=(v:unknown)=>typeof v==='string'?v:'';
// Only provider fields on a signature-verified, account-bound message enter routing.
function whatsappRoutingContext(message: Obj): Incoming['routing'] {
  const routing: NonNullable<Incoming['routing']> = {};
  const context = obj(message.context);
  const referral = obj(message.referral);
  const providerId = (v: unknown) => typeof v === 'string' && /^[A-Za-z0-9+/=._:-]{1,500}$/.test(v);
  if ('context' in message) {
    if (providerId(context.id)) routing.replyTo = str(context.id);
    if (!routing.replyTo || context.forwarded || context.frequently_forwarded) routing.uncertain = true;
  }
  if ('referral' in message) {
    if (referral.source_type === 'ad' && providerId(referral.source_id)) routing.source = str(referral.source_id);
    else routing.uncertain = true;
    if ('ctwa_clid' in referral) {
      if (providerId(referral.ctwa_clid)) routing.click = str(referral.ctwa_clid);
      else routing.uncertain = true;
    }
  }
  return Object.keys(routing).length ? routing : undefined;
}
export function parseMeta(body:unknown,bindings:Binding[],now=Date.now()):Incoming[]{
  const root=obj(body),out:Incoming[]=[];
  const push=(channel:Channel,account:string,event:string,peer:string,name:string,text:string,time:number)=>{
    if(!event||event.length>500||!/^\d{5,30}$/.test(peer)||!text.trim()||text.length>4000||!Number.isFinite(time)||time>now+300_000||time<946684800000)return;
    out.push({channel,account_id:account,event_id:event,peer,name:name.slice(0,160),text:text.trim(),event_time:new Date(time).toISOString()});
  };
  for(const entryValue of arr(root.entry).slice(0,50)){
    const entry=obj(entryValue);
    if(root.object==='whatsapp_business_account')for(const cv of arr(entry.changes).slice(0,100)){
      const change=obj(cv),v=obj(change.value),account=str(obj(v.metadata).phone_number_id);
      if(change.field!=='messages'||!bindings.some(b=>b.channel==='whatsapp'&&b.account_id===account))continue;
      for(const mv of arr(v.messages).slice(0,100)){
        const m=obj(mv),type=str(m.type);if(!['text','image','document','audio','video','sticker','location','contacts','interactive','button'].includes(type))continue;
        if(account==='1316430438228100'&&type==='interactive'&&obj(m.interactive).type==='call_permission_reply')continue;
        const peer=str(m.from),contact=arr(v.contacts).map(obj).find(c=>c.wa_id===peer),media=obj(m[type]);
        const content=type==='text'?str(obj(m.text).body):str(media.caption)||str(media.text)||str(obj(media.button_reply).title)||str(obj(media.list_reply).title)||`[${type}]`;
        const before=out.length;push('whatsapp',account,str(m.id),peer,str(obj(contact?.profile).name),content,Number(m.timestamp)*1000);
        if(out.length>before){
          out[out.length-1].message_type=type;
          const routing = whatsappRoutingContext(m);
          if (routing) out[out.length-1].routing = routing;
          const details:Record<string,string|boolean>=Object.fromEntries(['id','mime_type','sha256','filename'].flatMap(k=>typeof media[k]==='string'?[[k,(media[k] as string).slice(0,250)]]:[]));
          if(type==='audio'&&typeof media.voice==='boolean')details.voice=media.voice;
          if(type==='location'&&typeof media.latitude==='number'&&typeof media.longitude==='number'&&Number.isFinite(media.latitude)&&Number.isFinite(media.longitude)&&Math.abs(media.latitude)<=90&&Math.abs(media.longitude)<=180){
            details.latitude=String(media.latitude);details.longitude=String(media.longitude);details.name=str(media.name).slice(0,200);details.address=str(media.address).slice(0,300);
          }
          out[out.length-1].media=details;
        }
      }
    }
    if(root.object==='page'){
      const account=str(entry.id),binding=bindings.find(b=>b.channel.startsWith('facebook_')&&b.account_id===account);if(!binding)continue;
      for(const ev of arr(entry.messaging).slice(0,100)){
        const e=obj(ev),m=obj(e.message);if(m.is_echo||str(obj(e.recipient).id)!==account)continue;
        if(str(m.text).trim()){push(binding.channel,account,str(m.mid),str(obj(e.sender).id),'Messenger contact',str(m.text),Number(e.timestamp));continue;}
        const attachments=arr(m.attachments);if(attachments.length!==1)continue;
        const a=obj(attachments[0]),url=str(obj(a.payload).url);if(a.type!=='audio'||url.length>4096)continue;
        try{const u=new URL(url);if(u.protocol!=='https:'||u.username||u.password||u.port||!(u.hostname==='lookaside.fbsbx.com'||u.hostname==='cdn.fbsbx.com'||u.hostname.endsWith('.fbcdn.net')))continue;}catch{continue;}
        const before=out.length;push(binding.channel,account,str(m.mid),str(obj(e.sender).id),'Messenger contact','[audio]',Number(e.timestamp));
        if(out.length>before){out[out.length-1].message_type='audio';out[out.length-1].media={url,source:'messenger'};}
      }
    }
  }
  return out.slice(0,100);
}
// Only signed, account-bound receipts reach the database. Keep numeric error
// codes, never provider error text (which may contain personal data or secrets).
export function parseReceipts(body:unknown,bindings:Binding[],now=Date.now()):Receipt[]{
  const root=obj(body),out:Receipt[]=[];
  if(root.object!=='whatsapp_business_account')return out;
  const accounts=new Set(bindings.filter(b=>b.channel==='whatsapp').map(b=>b.account_id));
  // The webhook already bounds the signed body. Never acknowledge only a prefix of
  // the official number's receipts. Keep the previous budgets for other senders.
  let otherReceiptCount=0;
  for(const [entryIndex,rawEntry] of arr(root.entry).entries()){
    const entry=obj(rawEntry);
    for(const [changeIndex,rawChange] of arr(entry.changes).entries()){
      const change=obj(rawChange),value=obj(change.value),account=str(obj(value.metadata).phone_number_id);
      if(change.field!=='messages'||!accounts.has(account))continue;
      const official=entry.id==='1388377416316756' && account==='1316430438228100' && value.messaging_product==='whatsapp';
      const inSharedChange=entryIndex<50 && changeIndex<100;
      for(const [statusIndex,rawStatus] of arr(value.statuses).entries()){
        const inSharedWindow=inSharedChange && statusIndex<100 && otherReceiptCount<100;
        if(!official && !inSharedWindow)break;
        const s=obj(rawStatus),id=str(s.id),peer=str(s.recipient_id),status=str(s.status),time=Number(s.timestamp)*1000;
        if(!id||id.length>500||!/^\d{5,30}$/.test(peer)||!['sent','delivered','read','failed'].includes(status)||!Number.isFinite(time)||time<=0||time>now+300_000)continue;
        if(!official)otherReceiptCount++;
        const callback=str(s.biz_opaque_callback_data),code=obj(arr(s.errors)[0]).code;
        out.push({channel:'whatsapp',account_id:account,provider_id:id,peer,status:status as Receipt['status'],event_time:new Date(time).toISOString(),
          ...(/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(callback)?{job_id:callback}:{}),
          ...(status==='failed'&&typeof code==='number'&&Number.isSafeInteger(code)&&code>=0&&code<=2147483647?{error_code:`META_ERROR_${code}`}:{})});
      }
    }
  }
  return out;
}

export function whatsappReply(job:{id:string;peer:string;event_id?:string},text:string){
  return {messaging_product:'whatsapp',recipient_type:'individual',to:job.peer,type:'text',text:{body:text},
    biz_opaque_callback_data:job.id,
    ...(job.event_id?.startsWith('wamid.')?{context:{message_id:job.event_id}}:{})};
}
export async function validSignature(raw:Uint8Array,header:string|null,secret:string){
  if(!secret||!header||!/^sha256=[a-f0-9]{64}$/.test(header))return false;
  const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['verify']);
  const bytes=Uint8Array.from(header.slice(7).match(/../g)!,x=>parseInt(x,16));
  return crypto.subtle.verify('HMAC',key,bytes,new Uint8Array(raw));
}
export async function equalToken(actual:string,expected:string){
  if(expected.length<16)return false;
  const a=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(actual))),b=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(expected)));
  let diff=0;for(let i=0;i<a.length;i++)diff|=a[i]^b[i];return diff===0;
}

export type CommentEvent={channel:Channel;account_id:string;comment_id:string;post_id:string;peer:string;text:string;event_time:string};
export function parseComments(body:unknown,bindings:Binding[],now=Date.now()):CommentEvent[]{
  const root=obj(body),out:CommentEvent[]=[];if(root.object!=='page')return out;
  for(const ev of arr(root.entry).slice(0,50)){
    const e=obj(ev),page=str(e.id),binding=bindings.find(b=>b.channel.startsWith('facebook_')&&b.account_id===page);if(!binding)continue;
    for(const cv of arr(e.changes).slice(0,100)){
      const ch=obj(cv),v=obj(ch.value),comment=str(v.comment_id),post=str(v.post_id),peer=str(obj(v.from).id),text=str(v.message).trim(),time=Number(v.created_time)*1000;
      // Only new, top-level comments on this Page's own posts. Ignore edits,
      // deletions, Page echoes and replies to avoid public bot conversations.
      if(ch.field!=='feed'||v.item!=='comment'||v.verb!=='add'||v.parent_id!==post||!post.startsWith(page+'_')||!/^\d+_\d+$/.test(post)||!/^\d+_\d+$/.test(comment)||!/^\d{5,30}$/.test(peer)||bindings.some(b=>b.account_id===peer)||!text||text.length>4000||!Number.isFinite(time)||time<now-23*3600000||time>now+300000)continue;
      out.push({channel:binding.channel,account_id:page,comment_id:comment,post_id:post,peer,text,event_time:new Date(time).toISOString()});
    }
  }
  return out.slice(0,100);
}

// Graph can omit `from` for privacy even when the signed feed event includes it.
// The exact comment and unchanged text must still match; reject a conflicting
// author whenever Graph supplies one. Identity came from the signed webhook.
export function matchesStoredComment(current:{id?:string;message?:string;from?:{id?:string};is_hidden?:boolean},job:{comment_id:string;peer:string;content:string}){
  return current.id===job.comment_id && current.message?.trim()===job.content
    && current.is_hidden===false && (!current.from?.id || current.from.id===job.peer);
}


export function metaAppSecret(c:Record<string,string>,channel:string){return channel==='whatsapp'?(c.wa_app_secret||c.meta_app_secret||''):channel.startsWith('facebook_')?(c.meta_app_secret||''):'';}
export function legacyWhatsAppEnvelope(body:unknown,c:Record<string,string>){const root=obj(body),entries=arr(root.entry);return root.object==='whatsapp_business_account'&&Boolean(c.wa_previous_business_account_id)&&entries.length>0&&entries.every(e=>obj(e).id===c.wa_previous_business_account_id);}
export function metaWebhookSecret(body:unknown,c:Record<string,string>){const object=obj(body).object;return legacyWhatsAppEnvelope(body,c)?c.meta_app_secret||'':object==='whatsapp_business_account'?metaAppSecret(c,'whatsapp'):object==='page'?metaAppSecret(c,'facebook_1'):'';}


/** Parse separately: a reaction must never enter the AI/lead inbound queue. */
export function parseReactions(body:unknown,bindings:Binding[],now=Date.now()){
 const root=obj(body),out:Record<string,string>[]=[];
 if(root.object!=='whatsapp_business_account')return out;
 for(const ev of arr(root.entry).slice(0,50))for(const cv of arr(obj(ev).changes).slice(0,100)){
  const change=obj(cv),value=obj(change.value),account=str(obj(value.metadata).phone_number_id);
  if(change.field!=='messages'||!bindings.some(b=>b.channel==='whatsapp'&&b.account_id===account))continue;
  for(const mv of arr(value.messages).slice(0,100)){
   const m=obj(mv),reaction=obj(m.reaction),peer=str(m.from),id=str(m.id),target=str(reaction.message_id),emoji=str(reaction.emoji),time=Number(m.timestamp)*1000;
   if(m.type!=='reaction'||!id||id.length>500||!target.startsWith('wamid.')||target.length>500||!/^\d{5,30}$/.test(peer)||emoji.length>64||!Number.isFinite(time)||time>now+300000||time<now-30*86400000)continue;
   out.push({account_id:account,peer,event_id:id,target_wamid:target,emoji,event_time:new Date(time).toISOString()});
  }
 }
 return out.slice(0,100);
}




