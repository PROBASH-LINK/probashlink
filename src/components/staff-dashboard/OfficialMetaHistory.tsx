'use client';

import {Fragment,useEffect,useState} from 'react';
import {ArrowLeft,Check,CheckCheck,Clock,MessageCircle,MessagesSquare,Paperclip,TriangleAlert} from 'lucide-react';
import type {CompanyId} from '@/lib/companies/catalog';
import {createClient} from '@/utils/supabase/client';
import {bindRefreshVisibility,createRefreshScheduler} from '@/lib/live-chat/refresh-scheduler';
import styles from './customer-chat.module.css';

type CatalogItem = { id:string; label:string; kind:string };
const mockEndpoint='/api/customer-chat/mahmuda/mock';
const pendingStates=new Set(['queued','sending','uncertain','failed']);

type Row = {
  id:string; thread:string; inquiry:string; channel:string; topic:string|null;
  body:string|null; attachment_type:string|null; received_at:string; direction:string; delivery_status:string|null;
};

export default function OfficialMetaHistory({company,channel,language,mock=false,staffName,replyEnabled=mock}:{
  company:CompanyId; channel:'whatsapp'|'messenger'|'all'; language:'bn'|'en'; mock?:boolean; staffName?:string; replyEnabled?:boolean
}){
  const [result,setResult]=useState<{company:CompanyId; rows:Row[]}|null>(null);
  const [readIds,setReadIds]=useState<Set<string>>(()=>new Set());
  const [failed,setFailed]=useState(false);
  const [selection,setSelection]=useState('');
  const [draft,setDraft]=useState({thread:'',body:'',key:''});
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
        setResult(error?null:{company,rows:(data??[]) as Row[]});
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
        <h3>{t('কথোপকথন','Conversation')}</h3>
        <label className={styles.chip} data-on={pendingOnly}>
          <input type="checkbox" checked={pendingOnly} onChange={event=>setPendingOnly(event.target.checked)}/>
          <span>{t('পাঠানোর সারি ও ত্রুটি','Queue and send issues')} ({pending.length})</span>
        </label>
      </div>
      {mock&&<div className={styles.mockControls}>
        <button type="button" onClick={async ()=>{
          try{
            const response=await fetch(mockEndpoint+'?action=inbound',{method:'POST'});
            if(!response.ok)throw Error('MOCK_INBOUND_FAILED');
          }catch{setSendState({busy:false,error:true});}
        }}>{t('মক মেসেজ যোগ করুন','Add mock messages')}</button>
        <button type="button" onClick={()=>setReadIds(old=>new Set([...old,...history.map(row=>row.id)]))}>
          {t('পড়া হয়েছে চিহ্নিত করুন','Mark conversation read')}
        </button>
        <span role="status" className={styles.unreadCount}>{t('অপঠিত','Unread')} {rows.filter(row=>row.direction==='inbound'&&!readIds.has(row.id)).length}</span>
      </div>}
      <ul className={styles.threads} role="list">
        {threads.map(row=>{
          const RowIcon=(row.channel==='messenger'?MessagesSquare:MessageCircle);
          const unread=rows.some(entry=>entry.thread===row.thread&&entry.direction==='inbound'&&!readIds.has(entry.id));
          return <li key={row.thread}>
            <button type="button" data-channel={row.channel} aria-current={row.thread===thread.thread?'true':undefined}
              onClick={()=>{setSelection(row.thread);setMobileView('thread');}}>
              <span className={styles.avatar}><RowIcon size={18} aria-hidden="true"/></span>
              <span className={styles.threadText}>
                <strong>{row.topic??t('অনুসন্ধান','Inquiry')} <em>#{row.inquiry}</em></strong>
                <small>{row.body??(row.attachment_type?'📎 '+row.attachment_type:'')}</small>
              </span>
              <span className={styles.threadMeta}>
                <time dateTime={row.received_at}>{new Date(row.received_at).toLocaleTimeString(language==='bn'?'bn-BD':'en-GB',{timeZone:'Asia/Dhaka',hour:'2-digit',minute:'2-digit'})}</time>
                {unread&&<i className={styles.unreadDot} aria-label={t('অপঠিত','Unread')}/>}
              </span>
            </button>
          </li>;})}
      </ul>
    </aside>
    <section className={styles.thread} aria-label={t('বার্তার ইতিহাস','Message history')}>
      <header className={styles.threadHead}>
        <button type="button" className={styles.back} onClick={()=>setMobileView('list')} aria-label={t('কথোপকথন','Conversation')}><ArrowLeft size={18} aria-hidden="true"/></button>
        <span className={styles.avatar} data-channel={thread.channel}><ThreadIcon size={18} aria-hidden="true"/></span>
        <div className={styles.threadText}>
          <strong>{thread.topic??t('অনুসন্ধান','Inquiry')} <em>#{thread.inquiry}</em></strong>
          <small>{mock?(thread.channel==='whatsapp'?'WhatsApp':'Messenger')+' · MOCK':thread.channel==='whatsapp'?'WhatsApp':'Messenger'}{mock&&staffName?' · '+staffName:''}</small>
        </div>
        {mock&&(channel==='whatsapp'||channel==='all')&&<small className={styles.templateTag}>probashlink_inquiry_update · {t('খসড়া','Draft')}</small>}
      </header>
    <ol className={styles.messages} aria-label={t('বার্তার ইতিহাস','Message history')}>
      {shown.reverse().map((row,index,list)=>{
        const locale=language==='bn'?'bn-BD':'en-GB';
        const day=new Date(row.received_at).toLocaleDateString(locale,{timeZone:'Asia/Dhaka',day:'numeric',month:'long',year:'numeric'});
        const previous=list[index-1];
        const newDay=!previous||new Date(previous.received_at).toLocaleDateString(locale,{timeZone:'Asia/Dhaka',day:'numeric',month:'long',year:'numeric'})!==day;
        const status=row.delivery_status??'';
        const StatusIcon=['failed','uncertain'].includes(status)?TriangleAlert:['queued','sending'].includes(status)?Clock:['read','delivered'].includes(status)?CheckCheck:Check;
        return <Fragment key={row.id}>
          {newDay&&<li className={styles.day} aria-hidden="true"><span>{day}</span></li>}
          <li data-direction={row.direction} data-status={status||undefined}>
            <div className={styles.bubble}>
              {mock&&<small className={styles.bubbleTag}>{row.channel==='whatsapp'?'WhatsApp':'Messenger'} · MOCK</small>}
              {row.body&&<p>{row.body}</p>}
              {mock&&row.attachment_type&&<details className={styles.attachment}>
                <summary><Paperclip size={16} aria-hidden="true"/><span>{t('মক সংযুক্তি দেখুন','Preview mock attachment')}</span><em>{row.attachment_type}</em></summary>
                <p>{t('পরীক্ষার সংযুক্তি · Inquiry নথির নমুনা','Test attachment · sample inquiry document')}</p>
              </details>}
              {!mock&&row.attachment_type&&<a className={styles.attachment} href={'/api/customer-chat/'+company+'/attachment/'+row.id} download>
                <Paperclip size={16} aria-hidden="true"/><span>{t('সংযুক্তি ডাউনলোড','Download attachment')}</span><em>{row.attachment_type}</em>
              </a>}
              <span className={styles.meta}>
                <time dateTime={row.received_at}>{new Date(row.received_at).toLocaleTimeString(locale,{timeZone:'Asia/Dhaka',hour:'2-digit',minute:'2-digit'})}</time>
                {row.delivery_status&&<small className={styles.statusChip}><StatusIcon size={12} aria-hidden="true"/>{row.delivery_status}</small>}
              </span>
            </div>
          </li>
        </Fragment>;})}
    </ol>
    {replyEnabled ? <form onSubmit={async event=>{
      event.preventDefault();
      if((!selectedItem&&(draft.thread!==thread.thread||!draft.body.trim()))||sendState.busy)return;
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
      {catalog?.thread===threadId&&catalog.items.length>0&&<label>{t('মিডিয়া বা টেমপ্লেট','Media or template')}
        <select value={selectedItem?.id??''} onChange={event=>setItem({thread:thread.thread,id:event.target.value,key:crypto.randomUUID()})}>
          <option value="">{t('টেক্সট উত্তর','Text reply')}</option>
          {catalog.items.map(option=><option key={option.id} value={option.id}>{option.label}</option>)}
        </select>
      </label>}
      {!selectedItem&&<label>{t('উত্তর','Reply')}
        <textarea value={draft.thread===thread.thread?draft.body:''} maxLength={1900}
          onChange={event=>setDraft({thread:thread.thread,body:event.target.value,key:crypto.randomUUID()})}/>
      </label>}
      <button type="submit" disabled={sendState.busy||(!selectedItem&&(draft.thread!==thread.thread||!draft.body.trim()))}>
        {t('পাঠানোর সারিতে যোগ করুন','Queue reply')}
      </button>
      {sendState.error&&<p role="status">{t('উত্তর সারিতে যোগ করা যায়নি। অনুমতি ও উত্তর দেওয়ার সময়সীমা যাচাই করুন।','Could not queue the reply. Check your assignment and the reply window.')}</p>}
    </form> : <p className={styles.status} role="status">{t('এখন ইনবক্সে বার্তা দেখা যাবে। উত্তর পাঠানোর সুবিধা বন্ধ আছে।','You can read messages here. Replies are disabled.')}</p>}
    </section>
  </div>;
}
