'use client';
import {Fragment,useState,type FormEvent,type ReactNode} from 'react';
import Link from 'next/link';
import {AlertTriangle,ChevronDown,History,X} from 'lucide-react';
import {parsePassport,parseQueue,parseStageUpdate,primaryStageAction,secondaryStageActions,statusLabels,statusTones,type PassportDetail,type PassportEvent,type QueueItem,type QueueSnapshot,type StageAction,type StageCatalogEntry,type StageCount,type StageStatus} from '@/lib/workflow-engine/contracts';
import {samplePassport} from '@/lib/workflow-engine/sample-data';
import type {EngineMode} from '@/lib/workflow-engine/server-types';
import {describeError,EngineRequestError,getEngine,kindLabels,postEngine,requestId,sampleNotice,sourceLabels,useBoardText} from './shared';
import s from './workflow-engine.module.css';

type OpenStatus='scheduled'|'in_progress'|'pending';
type Lists=Record<OpenStatus,QueueItem[]>;
type Filter='open'|'all'|StageStatus;
type Props={mode:EngineMode;company:string;agencyName:string;entry:StageCatalogEntry;legacyFee:boolean;counts:StageCount|undefined;today:string;
 initial:{scheduled:QueueSnapshot;inProgress:QueueSnapshot;pending:QueueSnapshot};sampleAll?:QueueItem[]};
type Editor={item:QueueItem;action:StageAction};
const openStatuses:OpenStatus[]=['scheduled','in_progress','pending'];

/** One stage's queue, the only place a stage is updated. The Open view reads scheduled, in-progress and pending
 * separately through the existing queue read and groups them: past their date, today, later, in progress, pending. */
export default function StageQueue({mode,company,agencyName,entry,legacyFee,counts,today,initial,sampleAll}:Props){
 const {t,label,n,date,stage}=useBoardText();
 const [lists,setLists]=useState<Lists>({scheduled:initial.scheduled.items,in_progress:initial.inProgress.items,pending:initial.pending.items});
 const [pendingCursor,setPendingCursor]=useState<number|null>(initial.pending.nextCursor);
 const [flat,setFlat]=useState<{items:QueueItem[];cursor:number|null}|null>(null);
 const [filter,setFilter]=useState<Filter>('open');
 const [search,setSearch]=useState('');
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState<{tone:'red'|'green'|'muted';text:string}|null>(null);
 const [editor,setEditor]=useState<Editor|null>(null);
 const [detail,setDetail]=useState<PassportDetail|null>(null);
 const [selected,setSelected]=useState<string|null>(null);
 const [localEvents,setLocalEvents]=useState<Record<string,PassportEvent[]>>({});
 const canEdit=initial.pending.canEdit&&entry.kind==='processing';

 async function fetchPage(status:Filter,needle:string,cursor?:number):Promise<{items:QueueItem[];cursor:number|null}>{
  if(mode==='sample'){
   const all=sampleAll??[];const q=needle.trim().toLowerCase();
   return {items:all.filter(item=>status==='all'||(status==='open'?(openStatuses as string[]).includes(item.status):item.status===status)).filter(item=>!q||item.passportNo.toLowerCase().includes(q)||item.candidateName.toLowerCase().includes(q)),cursor:null};
  }
  const params:Record<string,string>={action:'queue',company,stage:entry.key,status};
  if(needle.trim())params.search=needle.trim();
  if(cursor)params.cursor=String(cursor);
  const page=parseQueue(await getEngine(params),company,entry.key);
  return {items:page.items,cursor:page.nextCursor};
 }
 async function show(nextFilter:Filter,needle:string){
  setBusy(true);setMessage(null);setEditor(null);
  try{
   if(nextFilter==='open'&&!needle.trim()){
    const [sc,ip,pe]=await Promise.all(openStatuses.map(st=>fetchPage(st,'')));
    setLists({scheduled:sc.items,in_progress:ip.items,pending:pe.items});setPendingCursor(pe.cursor);setFlat(null);
   }else setFlat(await fetchPage(nextFilter,needle));
  }catch(error){setMessage({tone:'red',text:error instanceof EngineRequestError?describeError(error.code,t):t('রেকর্ড লোড হয়নি।','Records did not load.')});}
  finally{setBusy(false);}
 }
 async function more(){
  setBusy(true);
  try{
   if(flat){const page=await fetchPage(filter,search,flat.cursor??undefined);setFlat({items:[...flat.items,...page.items],cursor:page.cursor});}
   else{const page=await fetchPage('pending','',pendingCursor??undefined);setLists(prev=>({...prev,pending:[...prev.pending,...page.items]}));setPendingCursor(page.cursor);}
  }catch(error){setMessage({tone:'red',text:error instanceof EngineRequestError?describeError(error.code,t):t('রেকর্ড লোড হয়নি।','Records did not load.')});}
  finally{setBusy(false);}
 }
 function pick(next:Filter){setFilter(next);void show(next,search);}
 function submitSearch(event:FormEvent<HTMLFormElement>){event.preventDefault();void show(filter,search);}

 function replace(next:QueueItem){
  if(flat){setFlat({...flat,items:flat.items.map(item=>item.stateId===next.stateId?next:item)});return;}
  setLists(prev=>{
   const out:Lists={scheduled:prev.scheduled.filter(i=>i.stateId!==next.stateId),in_progress:prev.in_progress.filter(i=>i.stateId!==next.stateId),pending:prev.pending.filter(i=>i.stateId!==next.stateId)};
   if((openStatuses as string[]).includes(next.status))out[next.status as OpenStatus]=[next,...out[next.status as OpenStatus]];
   return out;
  });
 }
 async function apply(target:Editor,scheduledFor:string|null,note:string|null){
  setBusy(true);setMessage(null);
  try{
   let next:QueueItem;let text:string;
   if(mode==='sample'){
    if(target.action.needsDate&&!scheduledFor)throw new EngineRequestError(400,'SCHEDULE_DATE_REQUIRED');
    if((target.action.needsNote||target.item.status==='done')&&!note?.trim())throw new EngineRequestError(400,'NOTE_REQUIRED');
    const now=new Date().toISOString();
    next={...target.item,status:target.action.next,scheduledFor:target.action.next==='scheduled'?scheduledFor:(scheduledFor??null),note:note?.trim()||target.item.note,revision:target.item.revision+1,statusSince:now,updatedAt:now,overdue:false};
    setLocalEvents(prev=>({...prev,[target.item.passportId]:[{id:Date.now(),stage:entry.key,previousStatus:target.item.status,status:next.status,previousScheduledFor:target.item.scheduledFor,scheduledFor:next.scheduledFor,note:note?.trim()||null,actor:null,source:'board',at:now},...(prev[target.item.passportId]??[])]}));
    text=t('নমুনা তালিকায় বদলানো হলো; Central-এ কিছু লেখা হয়নি।','Changed on the sample list; nothing was written to Central.');
   }else{
    const result=parseStageUpdate(await postEngine({action:'stage_update',company,passportId:target.item.passportId,stage:entry.key,expectedRevision:target.item.revision,status:target.action.next,scheduledFor:scheduledFor||null,note:note?.trim()||null,requestId:requestId()}));
    next={...target.item,status:result.state.status,scheduledFor:result.state.scheduledFor,note:result.state.note,revision:result.state.revision,statusSince:result.state.statusSince,updatedAt:result.state.statusSince,overdue:false};
    text=result.legacySynced?t('সংরক্ষিত; AL ISLAH-এর পুরোনো পেজও হালনাগাদ হয়েছে।','Saved; the AL ISLAH legacy page is updated too.'):t('সংরক্ষিত।','Saved.');
   }
   replace(next);
   const left=!flat&&!(openStatuses as string[]).includes(next.status);
   setMessage({tone:mode==='sample'?'muted':'green',text:left?`${target.item.candidateName}: ${label(statusLabels[next.status])}. ${text}`:text});
   setEditor(null);
  }catch(error){setMessage({tone:'red',text:error instanceof EngineRequestError?describeError(error.code,t):t('সংরক্ষণ নিশ্চিত হয়নি।','The save is unconfirmed.')});}
  finally{setBusy(false);}
 }
 function start(item:QueueItem,action:StageAction){
  if(action.needsDate||action.needsNote||item.status==='done'){setEditor({item,action});return;}
  void apply({item,action},item.scheduledFor,null);
 }
 async function open(item:QueueItem){
  setSelected(item.passportId);setMessage(null);
  try{
   if(mode==='sample'){
    const base=samplePassport(company,item.passportId);
    if(!base)throw new EngineRequestError(404,'NOT_FOUND');
    setDetail({...base,events:[...(localEvents[item.passportId]??[]),...base.events]});
   }else setDetail(parsePassport(await getEngine({action:'passport',company,id:item.passportId}),company));
  }catch(error){setSelected(null);setMessage({tone:'red',text:error instanceof EngineRequestError?describeError(error.code,t):t('ইতিহাস লোড হয়নি।','History did not load.')});}
 }

 const days=(d:string)=>Math.round((Date.parse(today)-Date.parse(d))/86400000);
 const dateChip=(item:QueueItem):ReactNode=>{
  if(item.status!=='scheduled'||!item.scheduledFor)return null;
  if(item.scheduledFor<today)return <span className={s.pill} data-tone="red">{n(days(item.scheduledFor))} {t('দিন পার','days over')}</span>;
  if(item.scheduledFor===today)return <span className={s.pill} data-tone="amber">{t('আজ','Today')}</span>;
  return null;
 };
 const row=(item:QueueItem)=>{
  const primary=primaryStageAction(item.status,entry.kind);
  const others=secondaryStageActions(item.status,entry.kind);
  return <Fragment key={item.stateId}>
   <div className={s.qRow} role="row" aria-selected={selected===item.passportId} tabIndex={0} onClick={()=>open(item)} onKeyDown={event=>{if(event.key==='Enter'&&event.target===event.currentTarget)void open(item);}}>
    <div><strong>{item.candidateName}</strong><small>{item.passportNo}{item.staffName?` · ${item.staffName}`:''}</small></div>
    <span className={s.exceptions}><span className={s.pill} data-tone={statusTones[item.status]}>{label(statusLabels[item.status])}</span>{dateChip(item)}</span>
    <span className={s.qNote} title={item.note??undefined}>{item.note??'—'}</span>
    <span className={s.quiet}>{item.scheduledFor?date(item.scheduledFor):'—'}</span>
    <span className={s.quiet} title={t('এই অবস্থায় আছে','In this status since')}>{date(item.statusSince)}</span>
    <div className={s.actions} onClick={event=>event.stopPropagation()}>
     {canEdit&&primary&&<button className={s.primary} type="button" disabled={busy} onClick={()=>start(item,primary)}>{label([primary.bn,primary.en])}</button>}
     {canEdit&&others.length>0&&<details className={s.menu}><summary className={s.button} aria-label={t('আরও','More')}><ChevronDown size={14}/></summary>
      <div className={s.menuList}>{others.map(action=><button key={action.next+action.en} type="button" onClick={event=>{(event.currentTarget.closest('details') as HTMLDetailsElement|null)?.removeAttribute('open');start(item,action);}}>{label([action.bn,action.en])}</button>)}</div></details>}
     {!canEdit&&<button className={s.button} type="button" aria-label={t('ইতিহাস','History')} onClick={()=>open(item)}><History size={14}/></button>}
    </div>
   </div>
   {editor?.item.stateId===item.stateId&&<EditorForm key={editor.item.stateId+':'+editor.action.next} editor={editor} busy={busy} onCancel={()=>setEditor(null)} onSubmit={(scheduledFor,note)=>apply(editor,scheduledFor,note)}/>}
  </Fragment>;
 };
 const group=(title:string,items:QueueItem[],tone?:'red'|'amber')=>items.length>0&&<><div className={s.group} data-tone={tone}>{title} · {n(items.length)}</div>{items.map(row)}</>;

 const sched=[...lists.scheduled].sort((a,b)=>(a.scheduledFor??'9').localeCompare(b.scheduledFor??'9')||a.candidateName.localeCompare(b.candidateName));
 const past=sched.filter(i=>i.scheduledFor!==null&&i.scheduledFor<today);
 const now=sched.filter(i=>i.scheduledFor===today);
 const later=sched.filter(i=>!(i.scheduledFor!==null&&i.scheduledFor<=today));
 const chips:{key:Filter;bn:string;en:string;value:number|null}[]=[
  {key:'open',bn:'খোলা',en:'Open',value:counts?.open??null},{key:'scheduled',bn:'নির্ধারিত',en:'Scheduled',value:counts?.scheduled??null},
  {key:'in_progress',bn:'চলছে',en:'In progress',value:counts?.inProgress??null},{key:'pending',bn:'অপেক্ষমাণ',en:'Pending',value:counts?.pending??null},
  {key:'done',bn:'সম্পন্ন',en:'Done',value:counts?.done??null},{key:'failed',bn:'ব্যর্থ',en:'Failed',value:counts?.failed??null},
  {key:'not_applicable',bn:'প্রযোজ্য নয়',en:'Not applicable',value:counts?.notApplicable??null},{key:'all',bn:'সব',en:'All',value:null},
 ];
 const visibleChips=chips.filter(chip=>chip.key==='open'||chip.key==='all'||chip.value===null||chip.value>0||chip.key===filter);
 const empty=flat?flat.items.length===0:lists.scheduled.length+lists.in_progress.length+lists.pending.length===0;
 const hasMore=flat?flat.cursor!==null:pendingCursor!==null;
 const done=detail?detail.stages.filter(st=>st.status==='done').length:0;
 const nextOpen=detail?.stages.find(st=>st.status!=='done'&&st.status!=='not_applicable');

 return <div className={s.root}>
  {mode==='sample'&&<p className={s.banner} role="status"><AlertTriangle size={16}/><span><strong>{t('নমুনা','Sample')}</strong> · {label(sampleNotice)}</span></p>}
  <div className={s.pageHead}>
   <div className={s.rowMain}><h1 id="queue-title">{stage(entry)}</h1>
    <span className={s.quiet}>{agencyName} · {label(kindLabels[entry.kind])}{legacyFee?` · ${t('এই ধাপের ফি ও status পুরোনো পেজ থেকে আসে','fee and status of this stage come from the legacy page')}`:entry.kind==='paid_service'?` · ${t('status central service order থেকে আসে','status follows the central service order')}`:''}</span></div>
   <span style={{flex:1}}/>
   <Link className={s.link} href={`/admin/workflow/${company}`}>{t('বোর্ডে ফিরুন','Back to the board')}</Link>
  </div>
  <section className={s.panel} aria-labelledby="queue-title">
   <form className={s.toolbar} style={{paddingTop:12}} onSubmit={submitSearch}>
    <input value={search} onChange={event=>setSearch(event.target.value)} maxLength={80} placeholder={t('পাসপোর্ট নম্বর বা নাম','Passport number or name')} aria-label={t('খুঁজুন','Search')}/>
    <div className={s.chips} role="group" aria-label={t('অবস্থা','Status')}>
     {visibleChips.map(chip=><button key={chip.key} type="button" className={s.chip} aria-pressed={filter===chip.key} disabled={busy} onClick={()=>pick(chip.key)}>{t(chip.bn,chip.en)}{chip.value!==null?` ${n(chip.value)}`:''}</button>)}
    </div>
   </form>
   {message&&<p className={s.status} role="status" data-tone={message.tone==='muted'?undefined:message.tone}>{message.text}</p>}
   <div className={s.queueLayout} data-open={detail?'':undefined}>
    <div role="grid" aria-labelledby="queue-title">
     {empty?<div className={s.empty}><p>{t('এই ফিল্টারে কোনো পাসপোর্ট নেই।','No passports match this filter.')}</p></div>:
      flat?flat.items.map(row):<>
       {group(t('তারিখ পার','Past their date'),past,'red')}
       {group(t('আজ','Today'),now,'amber')}
       {group(t('পরে নির্ধারিত','Scheduled later'),later)}
       {group(t('চলছে','In progress'),lists.in_progress)}
       {lists.pending.length>0&&<><div className={s.group}>{t('অপেক্ষমাণ','Pending')} · {n(counts?.pending??lists.pending.length)}</div>{lists.pending.map(row)}</>}
      </>}
     {hasMore&&<div className={s.toolbar} style={{paddingTop:12}}><button className={s.button} type="button" disabled={busy} onClick={more}>{t('আরও দেখান','Load more')}</button></div>}
    </div>
    {detail&&<aside className={s.side} aria-live="polite" aria-label={detail.passport.candidateName}>
     <div className={s.drawerHead}><h3>{detail.passport.candidateName}</h3><button className={s.button} type="button" aria-label={t('বন্ধ','Close')} onClick={()=>{setDetail(null);setSelected(null);}}><X size={14}/></button></div>
     <span className={s.quiet}>{detail.passport.passportNo} · {detail.passport.country}{detail.passport.staffName?` · ${t('স্টাফ','staff')} ${detail.passport.staffName}`:''}</span>
     <strong>{n(done)}/{n(detail.stages.length)} {t('সম্পন্ন','done')}{nextOpen?` · ${t('পরের খোলা ধাপ','next open stage')}: ${stage(nextOpen)}`:''}</strong>
     <ul className={s.journey}>{detail.stages.map(st=><li key={st.stage} aria-current={st.stage===entry.key?'step':undefined}><span>{stage(st)}</span><span><span className={s.pill} data-tone={statusTones[st.status]}>{label(statusLabels[st.status])}</span> {st.scheduledFor?date(st.scheduledFor):''} {st.note?<span className={s.quiet}>{st.note}</span>:null}</span></li>)}</ul>
     <strong style={{fontSize:12}}>{t('ইতিহাস','History')}</strong>
     <HistoryList events={detail.events} stages={detail.stages}/>
    </aside>}
   </div>
  </section>
 </div>;
}

/** Newest first; the backfill and intake rows written on one day collapse into one line so the human entries stand out. */
function HistoryList({events,stages}:{events:PassportEvent[];stages:PassportDetail['stages']}){
 const {t,label,n,date,stage}=useBoardText();
 const [expanded,setExpanded]=useState(false);
 const machine=events.filter(event=>event.source==='backfill'||event.source==='intake');
 const human=events.filter(event=>event.source!=='backfill'&&event.source!=='intake');
 const line=(event:PassportEvent)=><li key={event.id}><time dateTime={event.at}>{date(event.at)}</time><span>{stage(stages.find(st=>st.stage===event.stage)??{labelBn:event.stage,labelEn:event.stage})}: {event.previousStatus?label(statusLabels[event.previousStatus]):'—'} → <strong>{label(statusLabels[event.status])}</strong>{event.scheduledFor?` (${date(event.scheduledFor)})`:''} <span className={s.quiet}>· {label(sourceLabels[event.source]??[event.source,event.source])}{event.actor?` · ${event.actor.slice(0,8)}`:''}{event.note?` · ${event.note}`:''}</span></span></li>;
 return <ul className={s.timeline}>
  {human.slice(0,60).map(line)}
  {machine.length>0&&(expanded?machine.map(line):<li><time dateTime={machine[0].at}>{date(machine[0].at)}</time><button type="button" className={s.link} style={{border:0,background:'none',padding:0,textAlign:'left',cursor:'pointer'}} onClick={()=>setExpanded(true)}>{t('ব্যাকফিল ও নিবন্ধন','Backfill and intake')} · {n(machine.length)} {t('টি পরিবর্তন ▸','changes ▸')}</button></li>)}
 </ul>;
}

function EditorForm({editor,busy,onCancel,onSubmit}:{editor:Editor;busy:boolean;onCancel:()=>void;onSubmit:(scheduledFor:string|null,note:string|null)=>void}){
 const {t,label}=useBoardText();
 const needsNote=Boolean(editor.action.needsNote)||editor.item.status==='done';
 const [scheduledFor,setScheduledFor]=useState(editor.item.scheduledFor??'');
 const [note,setNote]=useState('');
 return <form className={s.editor} onSubmit={event=>{event.preventDefault();onSubmit(editor.action.needsDate?scheduledFor||null:editor.action.next==='scheduled'?scheduledFor||null:null,note||null);}}>
  <strong>{editor.item.candidateName} · {label([editor.action.bn,editor.action.en])}</strong>
  <div className={s.editorRow}>
   {editor.action.needsDate&&<label className={s.field}>{t('তারিখ','Date')}<input type="date" required value={scheduledFor} onChange={event=>setScheduledFor(event.target.value)}/></label>}
   <label className={s.field} style={{flex:1}}>{needsNote?t('কারণ (বাধ্যতামূলক)','Reason (required)'):t('নোট (ঐচ্ছিক)','Note (optional)')}<textarea required={needsNote} maxLength={500} value={note} onChange={event=>setNote(event.target.value)}/></label>
  </div>
  <div className={s.actions}><button className={s.button} type="button" onClick={onCancel}>{t('বাতিল','Cancel')}</button><button className={s.primary} type="submit" disabled={busy}>{t('সংরক্ষণ','Save')}</button></div>
 </form>;
}
