'use client';

import {useCallback,useEffect,useRef,useState} from 'react';
import {createClient} from '@/utils/supabase/client';
import {mockCallAudio,staffCallAudio,type CallAudio} from '@/lib/live-chat/official-meta-audio';
import type {CompanyId} from '@/lib/companies/catalog';
import styles from './customer-chat.module.css';

const endpoint='/api/customer-chat/mahmuda/mock';
type Interaction={surface:'comment'|'call';provider_id:string;inquiry:string;state:string;body:string|null;
  offer:string|null;post:string|null;parent:string|null;observed_at:string;last_action:string|null};
type MockAudio=Awaited<ReturnType<typeof mockCallAudio>>;

export default function OfficialMetaInteractions({surface,mock,company,language}:{
  surface:'comment'|'call';mock:boolean;company:CompanyId;language:'bn'|'en'
}){
  const [rows,setRows]=useState<Interaction[]>([]);
  const [draft,setDraft]=useState({id:'',text:'',key:''});
  const [busy,setBusy]=useState(false);
  const [muted,setMuted]=useState(false);
  const [audioOk,setAudioOk]=useState(false);
  const [error,setError]=useState(false);
  const [activeCall,setActiveCall]=useState('');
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
    if(!signal?.aborted)setRows(result.data as Interaction[]);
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
  return <div className={styles.inbox}>
    {surface==='call'&&<>
      <audio ref={audioElement}/>
      <div className={styles.mockControls}>
        <button type="button" disabled aria-describedby="outbound-call-status">{t('কল করুন','Start call')}</button>
        <small id="outbound-call-status">{t('Calling eligibility, settings ও গ্রাহকের অনুমতি যাচাই বাকি।',
          'Calling eligibility, settings and customer permission are unverified.')}</small>
        {mock&&<button type="button" disabled={busy||Boolean(activeCall)||items.some(row=>row.state==='ringing')} onClick={()=>void perform(async()=>{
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
        })}>{t('মক কল রিং করুন','Ring mock call')}</button>}
        {audioOk&&<strong role="status">{t('উভয় দিকে লোকাল টেস্ট অডিও পাওয়া গেছে','Test audio received on both local peers')}</strong>}
      </div>
    </>}
    {error&&<p role="alert">{t('কাজটি নিশ্চিত করা যায়নি। সর্বশেষ অবস্থা যাচাই করুন।','Action could not be confirmed. Check the latest status.')}</p>}
    {!items.length&&<p>{t('বরাদ্দ করা কোনো রেকর্ড নেই','No assigned records')}</p>}
    <ol aria-label={surface==='call'?t('কল ইতিহাস','Call history'):t('কমেন্ট থ্রেড','Comment threads')}>
      {items.map(row=><li key={row.provider_id}>
        <small>{surface==='comment'?t('Facebook কমেন্ট','Facebook comment'):t('WhatsApp ভয়েস কল','WhatsApp voice call')} · Inquiry #{row.inquiry}</small>
        <time dateTime={row.observed_at}>{new Date(row.observed_at).toLocaleString(language==='bn'?'bn-BD':'en-GB',{timeZone:'Asia/Dhaka'})}</time>
        <p>{row.state==='ringing'?t('ইনকামিং রিং','Incoming ring'):row.state}</p>
        {surface==='comment'&&<>
          <small>Post {row.post??'—'} · Parent {row.parent??'—'} · Comment {row.provider_id}</small>
          {row.state!=='removed'&&<p>{row.body}</p>}
          {row.last_action&&<small>{t('উত্তর','Reply')} · {row.last_action}</small>}
          {['open','edited'].includes(row.state)&&<form onSubmit={event=>{
            event.preventDefault();
            if(draft.id!==row.provider_id||!draft.text.trim())return;
            void perform(async()=>{
              await send({surface,id:row.provider_id,action:'reply',key:draft.key,body:draft.text});
              setDraft({id:'',text:'',key:''});
            });
          }}>
            <label>{t('পাবলিক উত্তর · Facebook Page','Public reply · Facebook Page')}
              <textarea maxLength={1900} value={draft.id===row.provider_id?draft.text:''} onChange={event=>
                setDraft({id:row.provider_id,text:event.target.value,key:crypto.randomUUID()})}/>
            </label>
            <button type="submit" disabled={busy||draft.id!==row.provider_id||!draft.text.trim()}>{t('পাবলিক উত্তর পাঠান','Send public reply')}</button>
          </form>}
        </>}
        {surface==='call'&&row.state==='ringing'&&<div className={styles.mockControls}>
          <button type="button" disabled={busy||!row.offer||Boolean(activeCall)} onClick={()=>void perform(async()=>{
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
          })}>{t('ধরুন','Answer')}</button>
          <button type="button" disabled={busy} onClick={()=>void perform(async()=>{
            await send({surface,id:row.provider_id,action:'reject',key:crypto.randomUUID()});
            fixture.current?.close();
          })}>{t('প্রত্যাখ্যান','Decline')}</button>
        </div>}
        {surface==='call'&&row.state==='active'&&activeCall===row.provider_id&&<div className={styles.mockControls}>
          <button type="button" aria-pressed={muted} onClick={()=>{
            const audio=mock?fixture.current:staffAudio.current;
            audio?.mute(!muted);setMuted(!muted);
          }}>{muted?t('মিউট বন্ধ করুন','Unmute'):t('মিউট','Mute')}</button>
          <button type="button" disabled={busy} onClick={()=>void perform(async()=>{
            await send({surface,id:row.provider_id,action:'terminate',key:crypto.randomUUID()});
            fixture.current?.close();staffAudio.current?.close();setActiveCall('');
          })}>{t('কল শেষ করুন','Hang up')}</button>
        </div>}
      </li>)}
    </ol>
  </div>;
}
