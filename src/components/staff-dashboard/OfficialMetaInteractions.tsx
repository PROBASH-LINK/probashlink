'use client';

import {useCallback,useEffect,useRef,useState} from 'react';
import {ArrowLeft,CornerDownRight,MessageSquareText,Mic,MicOff,Phone,PhoneIncoming,PhoneMissed,PhoneOff,SendHorizontal,TriangleAlert} from 'lucide-react';
import {createClient} from '@/utils/supabase/client';
import {mockCallAudio,staffCallAudio,type CallAudio} from '@/lib/live-chat/official-meta-audio';
import type {CompanyId} from '@/lib/companies/catalog';
import styles from './customer-chat.module.css';
import {interactionState} from './chat-copy';

const endpoint='/api/customer-chat/mahmuda/mock';
type Interaction={surface:'comment'|'call';provider_id:string;inquiry:string;state:string;body:string|null;
  offer:string|null;post:string|null;parent:string|null;observed_at:string;last_action:string|null};
type MockAudio=Awaited<ReturnType<typeof mockCallAudio>>;

export default function OfficialMetaInteractions({surface,mock,company,language}:{
  surface:'comment'|'call';mock:boolean;company:CompanyId;language:'bn'|'en'
}){
  const [{rows,loadedAt},setInteractions]=useState<{rows:Interaction[];loadedAt:number}>({rows:[],loadedAt:0});
  const [draft,setDraft]=useState({id:'',text:'',key:''});
  const [busy,setBusy]=useState(false);
  const [muted,setMuted]=useState(false);
  const [audioOk,setAudioOk]=useState(false);
  const [error,setError]=useState(false);
  const [activeCall,setActiveCall]=useState('');
  const [selectedId,setSelectedId]=useState(''); // UI only: which record is open on the right
  const [mobileView,setMobileView]=useState<'list'|'thread'>('list'); // UI only: mobile list/thread toggle
  const audioElement=useRef<HTMLAudioElement>(null);
  const fixture=useRef<MockAudio|null>(null);
  const staffAudio=useRef<CallAudio|null>(null);
  const actionLock=useRef(false);
  const t=(bn:string,en:string)=>language==='bn'?bn:en;
  const refresh=useCallback(async(signal?:AbortSignal)=>{
    const response=mock?await fetch(endpoint+'?action=interactions',{cache:'no-store',signal}):null;
    if(response&&!response.ok)throw Error('INTERACTIONS_UNAVAILABLE');
    const result=response?{data:await response.json(),error:null}
      :await (await createClient()).rpc('official_meta_staff_interactions',{p_agency:company});
    if(result.error)throw result.error;
    if(!signal?.aborted)setInteractions({rows:result.data as Interaction[],loadedAt:Date.now()});
  },[mock,company]);

  useEffect(()=>{
    const controller=new AbortController();
    const reload=()=>void refresh(controller.signal).catch(()=>{if(!controller.signal.aborted)setError(true);});
    reload();
    const feed=mock?new EventSource(endpoint+'?action=events'):null;
    feed?.addEventListener('revision',reload);
    const timer=setInterval(reload,mock?3000:1500);
    return ()=>{controller.abort();feed?.close();clearInterval(timer);};
  },[mock,refresh]);
  useEffect(()=>()=>{fixture.current?.close();staffAudio.current?.close();},[]);
  useEffect(()=>{
    if(activeCall&&rows.some(row=>row.provider_id===activeCall&&['ended','rejected','missed','uncertain'].includes(row.state))){
      fixture.current?.close();
      staffAudio.current?.close();
    }
  },[activeCall,rows]);

  async function send(input:object){
    if(mock){
      const result=await fetch(endpoint+'?action=interaction',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input)});
      if(!result.ok)throw Error('INTERACTION_ACTION_FAILED');
    }else{
      const {error}=await (await createClient()).functions.invoke('official-meta-inbox/interaction',{body:{...input,agency:company}});
      if(error)throw error;
    }
    await refresh();
  }
  async function perform(fn:()=>Promise<void>){
    if(actionLock.current)return;
    actionLock.current=true;setBusy(true);setError(false);
    try{await fn();}catch{setError(true);}finally{actionLock.current=false;setBusy(false);}
  }
  const items=rows.filter(row=>row.surface===surface);
  const locale=language==='bn'?'bn-BD':'en-GB';
  const when=(iso:string)=>new Date(iso).toLocaleString(locale,{timeZone:'Asia/Dhaka',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});
  const ringing=surface==='call'?items.find(row=>row.state==='ringing'):undefined;
  const live=surface==='call'?items.find(row=>row.state==='active'&&activeCall===row.provider_id):undefined;
  const elapsed=(iso:string)=>{const total=Math.max(0,Math.floor((loadedAt-new Date(iso).getTime())/1000));return String(Math.floor(total/60)).padStart(2,'0')+':'+String(total%60).padStart(2,'0');};
  const answerButton=(row:Interaction)=><button type="button" className={styles.callAccept} aria-label={t('ধরুন','Answer')} title={t('ধরুন','Answer')} disabled={busy||!row.offer||Boolean(activeCall)} onClick={()=>void perform(async()=>{
    const player=audioElement.current;
    const connection=mock?fixture.current:player?await staffCallAudio(player):null;
    if(!connection||!row.offer)throw Error('CALL_OFFER_UNAVAILABLE');
    if(!mock)staffAudio.current=connection;
    try{
      const answer=await connection.answer(row.offer);
      await send({surface,id:row.provider_id,action:'accept',key:crypto.randomUUID(),sdp:answer});
      setActiveCall(row.provider_id);
      if(mock&&fixture.current)setAudioOk(await fixture.current.connect(answer));
    }catch(error){connection.close();throw error;}
  })}><Phone size={26} aria-hidden="true"/></button>;
  const declineButton=(row:Interaction)=><button type="button" className={styles.callDecline} aria-label={t('প্রত্যাখ্যান','Decline')} title={t('প্রত্যাখ্যান','Decline')} disabled={busy} onClick={()=>void perform(async()=>{
    await send({surface,id:row.provider_id,action:'reject',key:crypto.randomUUID()});
    fixture.current?.close();
  })}><PhoneOff size={26} aria-hidden="true"/></button>;
  const muteButton=<button type="button" className={styles.callMute} aria-pressed={muted} aria-label={muted?t('মিউট বন্ধ করুন','Unmute'):t('মিউট','Mute')} title={muted?t('মিউট বন্ধ করুন','Unmute'):t('মিউট','Mute')} onClick={()=>{
    const audio=mock?fixture.current:staffAudio.current;
    audio?.mute(!muted);setMuted(!muted);
  }}>{muted?<MicOff size={22} aria-hidden="true"/>:<Mic size={22} aria-hidden="true"/>}</button>;
  const hangupButton=(row:Interaction)=><button type="button" className={styles.callDecline} aria-label={t('কল শেষ করুন','Hang up')} title={t('কল শেষ করুন','Hang up')} disabled={busy} onClick={()=>void perform(async()=>{
    await send({surface,id:row.provider_id,action:'terminate',key:crypto.randomUUID()});
    fixture.current?.close();staffAudio.current?.close();setActiveCall('');
  })}><PhoneOff size={26} aria-hidden="true"/></button>;
  const current=items.find(row=>row.provider_id===selectedId)??live??ringing??items[0];
  const open=(id:string)=>{setSelectedId(id);setMobileView('thread');};
  const rowIcon=(row:Interaction)=>surface==='comment'?<MessageSquareText size={18} aria-hidden="true"/>:row.state==='missed'?<PhoneMissed size={18} aria-hidden="true"/>:<Phone size={18} aria-hidden="true"/>;
  return <div className={styles.inbox} data-view={mobileView} data-surface={surface}>
    <aside className={styles.list} aria-label={surface==='call'?t('কল ইতিহাস','Call history'):t('কমেন্ট থ্রেড','Comment threads')}>
      <div className={styles.listHead}>
        <h3 className={styles.srOnly}>{surface==='call'?t('কল ইতিহাস','Call history'):t('কমেন্ট থ্রেড','Comment threads')}</h3>
        <span className={styles.listTitle}>{surface==='call'?<Phone size={15} aria-hidden="true"/>:<MessageSquareText size={15} aria-hidden="true"/>}{surface==='call'?t('কল','Calls'):t('কমেন্ট','Comments')}<b>{items.length}</b></span>
        {surface==='call'&&<div className={styles.mockControls}>
          <button type="button" disabled aria-describedby="outbound-call-status" aria-label={t('কল করুন','Start call')} title={t('কল করুন','Start call')}><Phone size={17} aria-hidden="true"/></button>
          <span id="outbound-call-status" className={styles.srOnly}>{t('কলিং যোগ্যতা, সেটিংস ও গ্রাহকের অনুমতি যাচাই বাকি।','Calling eligibility, settings and customer permission are unverified.')}</span>
          {mock&&<button type="button" aria-label={t('মক কল রিং করুন','Ring mock call')} title={t('মক কল রিং করুন','Ring mock call')} disabled={busy||Boolean(activeCall)||items.some(row=>row.state==='ringing')} onClick={()=>void perform(async()=>{
            fixture.current?.close();
            const pair=await mockCallAudio();
            fixture.current=pair;
            try{
              const response=await fetch(endpoint+'?action=ring',{method:'POST',headers:{'Content-Type':'application/json'},
                body:JSON.stringify({offer:pair.offer})});
              if(!response.ok)throw Error('MOCK_RING_FAILED');
              setMuted(false);setAudioOk(false);
              await refresh();
            }catch(error){pair.close();fixture.current=null;throw error;}
          })}><PhoneIncoming size={17} aria-hidden="true"/></button>}
        </div>}
      </div>
      {surface==='call'&&<audio ref={audioElement}/>}
      {audioOk&&<p role="status" className={styles.listNote}>{t('উভয় দিকে লোকাল টেস্ট অডিও পাওয়া গেছে','Test audio received on both local peers')}</p>}
      {error&&<p role="alert" className={styles.composerError}><TriangleAlert size={14} aria-hidden="true"/>{t('কাজটি নিশ্চিত করা যায়নি। সর্বশেষ অবস্থা যাচাই করুন।','Action could not be confirmed. Check the latest status.')}</p>}
      <ul className={styles.threads} role="list">
        {items.map(row=><li key={row.provider_id}>
          <button type="button" data-channel={surface} data-state={row.state} aria-current={current?.provider_id===row.provider_id?'true':undefined} onClick={()=>open(row.provider_id)}>
            <span className={styles.avatar}>{rowIcon(row)}</span>
            <span className={styles.threadText}>
              <strong>{surface==='comment'?t('ফেসবুক কমেন্ট','Facebook comment'):t('হোয়াটসঅ্যাপ ভয়েস কল','WhatsApp voice call')} <em>#{row.inquiry}</em></strong>
              <small>{surface==='comment'&&row.state!=='removed'&&row.body?row.body:interactionState(row.state,language)}</small>
            </span>
            <span className={styles.threadMeta}>
              <time dateTime={row.observed_at}>{new Date(row.observed_at).toLocaleTimeString(locale,{timeZone:'Asia/Dhaka',hour:'2-digit',minute:'2-digit'})}</time>
              {(row.state==='ringing'||row.state==='open')&&<i className={styles.unreadDot} aria-label={interactionState(row.state,language)}/>}
            </span>
          </button>
        </li>)}
        {!items.length&&<li className={styles.listNote}>{t('বরাদ্দ করা কোনো রেকর্ড নেই','No assigned records')}</li>}
      </ul>
    </aside>

    <section className={styles.thread} data-skin={surface==='call'?'whatsapp':'messenger'} aria-label={current?(surface==='comment'?t('ফেসবুক কমেন্ট','Facebook comment'):t('হোয়াটসঅ্যাপ ভয়েস কল','WhatsApp voice call'))+' #'+current.inquiry:''}>
      {!current&&<p className={styles.status}>{t('বরাদ্দ করা কোনো রেকর্ড নেই','No assigned records')}</p>}
      {current&&<header className={styles.threadHead}>
        <button type="button" className={styles.back} onClick={()=>setMobileView('list')} aria-label={surface==='call'?t('কল ইতিহাস','Call history'):t('কমেন্ট থ্রেড','Comment threads')}><ArrowLeft size={18} aria-hidden="true"/></button>
        <span className={styles.avatar} data-channel={surface}>{rowIcon(current)}</span>
        <div className={styles.threadText}>
          <strong>{surface==='comment'?t('ফেসবুক কমেন্ট','Facebook comment'):t('হোয়াটসঅ্যাপ ভয়েস কল','WhatsApp voice call')} <em>#{current.inquiry}</em></strong>
          <small>{when(current.observed_at)}{surface==='comment'?' · '+t('পোস্ট','Post')+' '+(current.post??'—'):''}</small>
        </div>
        <span className={styles.stateChip} data-state={current.state}>{interactionState(current.state,language)}</span>
      </header>}
      {current&&(ringing||live)&&(current.provider_id===(live??ringing)!.provider_id)&&<div className={styles.callScreen} data-live={Boolean(live)} role="group" aria-label={t('হোয়াটসঅ্যাপ ভয়েস কল','WhatsApp voice call')}>
        <span className={styles.callAvatar} aria-hidden="true">{String((live??ringing)!.inquiry).charAt(0)}</span>
        <h3>{t('অনুসন্ধান','Inquiry')} #{(live??ringing)!.inquiry}</h3>
        <p>{t('হোয়াটসঅ্যাপ ভয়েস কল','WhatsApp voice call')} · {live?elapsed(live.observed_at):t('ইনকামিং রিং','Incoming ring')}</p>
        <time dateTime={(live??ringing)!.observed_at}>{when((live??ringing)!.observed_at)}</time>
        {live?<div className={styles.callActions}>{muteButton}{hangupButton(live)}</div>
          :<div className={styles.callActions}>{declineButton(ringing!)}{answerButton(ringing!)}</div>}
      </div>}
      {current&&!((ringing||live)&&current.provider_id===(live??ringing)!.provider_id)&&<ol className={styles.messages} aria-label={surface==='call'?t('কল ইতিহাস','Call history'):t('কমেন্ট থ্রেড','Comment threads')}>
        <li className={styles.day} aria-hidden="true"><span>{when(current.observed_at)}</span></li>
        {surface==='comment'&&<>
          <li data-direction="inbound"><div className={styles.bubble}>
            <small className={styles.bubbleTag}>{t('কমেন্ট','Comment')} {current.provider_id}{current.parent?' · '+t('মূল কমেন্ট','Parent')+' '+current.parent:''}</small>
            {current.state!=='removed'&&current.body?<p>{current.body}</p>:<p>{interactionState(current.state,language)}</p>}
            <span className={styles.meta}><time dateTime={current.observed_at}>{new Date(current.observed_at).toLocaleTimeString(locale,{timeZone:'Asia/Dhaka',hour:'2-digit',minute:'2-digit'})}</time></span>
          </div></li>
          {current.last_action&&<li data-direction="outbound"><div className={styles.bubble}>
            <small className={styles.bubbleTag}><CornerDownRight size={12} aria-hidden="true"/> {t('উত্তর','Reply')}</small>
            <p>{interactionState(current.last_action,language)}</p>
          </div></li>}
        </>}
        {surface==='call'&&<li data-direction={current.state==='missed'?'inbound':'outbound'}><div className={styles.bubble}>
          <small className={styles.bubbleTag}>{t('হোয়াটসঅ্যাপ ভয়েস কল','WhatsApp voice call')}</small>
          <p>{interactionState(current.state,language)}{current.last_action?' · '+interactionState(current.last_action,language):''}</p>
          <span className={styles.meta}><time dateTime={current.observed_at}>{new Date(current.observed_at).toLocaleTimeString(locale,{timeZone:'Asia/Dhaka',hour:'2-digit',minute:'2-digit'})}</time></span>
        </div></li>}
        {surface==='call'&&current.state==='ringing'&&!ringing&&<li className={styles.day}><span className={styles.rowActions}>{declineButton(current)}{answerButton(current)}</span></li>}
        {surface==='call'&&current.state==='active'&&activeCall===current.provider_id&&!live&&<li className={styles.day}><span className={styles.rowActions}>{muteButton}{hangupButton(current)}</span></li>}
      </ol>}
      {current&&surface==='comment'&&['open','edited'].includes(current.state)&&<form className={styles.composer} data-busy={busy} onSubmit={event=>{
        event.preventDefault();
        if(draft.id!==current.provider_id||!draft.text.trim())return;
        void perform(async()=>{
          await send({surface,id:current.provider_id,action:'reply',key:draft.key,body:draft.text});
          setDraft({id:'',text:'',key:''});
        });
      }}>
        <div className={styles.composerRow}>
          <label className={styles.field}>
            <span className={styles.srOnly}>{t('পাবলিক উত্তর · ফেসবুক পেজ','Public reply · Facebook Page')}</span>
            <textarea rows={1} placeholder={t('পাবলিক উত্তর · ফেসবুক পেজ','Public reply · Facebook Page')} maxLength={1900} value={draft.id===current.provider_id?draft.text:''} onChange={event=>
              setDraft({id:current.provider_id,text:event.target.value,key:crypto.randomUUID()})}/>
          </label>
          <button type="submit" className={styles.send} aria-label={t('পাবলিক উত্তর পাঠান','Send public reply')} title={t('পাবলিক উত্তর পাঠান','Send public reply')} disabled={busy||draft.id!==current.provider_id||!draft.text.trim()}><SendHorizontal size={20} aria-hidden="true"/></button>
        </div>
      </form>}
    </section>
  </div>;
}
