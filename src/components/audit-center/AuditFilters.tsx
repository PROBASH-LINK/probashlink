'use client';
import {useState,type FormEvent} from 'react';
import {roles} from '@/lib/access-control/registry';
import {auditModules,auditOutcomes} from '@/lib/audit-center/contract';
import type {Language} from '@/components/central-dashboard/central-ui';
import {defaults,label,text,type Filter} from './presentation';
import s from './audit-center.module.css';

export default function AuditFilters({initial,language,apply,staff}:{initial:Filter;language:Language;apply:(v:Filter)=>void;staff:string[]}){
  const [draft,setDraft]=useState(initial),[badDate,setBadDate]=useState(false);
  function field(key:keyof Filter,v:string){setDraft(prev=>({...prev,[key]:v}));setBadDate(false);}
  function submit(e:FormEvent){
    e.preventDefault();const span=(Date.parse(draft.to)-Date.parse(draft.from))/86400000;
    if(!Number.isFinite(span)||span<0||span>92){setBadDate(true);return;}
    apply({...draft,staff:draft.staff.trim(),action:draft.action.trim(),q:draft.q.trim()});
  }
  const option=(key:'actorRole'|'module'|'outcome',title:string,options:readonly string[])=><label>{title}<select aria-label={title} value={draft[key]} onChange={e=>field(key,e.target.value)}>
    <option value="">{text(language,['All','সব'])}</option>{options.map(k=><option key={k} value={k}>{label(k,language)}</option>)}</select></label>;
  return <form className={s.filters} onSubmit={submit} aria-label={text(language,['Audit filters','অডিট ফিল্টার'])}>
    <label className={s.wide}>{text(language,['Search events','ঘটনা খুঁজুন'])}<input type="search" value={draft.q} maxLength={80} onChange={e=>field('q',e.target.value)}/></label>
    <label>{text(language,['From date (Dhaka)','শুরুর তারিখ (ঢাকা)'])}<input type="date" required value={draft.from} onChange={e=>field('from',e.target.value)}/></label>
    <label>{text(language,['Through date (Dhaka)','শেষ তারিখ (ঢাকা)'])}<input type="date" required value={draft.to} onChange={e=>field('to',e.target.value)}/></label>
    <label>{text(language,['Staff account ID','কর্মীর অ্যাকাউন্ট আইডি'])}<input list="audit-staff" value={draft.staff} maxLength={36}
      pattern="[0-9A-Fa-f]{8}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{12}" onChange={e=>field('staff',e.target.value)}/>
      <datalist id="audit-staff">{staff.map(v=><option key={v} value={v}/>)}</datalist></label>
    {option('actorRole',text(language,['Role at event time','ঘটনার সময়কার ভূমিকা']),roles)}
    {option('module',text(language,['Module','বিভাগ']),auditModules)}
    <label>{text(language,['Event type','ঘটনার ধরন'])}<input pattern="[a-z][a-z0-9._\-]{0,79}" value={draft.action} maxLength={80} onChange={e=>field('action',e.target.value)}/></label>
    {option('outcome',text(language,['Outcome','ফলাফল']),auditOutcomes)}
    <div className={s.actions}><button type="submit" className={s.primary}>{text(language,['Apply filters','ফিল্টার প্রয়োগ'])}</button>
      <button type="button" onClick={()=>{const next=defaults();setDraft(next);setBadDate(false);apply(next);}}>{text(language,['Reset filters','ফিল্টার মুছুন'])}</button></div>
    {badDate&&<p role="alert">{text(language,['Choose a date range of 1 to 93 days.','১ থেকে ৯৩ দিনের তারিখ নির্বাচন করুন।'])}</p>}
  </form>;
}
