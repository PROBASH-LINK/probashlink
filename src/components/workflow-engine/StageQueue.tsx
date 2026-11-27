'use client';
import {useState,type FormEvent} from 'react';
import Link from 'next/link';
import {AlertTriangle,ChevronDown,History,RefreshCw,X} from 'lucide-react';
import {parsePassport,parseQueue,parseStageUpdate,primaryStageAction,secondaryStageActions,statusLabels,statusTones,stageStatuses,type PassportDetail,type PassportEvent,type QueueItem,type QueueSnapshot,type StageAction,type StageCatalogEntry,type StageStatus} from '@/lib/workflow-engine/contracts';
import {samplePassport} from '@/lib/workflow-engine/sample-data';
import type {EngineMode} from '@/lib/workflow-engine/server-types';
import {describeError,EngineRequestError,getEngine,kindLabels,postEngine,requestId,sampleNotice,sourceLabels,useBoardText} from './shared';
import s from './workflow-engine.module.css';

type Props={mode:EngineMode;company:string;agencyName:string;entry:StageCatalogEntry;legacyFee:boolean;initial:QueueSnapshot;sampleAll?:QueueItem[]};
type Editor={item:QueueItem;action:StageAction};

/** One stage's queue: the only place a stage is updated. One accent action per row; everything else behind a menu. */
export default function StageQueue({mode,company,agencyName,entry,legacyFee,initial,sampleAll}:Props){
 const {t,label,n,date,stage}=useBoardText();
 const [items,setItems]=useState<QueueItem[]>(initial.items);
 const [nextCursor,setNextCursor]=useState<number|null>(initial.nextCursor);
 const [status,setStatus]=useState<'open'|'all'|StageStatus>('open');
 const [search,setSearch]=useState('');
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState<{tone:'red'|'green'|'muted';text:string}|null>(null);
 const [editor,setEditor]=useState<Editor|null>(null);
 const [detail,setDetail]=useState<PassportDetail|null>(null);
 const [localEvents,setLocalEvents]=useState<Record<string,PassportEvent[]>>({});
 const canEdit=initial.canEdit&&entry.kind==='processing';

 async function load(nextStatus:typeof status,nextSearch:string,cursor?:number){
  setBusy(true);setMessage(null);
  try{
   if(mode==='sample'){
    const all=sampleAll??initial.items;
    const needle=nextSearch.trim().toLowerCase();
    const filtered=all.filter(item=>nextStatus==='all'||(nextStatus==='open'?['pending','scheduled','in_progress'].includes(item.status):item.status===nextStatus))
     .filter(item=>!needle||item.passportNo.toLowerCase().includes(needle)||item.candidateName.toLowerCase().includes(needle));
    setItems(filtered);setNextCursor(null);
   }else{
    const params:Record<string,string>={action:'queue',company,stage:entry.key,status:nextStatus};
    if(nextSearch.trim())params.search=nextSearch.trim();
    if(cursor)params.cursor=String(cursor);
    const page=parseQueue(await getEngine(params),company,entry.key);
    setItems(previous=>cursor?[...previous,...page.items]:page.items);setNextCursor(page.nextCursor);
   }
  }catch(error){setMessage({tone:'red',text:error instanceof EngineRequestError?describeError(error.code,t):t('রেকর্ড লোড হয়নি।','Records did not load.')});}
  finally{setBusy(false);}
 }
 function filter(event:FormEvent<HTMLFormElement>){event.preventDefault();void load(status,search);}

 async function apply(target:Editor,scheduledFor:string|null,note:string|null){
  setBusy(true);setMessage(null);
  try{
   if(mode==='sample'){
    if(target.action.needsDate&&!scheduledFor)throw new EngineRequestError(400,'SCHEDULE_DATE_REQUIRED');
    if((target.action.needsNote||target.item.status==='done')&&!note?.trim())throw new EngineRequestError(400,'NOTE_REQUIRED');
    const now=new Date().toISOString();
    const next:QueueItem={...target.item,status:target.action.next,scheduledFor:target.action.next==='scheduled'?scheduledFor:(scheduledFor??null),note:note?.trim()||target.item.note,revision:target.item.revision+1,statusSince:now,updatedAt:now,overdue:false};
    setItems(previous=>previous.map(item=>item.stateId===next.stateId?next:item));
    setLocalEvents(previous=>({...previous,[target.item.passportId]:[{id:Date.now(),stage:entry.key,previousStatus:target.item.status,status:next.status,previousScheduledFor:target.item.scheduledFor,scheduledFor:next.scheduledFor,note:note?.trim()||null,actor:null,source:'board',at:now},...(previous[target.item.passportId]??[])]}));
    setMessage({tone:'muted',text:t('নমুনা তালিকায় বদলানো হলো; Central-এ কিছু লেখা হয়নি।','Changed on the sample list; nothing was written to Central.')});
   }else{
    const result=parseStageUpdate(await postEngine({action:'stage_update',company,passportId:target.item.passportId,stage:entry.key,expectedRevision:target.item.revision,status:target.action.next,scheduledFor:scheduledFor||null,note:note?.trim()||null,requestId:requestId()}));
    setItems(previous=>previous.map(item=>item.stateId===target.item.stateId?{...item,status:result.state.status,scheduledFor:result.state.scheduledFor,note:result.state.note,revision:result.state.revision,statusSince:result.state.statusSince,updatedAt:result.state.statusSince,overdue:false}:item));
    setMessage({tone:'green',text:result.legacySynced?t('সংরক্ষিত; AL ISLAH-এর পুরোনো পেজও হালনাগাদ হয়েছে।','Saved; the AL ISLAH legacy page is updated too.'):t('সংরক্ষিত।','Saved.')});
   }
   setEditor(null);
  }catch(error){setMessage({tone:'red',text:error instanceof EngineRequestError?describeError(error.code,t):t('সংরক্ষণ নিশ্চিত হয়নি।','The save is unconfirmed.')});}
  finally{setBusy(false);}
 }
 function start(item:QueueItem,action:StageAction){
  if(action.needsDate||action.needsNote||item.status==='done'){setEditor({item,action});return;}
  void apply({item,action},item.scheduledFor,null);
 }
 async function openHistory(item:QueueItem){
  setBusy(true);setMessage(null);
  try{
   if(mode==='sample'){
    const base=samplePassport(company,item.passportId);
    if(!base)throw new EngineRequestError(404,'NOT_FOUND');
    setDetail({...base,events:[...(localEvents[item.passportId]??[]),...base.events]});
   }else setDetail(parsePassport(await getEngine({action:'passport',company,id:item.passportId}),company));
  }catch(error){setMessage({tone:'red',text:error instanceof EngineRequestError?describeError(error.code,t):t('ইতিহাস লোড হয়নি।','History did not load.')});}
  finally{setBusy(false);}
 }

 return <div className={s.root}>
  {mode==='sample'&&<p className={s.banner} role="status"><AlertTriangle size={16}/><span><strong>{t('নমুনা','Sample')}</strong> · {label(sampleNotice)}</span></p>}
  <section className={s.panel} aria-labelledby="queue-title">
   <div className={s.panelHead}>
    <div><h2 id="queue-title">{stage(entry)} · {agencyName}</h2><p>{label(kindLabels[entry.kind])}{legacyFee?` · ${t('এই ধাপের ফি ও status পুরোনো পেজ থেকে আসে','fee and status of this stage come from the legacy page')}`:entry.kind==='paid_service'?` · ${t('status central service order থেকে আসে','status follows the central service order')}`:''} · <Link className={s.link} href={`/admin/workflow/${company}`}>{t('বোর্ডে ফিরুন','Back to the board')}</Link></p></div>
   </div>
   <form className={s.toolbar} onSubmit={filter}>
    <select aria-label={t('অবস্থা','Status')} value={status} onChange={event=>{const value=event.target.value as typeof status;setStatus(value);void load(value,search);}}>
     <option value="open">{t('খোলা (অপেক্ষমাণ, নির্ধারিত, চলছে)','Open (pending, scheduled, in progress)')}</option>
     <option value="all">{t('সব','All')}</option>
     {stageStatuses.map(value=><option key={value} value={value}>{label(statusLabels[value])}</option>)}
    </select>
    <input value={search} onChange={event=>setSearch(event.target.value)} maxLength={80} placeholder={t('পাসপোর্ট নম্বর বা নাম','Passport number or name')} aria-label={t('খুঁজুন','Search')}/>
    <button className={s.button} type="submit" disabled={busy}><RefreshCw size={14} className={busy?'animate-spin':''}/>{t('দেখান','Show')}</button>
    <span className={s.quiet}>{n(items.length)} {t('টি','rows')}{nextCursor?'+':''}</span>
   </form>
   {message&&<p className={s.status} role="status" data-tone={message.tone==='muted'?undefined:message.tone}>{message.text}</p>}
   {items.length===0?<div className={s.empty}><p>{t('এই ফিল্টারে কোনো পাসপোর্ট নেই।','No passports match this filter.')}</p></div>:
   <div className={s.tableWrap}><table className={s.table} data-compact="">
    <thead><tr><th>{t('পাসপোর্ট','Passport')}</th><th>{t('অবস্থা','Status')}</th><th>{t('তারিখ','Date')}</th><th>{t('নোট','Note')}</th><th>{t('স্টাফ','Staff')}</th><th>{t('থেকে','Since')}</th><th/></tr></thead>
    <tbody>{items.map(item=>{
     const primary=primaryStageAction(item.status,entry.kind);
     const more=secondaryStageActions(item.status,entry.kind);
     return <tr key={item.stateId}>
      <td><div className={s.rowMain}><strong>{item.passportNo}</strong><small>{item.candidateName}</small></div></td>
      <td><span className={s.pill} data-tone={statusTones[item.status]}>{label(statusLabels[item.status])}</span>{item.overdue&&<> <span className={s.pill} data-tone="red">{t('তারিখ পার','Overdue')}</span></>}</td>
      <td>{item.scheduledFor?date(item.scheduledFor):'—'}</td>
      <td className={s.quiet} title={item.note??undefined}>{item.note?item.note.length>48?item.note.slice(0,48)+'…':item.note:'—'}</td>
      <td className={s.quiet}>{item.staffName??'—'}</td>
      <td className={s.quiet}>{date(item.statusSince)}</td>
      <td><div className={s.actions}>
       <button className={s.button} type="button" onClick={()=>openHistory(item)} aria-label={t('ইতিহাস','History')} title={t('ইতিহাস','History')}><History size={14}/></button>
       {canEdit&&primary&&<button className={s.primary} type="button" disabled={busy} onClick={()=>start(item,primary)}>{label([primary.bn,primary.en])}</button>}
       {canEdit&&more.length>0&&<details className={s.menu}><summary className={s.button} aria-label={t('আরও','More')}><ChevronDown size={14}/></summary>
        <div className={s.menuList}>{more.map(action=><button key={action.next+action.en} type="button" onClick={event=>{(event.currentTarget.closest('details') as HTMLDetailsElement|null)?.removeAttribute('open');start(item,action);}}>{label([action.bn,action.en])}</button>)}</div></details>}
      </div></td>
     </tr>;})}</tbody>
   </table></div>}
   {nextCursor!==null&&<div className={s.toolbar}><button className={s.button} type="button" disabled={busy} onClick={()=>load(status,search,nextCursor)}>{t('আরও দেখান','Load more')}</button></div>}
   {editor&&<Editor key={editor.item.stateId+':'+editor.action.next} editor={editor} busy={busy} onCancel={()=>setEditor(null)} onSubmit={(scheduledFor,note)=>apply(editor,scheduledFor,note)}/>}
   {detail&&<div className={s.drawer} aria-live="polite">
    <div className={s.drawerHead}><h3>{detail.passport.passportNo} · {detail.passport.candidateName}</h3><button className={s.button} type="button" onClick={()=>setDetail(null)}><X size={14}/>{t('বন্ধ','Close')}</button></div>
    <div className={s.grid2}>
     <div><h4 className={s.quiet} style={{margin:'0 0 6px',textTransform:'uppercase',letterSpacing:'.3px',fontSize:10}}>{t('সব ধাপ','All stages')}</h4>
      <ul className={s.timeline}>{detail.stages.map(st=><li key={st.stage}><span>{stage(st)}</span><span><span className={s.pill} data-tone={statusTones[st.status]}>{label(statusLabels[st.status])}</span> {st.scheduledFor?date(st.scheduledFor):''} {st.note?<span className={s.quiet}>· {st.note}</span>:null}</span></li>)}</ul></div>
     <div><h4 className={s.quiet} style={{margin:'0 0 6px',textTransform:'uppercase',letterSpacing:'.3px',fontSize:10}}>{t('ইতিহাস (কে, কখন, কী থেকে কী)','History (who, when, from what to what)')}</h4>
      <ul className={s.timeline}>{detail.events.slice(0,60).map(event=><li key={event.id}><time dateTime={event.at}>{date(event.at)}</time><span>{stage(detail.stages.find(st=>st.stage===event.stage)??{labelBn:event.stage,labelEn:event.stage})}: {event.previousStatus?label(statusLabels[event.previousStatus]):'—'} → <strong>{label(statusLabels[event.status])}</strong>{event.scheduledFor?` (${date(event.scheduledFor)})`:''} <span className={s.quiet}>· {label(sourceLabels[event.source]??[event.source,event.source])}{event.actor?` · ${event.actor.slice(0,8)}`:''}{event.note?` · ${event.note}`:''}</span></span></li>)}</ul></div>
    </div>
   </div>}
  </section>
 </div>;
}

function Editor({editor,busy,onCancel,onSubmit}:{editor:Editor;busy:boolean;onCancel:()=>void;onSubmit:(scheduledFor:string|null,note:string|null)=>void}){
 const {t,label}=useBoardText();
 const needsNote=Boolean(editor.action.needsNote)||editor.item.status==='done';
 const [scheduledFor,setScheduledFor]=useState(editor.item.scheduledFor??'');
 const [note,setNote]=useState('');
 return <form className={s.editor} onSubmit={event=>{event.preventDefault();onSubmit(editor.action.needsDate?scheduledFor||null:editor.action.next==='scheduled'?scheduledFor||null:null,note||null);}}>
  <strong>{editor.item.passportNo} · {label([editor.action.bn,editor.action.en])}</strong>
  <div className={s.editorRow}>
   {editor.action.needsDate&&<label className={s.field}>{t('তারিখ','Date')}<input type="date" required value={scheduledFor} onChange={event=>setScheduledFor(event.target.value)}/></label>}
   <label className={`${s.field} ${s.wide}`} style={{flex:1}}>{needsNote?t('কারণ (বাধ্যতামূলক)','Reason (required)'):t('নোট (ঐচ্ছিক)','Note (optional)')}<textarea required={needsNote} maxLength={500} value={note} onChange={event=>setNote(event.target.value)}/></label>
  </div>
  <div className={s.actions}><button className={s.button} type="button" onClick={onCancel}>{t('বাতিল','Cancel')}</button><button className={s.primary} type="submit" disabled={busy}>{t('সংরক্ষণ','Save')}</button></div>
 </form>;
}
