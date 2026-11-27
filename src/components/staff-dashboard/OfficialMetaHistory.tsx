'use client';

import {Fragment,useEffect,useRef,useState} from 'react';
import {ArrowLeft,Check,CheckCheck,Clock,LayoutTemplate,LoaderCircle,MailCheck,MessageCircle,MessageSquarePlus,MessagesSquare,Paperclip,SendHorizontal,TriangleAlert} from 'lucide-react';
import type {CompanyId} from '@/lib/companies/catalog';
import {createClient} from '@/utils/supabase/client';
import {bindRefreshVisibility,createRefreshScheduler} from '@/lib/live-chat/refresh-scheduler';
import styles from './customer-chat.module.css';
import {attachmentLabel,channelName,deliveryLabel,mockTag} from './chat-copy';
import ComposerAttachments,{AttachmentView,DraftPreview,type ComposerDraft} from './ComposerAttachments';
import {X} from 'lucide-react';

type CatalogItem = { id:string; label:string; kind:string };
const mockEndpoint='/api/customer-chat/mahmuda/mock';
const pendingStates=new Set(['queued','sending','uncertain','failed']);
// Presentation only: a topic stored as a JSON array ("[\"SAUDI\",\"DRIVE\"]") reads as "Saudi · Drive".
const topicLabel=(topic:string|null)=>{
  if(!topic)return topic;
  try{
    const parsed=JSON.parse(topic);
    if(Array.isArray(parsed))return parsed.filter(part=>typeof part==='string').map(part=>part.charAt(0)+part.slice(1).toLowerCase()).join(' · ');
  }catch{}
  return topic;
};
// Presentation-only map from the existing delivery_status strings to a tick/label tone.
const statusTone=(status:string)=>['failed','uncertain'].includes(status)?'failed':['queued','sending'].includes(status)?'pending'
  :status==='read'?'read':status==='delivered'?'delivered':status==='sent'?'sent':'other';
const dayKey=(iso:string,locale:string)=>new Date(iso).toLocaleDateString(locale,{timeZone:'Asia/Dhaka',day:'numeric',month:'long',year:'numeric'});

type Row = {
  id:string; thread:string; inquiry:string; channel:string; topic:string|null;
  body:string|null; attachment_type:string|null; received_at:string; direction:string; delivery_status:string|null;
  meta?:{mime?:string|null;size?:number|null;name?:string|null;duration?:number|null;caption?:string|null;location?:{latitude:number|string;longitude:number|string;name?:string|null}|null}|null;
};

export default function OfficialMetaHistory({company,channel,language,mock=false,staffName,replyEnabled=mock}:{
  company:CompanyId; channel:'whatsapp'|'messenger'|'all'; language:'bn'|'en'; mock?:boolean; staffName?:string; replyEnabled?:boolean
}){
  const [result,setResult]=useState<{company:CompanyId; rows:Row[]; loadedAt:number}|null>(null);
  const [readIds,setReadIds]=useState<Set<string>>(()=>new Set());
  const [failed,setFailed]=useState(false);
  const [selection,setSelection]=useState('');
  const [draft,setDraft]=useState({thread:'',body:'',key:''});
  const [attachment,setAttachment]=useState<ComposerDraft|null>(null); // image/PDF/voice/location waiting in the composer
  const [lightbox,setLightbox]=useState('');
  const messagesRef=useRef<HTMLOListElement>(null);
  const lastMessageId=useRef('');
  const [catalog,setCatalog]=useState<{thread:string; items:CatalogItem[]}|null>(null);
  const [item,setItem]=useState({thread:'',id:'',key:''});
  const [pendingOnly,setPendingOnly]=useState(false);
  const [sendState,setSendState]=useState({busy:false,error:false});
  const [mobileView,setMobileView]=useState<'list'|'thread'>('list'); // UI only: mobile list/thread toggle
  const t=(bn:string,en:string)=>language==='bn'?bn:en;

  useEffect(()=>{
    let active=true;
    let cleanUp:(()=>void)|undefined;
    const refresh=async()=>{
      try{
        const response=mock?await fetch(mockEndpoint,{cache:'no-store'}):null;
        const {data,error}=response
          ? {data:response.ok?await response.json():null,error:!response.ok}
          : await (await createClient()).rpc('official_meta_staff_messages',{p_agency:company});

        if(!active)return;
        setFailed(Boolean(error));
        setResult(error?null:{company,rows:(data??[]) as Row[],loadedAt:Date.now()});
      }catch{
        if(active){setFailed(true);setResult(null);}
      }
    };
    const scheduler=createRefreshScheduler(refresh,{visible:()=>document.visibilityState==='visible',fallbackMs:15000,realtimeMs:30000});
    const unbind=bindRefreshVisibility(scheduler);
    scheduler.setRealtime(false);
    scheduler.request();
    if(mock){
      const feed=new EventSource(mockEndpoint+'?action=events');
      feed.addEventListener('revision',()=>scheduler.request());
      feed.onopen=()=>{scheduler.setRealtime(true);scheduler.request();};
      feed.onerror=()=>scheduler.setRealtime(false);
      return ()=>{active=false;unbind();feed.close();};
    }
    void createClient().then(client=>{
      if(!active)return;
      const feed=client.channel('official-meta:'+crypto.randomUUID()).on('postgres_changes',{
        event:'*',schema:'public',table:'official_meta_revision',filter:'agency=eq.'+company,
      },()=>scheduler.request()).subscribe(status=>scheduler.setRealtime(status==='SUBSCRIBED'));
      const {data}=client.auth.onAuthStateChange(event=>{
        if(event==='SIGNED_OUT'||event==='SIGNED_IN')setResult(null);
        scheduler.request();
      });
      cleanUp=()=>{data.subscription.unsubscribe();void client.removeChannel(feed);};
    }).catch(()=>{});
    return ()=>{active=false;unbind();cleanUp?.();};
  },[company,mock]);

  const rows=result?.company===company ? result.rows.filter(row=>channel==='all'||row.channel===channel) : [];
  const threads=Array.from(new Map([...rows].reverse().map(row=>[row.thread,row])).values()).reverse();
  const thread=threads.find(row=>row.thread===selection)??threads[0];
  const threadId=thread?.thread;
  useEffect(()=>{
    if(!threadId||mock||!replyEnabled)return;
    let active=true;
    void createClient().then(client=>client.rpc('official_meta_staff_catalog',{p_agency:company,p_thread:threadId}))
      .then(({data,error})=>{if(active)setCatalog({thread:threadId,items:error?[]:(data??[]) as CatalogItem[]});})
      .catch(()=>{if(active)setCatalog(null);});
    return ()=>{active=false;};
  },[company,threadId,mock,replyEnabled]);
  const selectedItem=catalog?.thread===threadId&&item.thread===threadId
    ? catalog?.items.find(entry=>entry.id===item.id) : undefined;
  useEffect(()=>{
    const list=messagesRef.current;
    const newest=rows.find(row=>row.thread===threadId)?.id??'';
    if(!list||!newest||lastMessageId.current===newest)return;
    lastMessageId.current=newest;
    list.scrollTop=list.scrollHeight;
  },[rows,threadId,mobileView]);
  if(failed)return <p className={styles.status} role="status">{t('ইনবক্স লোড করা যায়নি','Could not load the inbox')}</p>;
  if(!result)return <p className={styles.status} role="status">{t('লোড হচ্ছে…','Loading…')}</p>;
  if(!thread)return <p className={styles.status}>{t('আপনার কাছে বরাদ্দ কোনো কথোপকথন নেই','No conversations assigned to you')}</p>;

  const history=rows.filter(row=>row.thread===thread.thread);
  const pending=history.filter(row=>pendingStates.has(row.delivery_status??''));
  const shown=pendingOnly?pending:history;

  const ThreadIcon=thread.channel==='messenger'?MessagesSquare:MessageCircle;
  return <div className={styles.inbox} data-view={mobileView}>
    <aside className={styles.list} aria-label={t('কথোপকথন','Conversation')}>
      <div className={styles.listHead}>
        <h3 className={styles.srOnly}>{t('কথোপকথন','Conversation')}</h3>
        <label className={styles.chip} data-on={pendingOnly} title={t('পাঠানোর সারি ও ত্রুটি','Queue and send issues')}>
          <input type="checkbox" checked={pendingOnly} onChange={event=>setPendingOnly(event.target.checked)}/>
          <Clock size={14} aria-hidden="true"/><span className={styles.srOnly}>{t('পাঠানোর সারি ও ত্রুটি','Queue and send issues')}</span><b>{pending.length}</b>
        </label>
        {mock&&<span role="status" className={styles.unreadCount} title={t('অপঠিত','Unread')}>
          <span className={styles.srOnly}>{t('অপঠিত','Unread')}</span><i className={styles.unreadDot} aria-hidden="true"/>{rows.filter(row=>row.direction==='inbound'&&!readIds.has(row.id)).length}
        </span>}
        {mock&&<div className={styles.mockControls}>
          <button type="button" aria-label={t('মক মেসেজ যোগ করুন','Add mock messages')} title={t('মক মেসেজ যোগ করুন','Add mock messages')} onClick={async ()=>{
            try{
              const response=await fetch(mockEndpoint+'?action=inbound',{method:'POST'});
              if(!response.ok)throw Error('MOCK_INBOUND_FAILED');
            }catch{setSendState({busy:false,error:true});}
          }}><MessageSquarePlus size={17} aria-hidden="true"/></button>
          <button type="button" aria-label={t('পড়া হয়েছে চিহ্নিত করুন','Mark conversation read')} title={t('পড়া হয়েছে চিহ্নিত করুন','Mark conversation read')} onClick={()=>setReadIds(old=>new Set([...old,...history.map(row=>row.id)]))}>
            <MailCheck size={17} aria-hidden="true"/>
          </button>
        </div>}
      </div>
      <ul className={styles.threads} role="list">
        {threads.map(row=>{
          const RowIcon=(row.channel==='messenger'?MessagesSquare:MessageCircle);
          const unread=rows.some(entry=>entry.thread===row.thread&&entry.direction==='inbound'&&!readIds.has(entry.id));
          return <li key={row.thread}>
            <button type="button" data-channel={row.channel} aria-current={row.thread===thread.thread?'true':undefined}
              onClick={()=>{setSelection(row.thread);setMobileView('thread');}}>
              <span className={styles.avatar}><RowIcon size={18} aria-hidden="true"/></span>
              <span className={styles.threadText}>
                <strong>{topicLabel(row.topic)??t('অনুসন্ধান','Inquiry')} <em>#{row.inquiry}</em></strong>
                <small>{row.attachment_type==='location'||row.meta?.location?'📍 '+(row.meta?.location?.name||t('লোকেশন','Location'))
                  :row.attachment_type==='image'?'📷 '+(row.body||attachmentLabel('image',language))
                  :row.attachment_type==='audio'?'🎤 '+t('ভয়েস মেসেজ','Voice note')
                  :row.attachment_type?'📎 '+(row.body||attachmentLabel(row.attachment_type,language))
                  :row.body??''}</small>
              </span>
              <span className={styles.threadMeta}>
                <time dateTime={row.received_at}>{new Date(row.received_at).toLocaleTimeString(language==='bn'?'bn-BD':'en-GB',{timeZone:'Asia/Dhaka',hour:'2-digit',minute:'2-digit'})}</time>
                {unread&&<i className={styles.unreadDot} aria-label={t('অপঠিত','Unread')}/>}
              </span>
            </button>
          </li>;})}
      </ul>
    </aside>
    <section className={styles.thread} data-skin={thread.channel} aria-label={t('বার্তার ইতিহাস','Message history')}>
      <header className={styles.threadHead}>
        <button type="button" className={styles.back} onClick={()=>setMobileView('list')} aria-label={t('কথোপকথন','Conversation')}><ArrowLeft size={18} aria-hidden="true"/></button>
        <span className={styles.avatar} data-channel={thread.channel}><ThreadIcon size={18} aria-hidden="true"/></span>
        <div className={styles.threadText}>
          <strong>{topicLabel(thread.topic)??t('অনুসন্ধান','Inquiry')} <em>#{thread.inquiry}</em></strong>
          <small>{channelName(thread.channel,language)}{mock?' · '+mockTag(language):''}{mock&&staffName?' · '+staffName:''}</small>
        </div>
      </header>
    <ol ref={messagesRef} className={styles.messages} aria-label={t('বার্তার ইতিহাস','Message history')}>
      {shown.reverse().map((row,index,list)=>{
        const locale=language==='bn'?'bn-BD':'en-GB';
        const day=dayKey(row.received_at,locale);
        const previous=list[index-1];
        const newDay=!previous||dayKey(previous.received_at,locale)!==day;
        const now=result?.loadedAt??0;
        const dayLabel=day===dayKey(new Date(now).toISOString(),locale)?t('আজ','Today')
          :day===dayKey(new Date(now-86400000).toISOString(),locale)?t('গতকাল','Yesterday'):day;
        const status=row.delivery_status??'';
        const tone=statusTone(status);
        const StatusIcon=tone==='failed'?TriangleAlert:tone==='pending'?Clock:tone==='sent'?Check:(tone==='delivered'||tone==='read')?CheckCheck:Check;
        const statusLabel=deliveryLabel(status,language);
        return <Fragment key={row.id}>
          {newDay&&<li className={styles.day} aria-hidden="true"><span>{dayLabel}</span></li>}
          <li data-direction={row.direction} data-status={status||undefined} data-tone={status?tone:undefined}>
            <div className={styles.bubble}>
              {mock&&<small className={styles.bubbleTag}>{channelName(row.channel,language)} · {mockTag(language)}</small>}
              {(()=>{
                const point=row.meta?.location&&Number.isFinite(Number(row.meta.location.latitude))?{latitude:Number(row.meta.location.latitude),longitude:Number(row.meta.location.longitude),name:row.meta.location.name??undefined}:null;
                const outboundUrl=row.direction==='outbound'?(mock?mockEndpoint+'?action=outbound&id='+row.id:'/api/customer-chat/'+company+'/outbound/'+row.id):null;
                const inboundUrl=row.direction==='inbound'&&!mock?'/api/customer-chat/'+company+'/attachment/'+row.id:null;
                const kind=row.attachment_type==='file'?'document':row.attachment_type;
                if(point)return <AttachmentView language={language} kind="location" location={point}/>;
                if(outboundUrl&&(kind==='image'||kind==='document'||kind==='audio'))return <>
                  <AttachmentView language={language} kind={kind} url={outboundUrl} name={row.meta?.name} size={row.meta?.size} durationSeconds={row.meta?.duration} onOpenImage={setLightbox}/>
                  {row.body&&<p>{row.body}</p>}
                </>;
                if(inboundUrl&&(kind==='image'||kind==='audio'))return <>
                  <AttachmentView language={language} kind={kind} url={inboundUrl} name={row.meta?.name} onOpenImage={setLightbox}/>
                  {(row.body||row.meta?.caption)&&<p>{row.body||row.meta?.caption}</p>}
                </>;
                return row.body?<p>{row.body}</p>:null;
              })()}
              {mock&&row.attachment_type&&row.direction==='inbound'&&<details className={styles.attachment}>
                <summary><Paperclip size={16} aria-hidden="true"/><span>{t('মক সংযুক্তি দেখুন','Preview mock attachment')}</span><em>{attachmentLabel(row.attachment_type,language)}</em></summary>
                <p>{t('পরীক্ষার সংযুক্তি · Inquiry নথির নমুনা','Test attachment · sample inquiry document')}</p>
              </details>}
              {!mock&&row.attachment_type&&row.direction==='inbound'&&!['image','audio','location'].includes(row.attachment_type)&&!row.meta?.location&&<a className={styles.attachment} href={'/api/customer-chat/'+company+'/attachment/'+row.id} download>
                <Paperclip size={16} aria-hidden="true"/><span>{t('সংযুক্তি ডাউনলোড','Download attachment')}</span><em>{attachmentLabel(row.attachment_type,language)}</em>
              </a>}
              <span className={styles.meta}>
                <time dateTime={row.received_at}>{new Date(row.received_at).toLocaleTimeString(locale,{timeZone:'Asia/Dhaka',hour:'2-digit',minute:'2-digit'})}</time>
                {row.delivery_status&&<small className={styles.statusChip} title={deliveryLabel(row.delivery_status,language)}>
                  <StatusIcon size={14} aria-hidden="true"/><span className={styles.statusText}>{statusLabel}</span><span className={styles.srOnly}>{row.delivery_status}</span>
                </small>}
              </span>
            </div>
          </li>
        </Fragment>;})}
    </ol>
    {replyEnabled ? <form className={styles.composer} data-busy={sendState.busy} onSubmit={async event=>{
      event.preventDefault();
      if(sendState.busy)return;
      if(attachment){
        // Image / PDF / voice note / location: authorized and queued server-side; the text box becomes the caption.
        setSendState({busy:true,error:false});
        try{
          const key=crypto.randomUUID();
          const caption=draft.thread===thread.thread?draft.body.trim():'';
          let ok=false;
          if(attachment.kind==='location'){
            if(mock){ok=(await fetch(mockEndpoint+'?action=location',{method:'POST',headers:{'Content-Type':'application/json'},
              body:JSON.stringify({thread:thread.thread,key,...attachment.location})})).ok;}
            else{const {error}=await (await createClient()).rpc('official_meta_queue_location',{p_agency:company,p_thread:thread.thread,p_key:key,
              p_latitude:attachment.location.latitude,p_longitude:attachment.location.longitude,p_name:attachment.location.name??null});ok=!error;}
          }else{
            const form=new FormData();
            form.set('thread',thread.thread);form.set('key',key);form.set('kind',attachment.kind);form.set('file',attachment.file,attachment.file.name);
            if(caption)form.set('caption',caption);
            if(attachment.kind==='audio'&&attachment.durationSeconds)form.set('duration',String(attachment.durationSeconds));
            ok=(await fetch(mock?mockEndpoint+'?action=media':'/api/customer-chat/'+company+'/media',{method:'POST',body:form})).ok;
          }
          if(!ok)throw Error('MEDIA_NOT_QUEUED');
          setAttachment(null);
          setDraft(current=>current.thread===thread.thread?{thread:'',body:'',key:''}:current);
          setSendState({busy:false,error:false});
        }catch{setSendState({busy:false,error:true});}
        return;
      }
      if(!selectedItem&&(draft.thread!==thread.thread||!draft.body.trim()))return;
      setSendState({busy:true,error:false});
      try{
        const client=mock?null:await createClient();
        const scope={p_agency:company,p_thread:thread.thread};
        const {error}=!client
          ? {error:!(await fetch(mockEndpoint+'?action=reply',{method:'POST',headers:{'Content-Type':'application/json'},
            body:JSON.stringify({thread:thread.thread,key:draft.key,body:draft.body})})).ok}
          : selectedItem
          ? await client.rpc('official_meta_queue_catalog',{...scope,p_key:item.key,p_item:selectedItem.id})
          : await client.rpc('official_meta_queue_reply',{...scope,p_key:draft.key,p_body:draft.body});
        if(error)throw error;
        if(selectedItem)setItem(current=>current===item?{thread:'',id:'',key:''}:current);
        else setDraft(current=>current===draft?{thread:'',body:'',key:''}:current);
        setSendState({busy:false,error:false});
      }catch{setSendState({busy:false,error:true});}
    }}>
      {catalog?.thread===threadId&&catalog.items.length>0&&<label className={styles.templateChip} data-on={Boolean(selectedItem)}>
        <LayoutTemplate size={14} aria-hidden="true"/>
        <span>{t('মিডিয়া বা টেমপ্লেট','Media or template')}</span>
        <select value={selectedItem?.id??''} onChange={event=>setItem({thread:thread.thread,id:event.target.value,key:crypto.randomUUID()})}>
          <option value="">{t('টেক্সট উত্তর','Text reply')}</option>
          {catalog.items.map(option=><option key={option.id} value={option.id}>{option.label}</option>)}
        </select>
      </label>}
      {attachment&&<DraftPreview language={language} draft={attachment} onRemove={()=>setAttachment(null)}/>}
      <div className={styles.composerRow}>
        {!selectedItem&&<ComposerAttachments language={language} disabled={sendState.busy} draft={attachment} onDraft={setAttachment}/>}
        {!selectedItem&&<label className={styles.field}>
          <span className={styles.srOnly}>{t('উত্তর','Reply')}</span>
          <textarea rows={1} placeholder={attachment&&attachment.kind!=='location'?t('ক্যাপশন (ঐচ্ছিক)','Caption (optional)'):t('উত্তর','Reply')} value={draft.thread===thread.thread?draft.body:''} maxLength={1900}
            onChange={event=>setDraft({thread:thread.thread,body:event.target.value,key:crypto.randomUUID()})}/>
        </label>}
        {selectedItem&&<p className={styles.selectedItem}><Paperclip size={14} aria-hidden="true"/>{selectedItem.label}</p>}
        <button type="submit" className={styles.send} aria-label={t('পাঠানোর সারিতে যোগ করুন','Queue reply')} title={t('পাঠানোর সারিতে যোগ করুন','Queue reply')}
          disabled={sendState.busy||(!attachment&&!selectedItem&&(draft.thread!==thread.thread||!draft.body.trim()))}>
          {sendState.busy?<LoaderCircle size={20} aria-hidden="true" className={styles.spin}/>:<SendHorizontal size={20} aria-hidden="true"/>}
        </button>
      </div>
      {sendState.error&&<p role="status" className={styles.composerError}><TriangleAlert size={14} aria-hidden="true"/>{t('উত্তর সারিতে যোগ করা যায়নি। অনুমতি ও উত্তর দেওয়ার সময়সীমা যাচাই করুন।','Could not queue the reply. Check your assignment and the reply window.')}</p>}
    </form> : <p className={styles.status} role="status">{t('এখন ইনবক্সে বার্তা দেখা যাবে। উত্তর পাঠানোর সুবিধা বন্ধ আছে।','You can read messages here. Replies are disabled.')}</p>}
    {lightbox&&<div className={styles.lightbox} role="dialog" aria-modal="true" aria-label={t('ছবি','Image')} onClick={()=>setLightbox('')}>
      <img src={lightbox} alt=""/>
      <button type="button" onClick={()=>setLightbox('')} aria-label={t('বন্ধ করুন','Close')}><X size={20} aria-hidden="true"/></button>
    </div>}
    </section>
  </div>;
}
