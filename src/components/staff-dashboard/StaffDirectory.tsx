'use client';

import {Fragment,useEffect,useMemo,useRef,useState} from 'react';
import {ArrowLeft,LoaderCircle,SendHorizontal,TriangleAlert,UsersRound,X} from 'lucide-react';
import type {CompanyId} from '@/lib/companies/catalog';
import {bindRefreshVisibility,createRefreshScheduler} from '@/lib/live-chat/refresh-scheduler';
import {StaffGroup} from '@/components/live-chat/StaffGroup';
import {createCompanyChatAdapter} from '@/components/companies/ThawabetChats';
import {sendGroupImage} from '@/lib/live-chat/group-images';
import {mapsLink} from './ComposerAttachments';
import {createStaffDirectory,type DirectMessage,type DirectThread,type StaffDirectory as Directory,type StaffPeer} from './staff-directory';
import ComposerAttachments,{AttachmentView,DraftPreview,type ComposerDraft} from './ComposerAttachments';
import styles from './customer-chat.module.css';
import {mockTag} from './chat-copy';

const roleLabel=(role:string,t:(bn:string,en:string)=>string)=>
  role==='owner'?t('মালিক','Owner'):role==='admin'?t('অ্যাডমিন','Admin'):role==='hr'?t('এইচআর','HR'):role==='operations'?t('অপারেশনস','Operations'):t('স্টাফ','Staff');
const initial=(name:string)=>name.trim().charAt(0).toUpperCase()||'?';
const dayKey=(iso:string,locale:string)=>new Date(iso).toLocaleDateString(locale,{timeZone:'Asia/Dhaka',day:'numeric',month:'long',year:'numeric'});

/** WhatsApp-style staff directory: group + every colleague on the left, the selected thread on the right. */
export default function StaffDirectory({company,language,mock,staffName,onBack}:{
  company:CompanyId;language:'bn'|'en';mock:boolean;staffName?:string;onBack:()=>void
}){
  const t=(bn:string,en:string)=>language==='bn'?bn:en;
  const locale=language==='bn'?'bn-BD':'en-GB';
  const directory=useMemo(()=>createStaffDirectory(company,mock),[company,mock]);
  const groupWorkspace=useMemo(()=>company==='alislah'?undefined:createCompanyChatAdapter(company),[company]);
  const [roster,setRoster]=useState<{user_id:string;rows:StaffPeer[]}|null>(null);
  const [rosterFailed,setRosterFailed]=useState(false);
  const [selected,setSelected]=useState<'group'|string>('group');
  const [mobileView,setMobileView]=useState<'list'|'thread'>('list');
  const [threadResult,setThread]=useState<{directory:Directory;peer:string;value:DirectThread;loadedAt:number}|null>(null);
  const [threadFailed,setThreadFailed]=useState(false);
  const [threadSelection,setThreadSelection]=useState({directory,selected});
  const [draft,setDraft]=useState({peer:'',body:'',key:''});
  const [sendState,setSendState]=useState({busy:false,error:false});
  const [attachment,setAttachment]=useState<ComposerDraft|null>(null);
  const [lightbox,setLightbox]=useState('');
  const messagesRef=useRef<HTMLOListElement>(null);
  const lastSeen=useRef('');
  const lastRead=useRef('');
  const rosterRefresh=useRef<(()=>void)|null>(null);
  if (threadSelection.directory!==directory || threadSelection.selected!==selected) {
    setThreadSelection({directory,selected});
    setThread(null);setThreadFailed(false);
  }

  useEffect(()=>{
    let active=true;
    const scheduler=createRefreshScheduler(async()=>{
      try{const value=await directory.roster();if(!active)return;setRoster(value);setRosterFailed(false);}
      catch{if(active)setRosterFailed(true);}
    },{visible:()=>document.visibilityState==='visible',fallbackMs:10000});
    const unbind=bindRefreshVisibility(scheduler);
    scheduler.setRealtime(false);scheduler.request();
    rosterRefresh.current=()=>scheduler.request();
    return ()=>{active=false;unbind();rosterRefresh.current=null;};
  },[directory]);

  const peer=selected==='group'?null:selected;
  const result=threadResult?.directory===directory&&threadResult.peer===peer?threadResult:null;
  const thread=result?.value??null;
  useEffect(()=>{
    if(!peer)return;
    let active=true;
    lastRead.current='';
    const scheduler=createRefreshScheduler(async()=>{
      try{const value=await directory.thread(peer);if(!active)return;setThread({directory,peer,value,loadedAt:Date.now()});setThreadFailed(false);}
      catch{if(active)setThreadFailed(true);}
    },{visible:()=>document.visibilityState==='visible',fallbackMs:4000});
    const unbind=bindRefreshVisibility(scheduler);
    scheduler.setRealtime(false);scheduler.request();
    return ()=>{active=false;unbind();};
  },[directory,peer]);

  // Acknowledge the newest inbound message once it is on screen, so the roster unread dot clears.
  useEffect(()=>{
    if(!thread||!peer||thread.unread<1)return;
    const newest=[...thread.rows].reverse().find(row=>row.sender_user_id===peer);
    if(!newest||lastRead.current===newest.id)return;
    lastRead.current=newest.id;
    void directory.markRead(peer,newest.id).then(()=>rosterRefresh.current?.()).catch(()=>{lastRead.current='';});
  },[thread,peer,directory]);

  useEffect(()=>{
    const list=messagesRef.current,newest=thread?.rows.at(-1)?.id??'';
    if(!list||!newest||lastSeen.current===newest)return;
    lastSeen.current=newest;list.scrollTop=list.scrollHeight;
  },[thread]);
  const open=(id:'group'|string)=>{setSelected(id);setMobileView('thread');};
  const backToList=()=>setMobileView('list');
  const current=peer?roster?.rows.find(row=>row.user_id===peer)??(thread?{user_id:peer,name:thread.peer.name,role:thread.peer.role,username:null,unread:0,last_message:null}:null):null;
  const totalUnread=roster?.rows.reduce((sum,row)=>sum+(row.unread||0),0)??0;

  return <div className={styles.inbox} data-view={mobileView}>
    <aside className={styles.list} aria-label={t('স্টাফ','Staff')}>
      <div className={styles.listHead}>
        <h3 className={styles.srOnly}>{t('স্টাফ','Staff')}</h3>
        <span className={styles.listTitle}><UsersRound size={15} aria-hidden="true"/>{t('স্টাফ','Staff')}{roster&&<b>{roster.rows.length+1}</b>}</span>
        {totalUnread>0&&<span role="status" className={styles.unreadCount} title={t('অপঠিত','Unread')}><span className={styles.srOnly}>{t('অপঠিত','Unread')}</span><i className={styles.unreadDot} aria-hidden="true"/>{totalUnread}</span>}
      </div>
      <ul className={styles.threads} role="list">
        <li>
          <button type="button" data-channel="group" aria-current={selected==='group'?'true':undefined} onClick={()=>open('group')}>
            <span className={styles.avatar}><UsersRound size={18} aria-hidden="true"/></span>
            <span className={styles.threadText}><strong>{t('স্টাফ গ্রুপ','Staff Group')}</strong><small>{t('সবার সাথে','Everyone')}</small></span>
          </button>
        </li>
        {roster?.rows.map(row=><li key={row.user_id}>
          <button type="button" data-channel="staff" aria-current={selected===row.user_id?'true':undefined} onClick={()=>open(row.user_id)}>
            <span className={styles.avatar} data-initial>{initial(row.name)}</span>
            <span className={styles.threadText}>
              <strong>{row.name} <em>{roleLabel(row.role,t)}</em></strong>
              <small>{row.last_message?(row.last_message.mine?'✓ ':'')+row.last_message.body:row.username?'@'+row.username:' '}</small>
            </span>
            <span className={styles.threadMeta}>
              {row.last_message&&<time dateTime={row.last_message.created_at}>{new Date(row.last_message.created_at).toLocaleTimeString(locale,{timeZone:'Asia/Dhaka',hour:'2-digit',minute:'2-digit'})}</time>}
              {row.unread>0&&<i className={styles.unreadDot} aria-label={t('অপঠিত','Unread')}/>}
            </span>
          </button>
        </li>)}
        {!roster&&!rosterFailed&&<li className={styles.listNote} role="status">{t('লোড হচ্ছে…','Loading…')}</li>}
        {rosterFailed&&<li className={styles.listNote} role="status">{t('স্টাফ তালিকা লোড করা যায়নি','Could not load the staff list')}</li>}
        {roster&&!roster.rows.length&&<li className={styles.listNote}>{t('অন্য কোনো স্টাফ নেই','No other staff')}</li>}
      </ul>
    </aside>

    {selected==='group'
      ? <section className={styles.thread} data-skin="whatsapp" aria-label={t('স্টাফ গ্রুপ','Staff Group')}>
          <div className={styles.groupPane}><StaffGroup workspace={groupWorkspace} onBack={()=>{backToList();onBack();}}/></div>
          <GroupExtras language={language} company={company} send={groupWorkspace?.groupSend}/>
        </section>
      : <section className={styles.thread} data-skin="whatsapp" aria-label={current?.name??t('স্টাফ','Staff')}>
          <header className={styles.threadHead}>
            <button type="button" className={styles.back} onClick={backToList} aria-label={t('স্টাফ','Staff')}><ArrowLeft size={18} aria-hidden="true"/></button>
            <span className={styles.avatar} data-initial>{current?initial(current.name):'?'}</span>
            <div className={styles.threadText}>
              <strong>{current?.name??t('স্টাফ','Staff')}</strong>
              <small>{current?roleLabel(current.role,t):''}{current?.username?' · @'+current.username:''}{mock?' · '+mockTag(language):''}</small>
            </div>
          </header>
          {threadFailed&&<p className={styles.status} role="status">{t('কথোপকথন লোড করা যায়নি','Could not load the conversation')}</p>}
          {!thread&&!threadFailed&&<p className={styles.status} role="status">{t('লোড হচ্ছে…','Loading…')}</p>}
          {thread&&<ol ref={messagesRef} className={styles.messages} aria-label={t('বার্তার ইতিহাস','Message history')}>
            {!thread.rows.length&&<li className={styles.day} aria-hidden="true"><span>{t('এখনো কোনো মেসেজ নেই','No messages yet')}</span></li>}
            {thread.rows.map((row,index,list)=>{
              const day=dayKey(row.created_at,locale);
              const previous=list[index-1];
              const now=result?.loadedAt??0;
              const dayLabel=day===dayKey(new Date(now).toISOString(),locale)?t('আজ','Today'):day===dayKey(new Date(now-86400000).toISOString(),locale)?t('গতকাল','Yesterday'):day;
              const mine=row.sender_user_id===thread.user_id;
              return <Fragment key={row.id}>
                {(!previous||dayKey(previous.created_at,locale)!==day)&&<li className={styles.day} aria-hidden="true"><span>{dayLabel}</span></li>}
                <li data-direction={mine?'outbound':'inbound'}>
                  <div className={styles.bubble}>
                    {!mine&&<small className={styles.bubbleTag}>{row.sender_name}</small>}
                    <DirectBody language={language} row={row} directory={directory} onOpenImage={setLightbox}/>
                    <span className={styles.meta}><time dateTime={row.created_at}>{new Date(row.created_at).toLocaleTimeString(locale,{timeZone:'Asia/Dhaka',hour:'2-digit',minute:'2-digit'})}</time></span>
                  </div>
                </li>
              </Fragment>;})}
          </ol>}
          <form className={styles.composer} data-busy={sendState.busy} onSubmit={async event=>{
            event.preventDefault();
            if(!peer||sendState.busy)return;
            if(!attachment&&(draft.peer!==peer||!draft.body.trim()))return;
            setSendState({busy:true,error:false});
            try{
              const caption=draft.peer===peer?draft.body.trim():'';
              if(attachment?.kind==='location')await directory.sendLocation(peer,attachment.location,crypto.randomUUID());
              else if(attachment)await directory.sendMedia(peer,attachment.kind,attachment.file,crypto.randomUUID(),caption||undefined,attachment.durationSeconds);
              else await directory.send(peer,draft.body,draft.key);
              setAttachment(null);
              setDraft(current=>current===draft?{peer:'',body:'',key:''}:current);
              setSendState({busy:false,error:false});
              setThread(null);
              const value=await directory.thread(peer);setThread({directory,peer,value,loadedAt:Date.now()});
              rosterRefresh.current?.();
            }catch{setSendState({busy:false,error:true});}
          }}>
            {attachment&&<DraftPreview language={language} draft={attachment} onRemove={()=>setAttachment(null)}/>}
            <div className={styles.composerRow}>
              <ComposerAttachments language={language} disabled={sendState.busy} draft={attachment} onDraft={setAttachment}/>
              <label className={styles.field}>
                <span className={styles.srOnly}>{t('উত্তর','Reply')}</span>
                <textarea rows={1} placeholder={attachment&&attachment.kind!=='location'?t('ক্যাপশন (ঐচ্ছিক)','Caption (optional)'):t('মেসেজ লিখুন','Type a message')} maxLength={4000} value={draft.peer===peer?draft.body:''}
                  onChange={event=>setDraft({peer:peer??'',body:event.target.value,key:crypto.randomUUID()})}/>
              </label>
              <button type="submit" className={styles.send} aria-label={t('পাঠান','Send')} title={t('পাঠান','Send')} disabled={sendState.busy||(!attachment&&(draft.peer!==peer||!draft.body.trim()))}>
                {sendState.busy?<LoaderCircle size={20} aria-hidden="true" className={styles.spin}/>:<SendHorizontal size={20} aria-hidden="true"/>}
              </button>
            </div>
            {sendState.error&&<p role="status" className={styles.composerError}><TriangleAlert size={14} aria-hidden="true"/>{t('মেসেজ পাঠানো যায়নি। আবার চেষ্টা করুন।','Could not send the message. Try again.')}</p>}
          </form>
          {lightbox&&<div className={styles.lightbox} role="dialog" aria-modal="true" aria-label={t('ছবি','Image')} onClick={()=>setLightbox('')}>
            <img src={lightbox} alt=""/>
            <button type="button" onClick={()=>setLightbox('')} aria-label={t('বন্ধ করুন','Close')}><X size={20} aria-hidden="true"/></button>
          </div>}
        </section>}
    {staffName&&<span className={styles.srOnly}>{staffName}</span>}
  </div>;
}

/** Text, image, PDF, voice or location body of one 1:1 message; files resolve a short-lived URL on demand. */
function DirectBody({language,row,directory,onOpenImage}:{language:'bn'|'en';row:DirectMessage;directory:Directory;onOpenImage:(url:string)=>void}){
  const [url,setUrl]=useState('');
  const kind=row.kind&&row.kind!=='text'?row.kind:null;
  useEffect(()=>{
    if(!kind||kind==='location')return;
    const controller=new AbortController();
    directory.fileUrl(row.id,controller.signal).then(value=>{if(!controller.signal.aborted)setUrl(value);}).catch(()=>{});
    return ()=>controller.abort();
  },[kind,row.id,directory]);
  if(kind==='location'&&row.location&&Number.isFinite(Number(row.location.latitude)))
    return <AttachmentView language={language} kind="location" location={{latitude:Number(row.location.latitude),longitude:Number(row.location.longitude),name:row.location.name??undefined}}/>;
  if(kind&&kind!=='location')return <>
    {url?<AttachmentView language={language} kind={kind} url={url} name={row.media?.name} size={row.media?.size} durationSeconds={row.media?.duration} onOpenImage={onOpenImage}/>
       :<span className={styles.filePending}>{language==='bn'?'ফাইল লোড হচ্ছে…':'Loading file…'}</span>}
    {row.body&&<p>{row.body}</p>}
  </>;
  return <p>{row.body}</p>;
}

/** Location and photo for the Staff Group, using the group's own send paths (text map link, existing image upload). */
function GroupExtras({language,company,send}:{language:'bn'|'en';company:CompanyId;send?:(body:string,requestId:string)=>Promise<unknown>}){
  const t=(bn:string,en:string)=>language==='bn'?bn:en;
  const [draft,setDraft]=useState<ComposerDraft|null>(null);
  const [state,setState]=useState({busy:false,error:''});
  if(!send)return null;
  return <form className={`${styles.composer} ${styles.groupExtras}`} data-busy={state.busy} onSubmit={async event=>{
    event.preventDefault();
    if(!draft||state.busy)return;
    setState({busy:true,error:''});
    try{
      if(draft.kind==='location'){
        const {latitude,longitude,name}=draft.location;
        await send([name,mapsLink({latitude,longitude})].filter(Boolean).join('\n'),crypto.randomUUID());
      }else if(draft.kind==='image'){
        await sendGroupImage(company,draft.file,'',crypto.randomUUID());
      }else throw Error('UNSUPPORTED');
      setDraft(null);setState({busy:false,error:''});
    }catch{setState({busy:false,error:t('গ্রুপে পাঠানো যায়নি।','Could not send to the group.')});}
  }}>
    {draft&&<DraftPreview language={language} draft={draft} onRemove={()=>setDraft(null)}/>}
    <div className={styles.composerRow}>
      <ComposerAttachments language={language} disabled={state.busy} draft={draft} onDraft={setDraft} allowVoice={false} allowDocument={false}/>
      <small className={styles.groupExtrasNote}>{t('গ্রুপে: ছবি ও লোকেশন। PDF/ভয়েস শুধু 1:1 ও কাস্টমার চ্যাটে।','Group: photo and location. PDF/voice are available in 1:1 and customer chats.')}</small>
      {draft&&<button type="submit" className={styles.send} aria-label={t('পাঠান','Send')} title={t('পাঠান','Send')} disabled={state.busy}>
        {state.busy?<LoaderCircle size={20} aria-hidden="true" className={styles.spin}/>:<SendHorizontal size={20} aria-hidden="true"/>}
      </button>}
    </div>
    {state.error&&<p role="status" className={styles.composerError}><TriangleAlert size={14} aria-hidden="true"/>{state.error}</p>}
  </form>;
}
