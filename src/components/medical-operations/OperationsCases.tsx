'use client';

import {useState} from 'react';
import Link from 'next/link';
import {policyKinds,type ExceptionView,type OperationsView,type PolicyKind} from '@/lib/medical/operations-types';
import type {OperationsPageView} from '@/lib/medical/operations-preview';
import b from '@/components/central-dashboard/central-dashboard.module.css';
import d from '@/components/medical-ui/dashboard.module.css';
import StatusTag from '@/components/medical-ui/StatusTag';
import s from './operations.module.css';
import {dateLabel} from './OperationsReports';

export type Send=(input:Record<string,unknown>)=>void;
type Props={workspace:OperationsView;send:Send;busy:boolean};
const labels:Record<string,string>={
  assignment:'পার্টনার বরাদ্দ',capacity:'ধারণক্ষমতা',documents:'নথি যাচাই',payment:'পেমেন্ট',complaint:'অভিযোগ',
  communication:'যোগাযোগ',routine:'রুটিন কাজ',security:'নিরাপত্তা',open:'খোলা',claimed:'দায়িত্ব নেওয়া হয়েছে',
  escalated:'এসকেলেটেড',resolved:'সমাধান নথিভুক্ত',auto_resolved:'স্বয়ংক্রিয়ভাবে সমাধান',
  queued_local:'লোকাল alert প্রস্তুত',suppressed:'পুনরাবৃত্ত alert স্থগিত',
  deadline_minutes:'কাজের সময়সীমা (মিনিট)',reminder_minutes:'স্মরণ করানোর সময় (মিনিট)',exception_escalation_count:'এসকেলেশনের আগে ব্যর্থতার সংখ্যা',
  partner_capacity:'পার্টনারের প্রস্তাবিত ধারণক্ষমতা',marketing_customer_percent:'গ্রাহক মার্কেটিং বরাদ্দ (%)',
  compensation_limit_minor:'সংগ্রহের ক্ষতিপূরণের প্রস্তাব (পয়সা)',package_price_minor:'প্যাকেজের প্রস্তাবিত মূল্য (পয়সা)',
  notification_interval_minutes:'বার্তার ব্যবধান (মিনিট)',delegation_minutes:'ব্যাকআপের প্রস্তাবিত মেয়াদ (মিনিট)',
};
const label=(value:string)=>labels[value]??value;
const levels={1:'স্বয়ংক্রিয়',2:'ম্যানেজার',3:'Owner'};
const pattern='[a-z][a-z0-9_]{2,63}';

function CaseCard({row,workspace,send,busy}:{row:ExceptionView}&Props){
  const live=row.state==='open'||row.state==='claimed'||row.state==='escalated';
  const tone=!live?'success':row.level===3?'danger':row.level===2?'warn':'info';
  return <li className={d.record} data-medical-tone={tone}>
    <div className={b.rowHeading}><strong>{label(row.category)} · {levels[row.level]}</strong><StatusTag tone={tone}>{label(row.state)}</StatusTag></div>
    <small>{row.id} · {row.recordRef}</small>
    <p>{label(row.kind)} · খোলা হয়েছে {dateLabel(row.createdAt)}</p>
    <p>সময়সীমা {dateLabel(row.dueAt)} · {row.assignee==='self'?'নিজের দায়িত্বে':row.assignee?'দায়িত্ব বরাদ্দ হয়েছে':'দায়িত্বের অপেক্ষায়'}</p>
    <small>প্রমাণ {row.evidenceRef}{row.resolutionRef?' · সমাধান '+row.resolutionRef:''}</small>
    <p>{row.recommended==='owner_review'?'মালিকের পর্যালোচনা প্রয়োজন।':row.recommended==='review'?'উৎসের অবস্থা যাচাই করুন।':'রুটিন workflow-এর ফল দেখুন।'}</p>
    {row.history.length>0&&<details><summary>এসকেলেশন ও সমাধানের ইতিহাস</summary>
      <ul>{row.history.map(event=><li key={event.id}>{label(event.action)} · {dateLabel(event.at)}</li>)}</ul>
    </details>}
    <div className={s.buttons}>
      <Link className={s.navLink} prefetch={false} href={row.drilldown}>সংশ্লিষ্ট কাজ</Link>
      {row.canClaim&&<button disabled={busy}
        onClick={()=>send({action:'claim',id:row.id})}>{row.state==='claimed'?'মেয়াদোত্তীর্ণ দায়িত্ব পুনরায় নিন':'দায়িত্ব নিন'}</button>}
      {row.level===2&&row.state==='claimed'&&row.assignee==='self'&&workspace.role==='manager'&&<button disabled={busy}
        onClick={()=>send({action:'escalate',id:row.id})}>Owner-এর কাছে এসকেলেট করুন</button>}
      {live&&row.assignee==='self'&&<button disabled={busy} onClick={()=>send({action:'resolve',id:row.id})}>উৎস যাচাই করে সমাধান রেকর্ড করুন</button>}
    </div>
  </li>;
}
export function Cases({view,...props}:{view:OperationsPageView}&Props){
  const {workspace,busy,send}=props;
  const items=workspace.exceptions;
  return <section className={s.group}><h3>কেন্দ্রীয় ব্যতিক্রম তালিকা</h3>
    {workspace.role!=='backup'&&<div className={s.buttons}>
      <button disabled={busy} onClick={()=>send({action:'sync'})}>উৎসের বর্তমান প্রমাণ মিলিয়ে নিন</button>
      <button disabled={busy} onClick={()=>send({action:'simulate',scenario:'routine_retry'})}>রুটিন পুনঃচেষ্টার নমুনা</button>
      {view==='exceptions'&&<>
        <button disabled={busy} onClick={()=>send({action:'simulate',scenario:'assignment_failure'})}>বরাদ্দ ব্যর্থতার নমুনা</button>
        <button disabled={busy} onClick={()=>send({action:'simulate',scenario:'source_recovered'})}>উৎসে সমাধানের নমুনা</button>
        <button disabled={busy} onClick={()=>send({action:'simulate',scenario:'security_incident'})}>জরুরি নিরাপত্তার নমুনা</button>
        <button disabled={busy} onClick={()=>send({action:'simulate',scenario:'financial_discrepancy'})}>জরুরি আর্থিক ব্যতিক্রমের নমুনা</button>
      </>}
    </div>}
    {workspace.role==='manager'&&workspace.criticalCount!==null&&
      <p className={b.notice+' '+s.priority} data-medical-tone={workspace.criticalCount>0?'danger':'neutral'}>Owner-এর পর্যালোচনায় {workspace.criticalCount.toLocaleString('bn-BD')}টি জরুরি ব্যতিক্রম</p>}
    {!items.length&&<p className={b.notice}>পর্যালোচনার জন্য কোনো ব্যতিক্রম নথিভুক্ত নেই।</p>}
    {items.length>0&&<ul className={b.records}>{items.map(row=><CaseCard key={row.id} row={row} {...props}/>)}</ul>}
  </section>;
}
function Preferences({workspace,send,busy}:Props){
  if(!workspace.preferences)return null;
  const {exceptions,summary}=workspace.preferences;
  return <form className={s.form} key={String(exceptions)+String(summary)} onSubmit={event=>{
    event.preventDefault();
    const data=new FormData(event.currentTarget);
    send({action:'preferences',exceptions:data.has('exceptions'),summary:data.has('summary')});
  }}>
    <label><input type="checkbox" name="exceptions" defaultChecked={exceptions}/>ব্যতিক্রমের লোকাল alert</label>
    <label><input type="checkbox" name="summary" defaultChecked={summary}/>পর্যায়ক্রমিক সারসংক্ষেপের পছন্দ</label>
    <div><button type="submit" disabled={busy}>লোকাল পছন্দ সংরক্ষণ করুন</button></div>
  </form>;
}
export function Automation({workspace,send,busy}:Props){
  return <section className={s.group}><h3>লোকাল worker নিয়ন্ত্রণ</h3>
    <ul className={b.records}>{workspace.automation.map(row=><li className={d.record} data-medical-tone={row.failures>0?'warn':'info'} key={row.name}>
      <strong>{label(row.name)} · {row.enabled?'চালু সিমুলেশন':'স্থগিত সিমুলেশন'}</strong>
      <p>অপেক্ষমাণ {row.pending} · ব্যর্থ {row.failures} · পুনঃচেষ্টা {row.retryStatus}</p>
      <small>শেষ সফল {dateLabel(row.lastSuccess)} · শেষ ব্যর্থ {dateLabel(row.lastFailure)}</small>
      {row.auditRef&&<small>অডিট রেফারেন্স {row.auditRef}</small>}
      <div className={s.buttons}>
        {workspace.role!=='backup'&&<button disabled={busy} onClick={()=>send({action:'automation',worker:row.name,operation:row.enabled?'pause':'resume'})}>
          {row.enabled?'লোকালভাবে স্থগিত করুন':'লোকালভাবে আবার চালু করুন'}</button>}
        <button disabled={busy||!row.enabled} onClick={()=>send({action:'automation',worker:row.name,operation:'retry'})}>পুনঃচেষ্টা অনুকরণ করুন</button>
      </div>
    </li>)}</ul>
    {workspace.role!=='backup'&&<>
      <div className={s.buttons}>
        <button disabled={busy} onClick={()=>send({action:'simulate',scenario:'worker_failure'})}>ব্যর্থ worker-এর নমুনা</button>
        {workspace.preferences?.summary&&<button disabled={busy} onClick={()=>send({action:'summary'})}>লোকাল সারসংক্ষেপ প্রস্তুত করুন</button>}
      </div>
      <Preferences {...{workspace,send,busy}}/>
    </>}
  </section>;
}
export function Alerts({workspace}:{workspace:OperationsView}){
  if(!workspace.notifications.length)return null;
  return <section className={s.group}><h3>ম্যানেজার ও Owner alert</h3>
    <ul className={b.records}>{workspace.notifications.map(row=><li className={d.record} data-medical-tone={row.level===3?'danger':'info'} key={row.id}>
      <strong>{levels[row.level]} · {label(row.kind)}</strong><p>{label(row.status)}</p>
      <Link href={row.path} prefetch={false}>অনুমোদিত পর্যালোচনা</Link></li>)}</ul>
  </section>;
}
export function Audit({workspace}:{workspace:OperationsView}){
  return <section className={s.group}><h3>লোকাল Audit</h3>
    <Link href="/audit-center" prefetch={false}>বিদ্যমান Audit Center</Link>
    {workspace.audit.length===0&&<p className={b.notice}>এখনও কোনো লোকাল audit event নেই।</p>}
    <ul className={b.records}>{workspace.audit.map(row=><li className={s.audit} key={row.id}>
      <strong>{label(row.action)}</strong><small>{row.id} · {dateLabel(row.at)}</small>
      <details><summary>অডিটের hash</summary><p>{row.hash}</p><p>আগের hash {row.previousHash}</p></details>
    </li>)}</ul>
  </section>;
}
export function Configuration(props:Props){
  const {workspace,send,busy}=props;
  const [kind,setKind]=useState<PolicyKind>('deadline_minutes');
  const version=workspace.policies.find(row=>row.kind===kind)?.version??0;
  return <>
    <section className={s.group}><h3>সংস্করণভিত্তিক নীতি প্রস্তাব</h3>
      <form className={b.filters} onSubmit={event=>{
        event.preventDefault();const data=new FormData(event.currentTarget);
        send({action:'policy',kind,value:Number(data.get('value')),reason:data.get('reason'),expectedVersion:version});
      }}>
        <label>নীতির ধরন<select value={kind} onChange={event=>setKind(event.target.value as PolicyKind)}>
          {policyKinds.map(item=><option key={item} value={item}>{label(item)}</option>)}</select></label>
        <label>প্রস্তাবিত মান<input required name="value" type="number" min={0} step={1}/></label>
        <label>কারণ কোড<input required name="reason" pattern={pattern} maxLength={64} placeholder="reviewed_local_proposal"/></label>
        <button type="submit" disabled={busy}>নীতির প্রস্তাব রাখুন</button>
      </form>
      <ul className={b.records}>{workspace.policies.map(row=><li key={row.kind+'-'+row.version}>
        <strong>{label(row.kind)} · {row.value} · v{row.version}</strong><p>পর্যালোচনার প্রস্তাব · {row.reason} · {dateLabel(row.proposedAt)}</p>
      </li>)}</ul>
    </section>
    <section className={s.group}><h3>অস্থায়ী ব্যাকআপ</h3>
      {workspace.nominations.length===0&&<p className={b.notice}>ব্যাকআপ অপারেটরকে পৃথক লোকাল কোডে আগে সাইন ইন করতে হবে।</p>}
      {workspace.nominations.length>0&&<form className={b.filters} onSubmit={event=>{
        event.preventDefault();const data=new FormData(event.currentTarget);
        send({action:'delegate',nomination:data.get('nomination'),scope:data.get('scope'),durationMinutes:Number(data.get('duration')),reason:data.get('reason')});
      }}>
        <label>ব্যাকআপ রেফারেন্স<select name="nomination">{workspace.nominations.map(row=><option key={row.id}>{row.id}</option>)}</select></label>
        <label>দায়িত্ব<select name="scope"><option value="exceptions">ব্যতিক্রম তালিকা</option><option value="work">অটোমেশনের নমুনা কাজ</option></select></label>
        <label>মেয়াদ (মিনিট)<input name="duration" type="number" required min={1} max={1440}/></label>
        <label>কারণ কোড<input name="reason" required pattern={pattern} maxLength={64} placeholder="manager_absence"/></label>
        <button type="submit" disabled={busy}>লোকাল ব্যাকআপের অনুমতি দিন</button>
      </form>}
      <ul className={b.records}>{workspace.grants.map(row=><li className={d.record} data-medical-tone={row.state==='active'?'info':'neutral'} key={row.id}><strong>{row.nomination} · {row.scope} · {row.state}</strong>
        <p>{dateLabel(row.startsAt)} থেকে {dateLabel(row.endsAt)}</p>
        {row.state==='active'&&<form className={b.filters} onSubmit={event=>{
          event.preventDefault();const data=new FormData(event.currentTarget);
          send({action:'revoke',id:row.id,reason:data.get('reason')});
        }}><label>প্রত্যাহারের কারণ কোড<input name="reason" required pattern={pattern} maxLength={64} placeholder="manager_returned"/></label>
          <button type="submit" disabled={busy}>ব্যাকআপ অনুমতি প্রত্যাহার করুন</button></form>}
      </li>)}</ul>
    </section>
    <Preferences {...props}/>
  </>;
}
