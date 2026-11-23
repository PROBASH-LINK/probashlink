'use client';
import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {useCallback,useEffect,useRef,useState} from 'react';
import type {TargetRole} from '@/lib/access-control/registry';
import type {AuditPage,AuditEvent} from '@/lib/audit-center/contract';
import {useMasterLanguage} from '@/components/master-dashboard/MasterDashboardPreferences';
import {useCentralData} from '@/components/central-dashboard/use-central-data';
import {RequestState} from '@/components/central-dashboard/CentralSections';
import type {Language} from '@/components/central-dashboard/central-ui';
import {defaults,label,number,parameters,text,type AuditChoice,type Cursor,type Filter} from './presentation';
import AuditFilters from './AuditFilters';
import {AuditSummary,Dialog,EventDetail,Events} from './AuditResults';
import s from './audit-center.module.css';

type Props={userId:string;choices:AuditChoice[];initialRole?:TargetRole;initialAgency?:string};
function Workspace({userId,role,agency,language,revision,refresh}:{userId:string;role:TargetRole;agency:string|null;language:Language;revision:number;refresh:()=>void}){
  const [filters,setFilters]=useState<Filter>(()=>defaults()),[cursors,setCursors]=useState<(Cursor|null)[]>([null]);
  const [view,setView]=useState<'timeline'|'table'>('timeline'),[open,setOpen]=useState<{id:string;revision:number}|null>(null);
  const [review,setReview]=useState<{id:string;revision:number}|null>(null),[saving,setSaving]=useState(false),[message,setMessage]=useState('');
  const active=useRef<AbortController|null>(null);
  useEffect(()=>()=>{active.current?.abort();active.current=null;},[revision]);
  const exportId=review?.revision===revision?review.id:'';
  const parametersForRead=parameters(role,agency,filters),cursor=cursors.at(-1);
  if(cursor){parametersForRead.set('cursorAt',cursor.at);parametersForRead.set('cursorId',cursor.id);}
  parametersForRead.set('limit','25');
  const url='/api/audit-center?'+parametersForRead.toString();
  const response=useCentralData(url,revision);
  const raw=response?.data as AuditPage|undefined;
  const data=response?.status===200&&raw?.userId===userId&&raw.role===role&&raw.agencyId===agency&&raw.from===filters.from&&raw.to===filters.to&&
    Array.isArray(raw.items)&&Array.isArray(raw.coverage)&&raw.summary?raw:null;
  function apply(next:Filter){active.current?.abort();active.current=null;setSaving(false);setOpen(null);setReview(null);setMessage('');setCursors([null]);setFilters(next);}
  function page(next:(Cursor|null)[]){setOpen(null);setMessage('');setReview(null);setCursors(next);}
  async function download(){
    if(!data?.canExport||!exportId||active.current)return;
    const controller=new AbortController();active.current=controller;setSaving(true);
    try{
      const r=await fetch('/api/audit-center/export',{method:'POST',credentials:'same-origin',cache:'no-store',signal:controller.signal,
        headers:{'content-type':'application/json'},body:JSON.stringify({filters:Object.fromEntries(parameters(role,agency,filters)),requestId:exportId,confirmed:true})});
      if(!r.ok||!r.headers.get('content-type')?.includes('text/csv')){
        if(r.status===401||r.status===403){setReview(null);refresh();}
        setMessage(r.status===401||r.status===403?'denied':r.status===409?'stale':r.status===413?'tooMany':'unsaved');return;
      }
      const content=await r.blob();
      if(controller.signal.aborted)return;
      const href=URL.createObjectURL(content),a=document.createElement('a');a.href=href;a.download='probashlink-audit-'+filters.from+'-'+filters.to+'.csv';
      document.body.append(a);a.click();a.remove();window.setTimeout(()=>URL.revokeObjectURL(href),1000);
      setReview(null);setMessage('saved');
    }catch{if(!controller.signal.aborted)setMessage('unsaved');}
    finally{if(active.current===controller){active.current=null;setSaving(false);}}
  }
  const messages={tooMany:['More than 500 events match. Close this review and narrow the filters.','৫০০টির বেশি ঘটনা মিলেছে। এই প্যানেল বন্ধ করে ফিল্টার সীমিত করুন।'],denied:['Export access is no longer available.','রপ্তানির অনুমতি বর্তমানে নেই।'],stale:['The export request changed. Close this review and check the current results.','রপ্তানির অনুরোধ পরিবর্তিত হয়েছে। প্যানেল বন্ধ করে বর্তমান ফল দেখুন।'],
    saved:['CSV download started.','CSV ডাউনলোড শুরু হয়েছে।'],unsaved:['Export could not be confirmed. Retry this request.','রপ্তানি নিশ্চিত করা যায়নি। একই অনুরোধ আবার চেষ্টা করুন।']} as const;
  const records=data&&['available','partial','empty'].includes(data.state);
  const staff=data?.summary.byStaff.map(g=>g.key).filter((v):v is string=>Boolean(v))??[];
  const current=open?.revision===revision&&data?.items.find(e=>e.id===open.id);
  const severity=response?.status===401?'signedOut':response?.status===403?'denied':'unavailable';
  const result=(m:string)=>messages[m as keyof typeof messages]&&text(language,messages[m as keyof typeof messages]);
  return <>
    {role==='master_admin'&&data&&<datalist id="audit-agencies">{data.summary.byAgency.map(g=>g.key&&<option key={g.key} value={g.key}/>)}</datalist>}
    <AuditFilters initial={filters} language={language} apply={apply} staff={staff}/>
    {!response?<RequestState state="loading" language={language}/>:!data?<RequestState state={severity} language={language} retry={refresh}/>:<>
      <AuditSummary data={data} language={language}/>
      {!records?<RequestState state={data.state==='denied'?'denied':'unavailable'} language={language} retry={refresh}/>:<section className={s.events}>
        <div className={s.scopeLine}><h2>{text(language,['Event history','ঘটনার ইতিহাস'])}</h2><div className={s.actions}>
          <button type="button" aria-pressed={view==='timeline'} onClick={()=>setView('timeline')}>{text(language,['Timeline','সময়ক্রম'])}</button>
          <button type="button" aria-pressed={view==='table'} onClick={()=>setView('table')}>{text(language,['Table','সারণি'])}</button>
          {data.canExport&&<button type="button" onClick={()=>{setMessage('');setSaving(false);setReview({id:crypto.randomUUID(),revision});}}>{text(language,['Export CSV','CSV রপ্তানি'])}</button>}</div></div>
        {message&&!exportId&&<p role="status" className={s.notice}>{result(message)}</p>}
        {data.items.length?<Events items={data.items} view={view} open={(e:AuditEvent)=>setOpen({id:e.id,revision})} language={language}/>:<p className={s.notice} role="status">{text(language,
          data.state==='partial'?['No matching events in the available sources.','প্রাপ্ত উৎসে মিলে এমন ঘটনা নেই।']:['No matching recorded events.','মিলে এমন নথিভুক্ত ঘটনা নেই।'])}</p>}
        {(data.hasMore||cursors.length>1)&&<div className={s.actions}><button type="button" disabled={cursors.length===1} onClick={()=>page(cursors.slice(0,-1))}>{text(language,['Previous page','আগের পাতা'])}</button>
          <span>{text(language,['Page','পাতা'])} {number(cursors.length,language)}</span><button type="button" disabled={!data.hasMore||!data.next}
            onClick={()=>{if(data.next)page([...cursors,data.next]);}}>{text(language,['Next page','পরের পাতা'])}</button></div>}
      </section>}
      {current&&<EventDetail item={current} close={()=>setOpen(null)} language={language}/>}
      {exportId&&data.canExport&&records&&<Dialog title={text(language,['Confirm audit export','অডিট রপ্তানি নিশ্চিত করুন'])} close={()=>{if(!saving){setReview(null);setMessage('');}}}>
        <p>{text(language,['Download the matching events (maximum 500). The export is recorded in the audit history.','সর্বোচ্চ ৫০০টি মিলে যাওয়া ঘটনা ডাউনলোড হবে। রপ্তানিটি অডিটের ইতিহাসে নথিভুক্ত হবে।'])}</p>
        <dl className={s.facts}><div><dt>{text(language,['Scope','পরিসর'])}</dt><dd>{label(role,language)} · {agency??text(language,['All authorized agencies','সব অনুমোদিত এজেন্সি'])}</dd></div>
          <div><dt>{text(language,['Dates in Dhaka','ঢাকার তারিখ'])}</dt><dd>{filters.from} – {filters.to}</dd></div>
          {(['staff','actorRole','module','action','outcome','q'] as const).filter(k=>filters[k]).map(k=><div key={k}><dt>{text(language,filterTitles[k])}</dt><dd>{filters[k]}</dd></div>)}</dl>
        {message&&<p role="status">{result(message)}</p>}<div className={s.actions}>
          <button autoFocus type="button" disabled={saving} onClick={()=>{setReview(null);setMessage('');}}>{text(language,['Cancel','বাতিল'])}</button>
          <button type="button" className={s.primary} disabled={saving} onClick={download}>{text(language,saving?['Preparing CSV…','CSV তৈরি হচ্ছে…']:['Confirm export','রপ্তানি নিশ্চিত করুন'])}</button></div></Dialog>}
    </>}
  </>;
}
const filterTitles={staff:['Staff account','কর্মীর অ্যাকাউন্ট'],actorRole:['Role at event time','ঘটনার সময়কার ভূমিকা'],module:['Module','বিভাগ'],
  action:['Event type','ঘটনার ধরন'],outcome:['Outcome','ফলাফল'],q:['Search','অনুসন্ধান']} as const;

export default function AuditCenter({userId,choices,initialRole,initialAgency}:Props){
  const {language,setLanguage}=useMasterLanguage(),router=useRouter();
  const roles=[...new Set(choices.map(v=>v.role))];
  const [chosenRole,setRole]=useState<TargetRole|''>(initialRole??(roles.length===1?roles[0]:''));
  const [chosenAgency,setAgency]=useState(initialAgency??''),[masterAgency,setMasterAgency]=useState(initialAgency??'');
  const [revision,setRevision]=useState(0);
  const refresh=useCallback(()=>{setRevision(v=>v+1);router.refresh();},[router]);
  useEffect(()=>{const recheck=()=>{if(document.visibilityState==='visible')refresh();};
    window.addEventListener('focus',recheck);window.addEventListener('pageshow',recheck);document.addEventListener('visibilitychange',recheck);
    const interval=window.setInterval(recheck,60000);
    return()=>{window.removeEventListener('focus',recheck);window.removeEventListener('pageshow',recheck);document.removeEventListener('visibilitychange',recheck);window.clearInterval(interval);};
  },[refresh]);
  const chosen=choices.filter(c=>c.role===chosenRole);
  const master=chosenRole==='master_admin'&&chosen.some(c=>c.agencyId===null);
  const agency=master?(chosenAgency||null):(chosen.find(c=>c.agencyId===chosenAgency)?.agencyId??(!chosenAgency&&chosen.length===1?chosen[0].agencyId:null));
  const valid=Boolean(chosenRole&&chosen.length&&(master||agency));
  function choose(role:TargetRole|'',id:string){
    setRole(role);setAgency(id);setMasterAgency(id);setRevision(v=>v+1);
    const url=new URL(window.location.href);url.search='';
    if(role)url.searchParams.set('role',role);if(role&&id)url.searchParams.set('agency',id);
    window.history.replaceState(window.history.state,'',url);
  }
  return <main className={s.main} lang={language} data-natural-case><header className={s.header}><div><span className={s.brand}>Probash Link</span>
    <h1>{text(language,['Audit Center','অডিট কেন্দ্র'])}</h1></div><div className={s.actions}>
      <Link prefetch={false} href="/management/agencies/access-control">{text(language,['My workspaces','আমার কর্মক্ষেত্র'])}</Link>
      <button type="button" onClick={()=>setLanguage(language==='bn'?'en':'bn')}>{language==='bn'?'English':'বাংলা'}</button>
      <button type="button" onClick={refresh}>{text(language,['Refresh','রিফ্রেশ'])}</button></div></header>
    <section className={s.scope} aria-label={text(language,['Audit scope','অডিটের পরিসর'])}>
      <label>{text(language,['Workspace role','কর্মক্ষেত্রের ভূমিকা'])}<select value={chosenRole} onChange={e=>choose(e.target.value as TargetRole,'')}>
        {!chosenRole&&<option value="" disabled>{text(language,['Choose a role','ভূমিকা নির্বাচন করুন'])}</option>}
        {roles.map(r=><option key={r} value={r}>{label(r,language)}</option>)}</select></label>
      {master?<form className={s.masterScope} onSubmit={e=>{e.preventDefault();choose('master_admin',masterAgency.trim());}}>
        <label>{text(language,['Agency ID (blank for all)','এজেন্সি আইডি (সব দেখতে ফাঁকা রাখুন)'])}<input list="audit-agencies" value={masterAgency} maxLength={128} onChange={e=>setMasterAgency(e.target.value)}/></label>
        <button type="submit">{text(language,['Apply agency','এজেন্সি নির্বাচন'])}</button></form>:
        chosenRole&&<label>{text(language,['Assigned agency','অর্পিত এজেন্সি'])}<select value={agency??''} onChange={e=>choose(chosenRole,e.target.value)}>
          {!agency&&<option value="" disabled>{text(language,['Choose an agency','এজেন্সি বেছে নিন'])}</option>}
          {chosen.map(c=>c.agencyId&&<option key={c.agencyId} value={c.agencyId}>{c.agencyId}</option>)}</select></label>}
    </section>
    {valid&&chosenRole?<Workspace key={JSON.stringify([userId,chosenRole,agency])} userId={userId} role={chosenRole} agency={agency} language={language} revision={revision} refresh={refresh}/>:
      <p className={s.notice} role="status">{text(language,['Select an authorized role and agency to view activity.','কার্যক্রম দেখতে অনুমোদিত ভূমিকা ও এজেন্সি নির্বাচন করুন।'])}</p>}
  </main>;
}
