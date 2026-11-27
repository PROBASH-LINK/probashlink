'use client';

import {useState} from 'react';
import Link from 'next/link';
import {policyKinds,type ExceptionView,type OperationsView,type PolicyKind} from '@/lib/medical/operations-types';
import type {OperationsPageView} from '@/lib/medical/operations-preview';
import b from '@/components/central-dashboard/central-dashboard.module.css';
import d from '@/components/medical-ui/dashboard.module.css';
import StatusTag from '@/components/medical-ui/StatusTag';
import {useMedicalPreferences} from '@/components/medical-ui/MedicalPreferences';
import type {MedicalText} from '@/lib/medical/ui-preferences';
import s from './operations.module.css';
import {dateLabel} from './OperationsReports';

export type Send=(input:Record<string,unknown>)=>void;
type Props={workspace:OperationsView;send:Send;busy:boolean};
const labelsFor=(t:MedicalText):Record<string,string>=>({
  assignment:t('Partner assignment','পার্টনার বরাদ্দ'),capacity:t('Capacity','ধারণক্ষমতা'),documents:t('Document verification','নথি যাচাই'),payment:t('Payment','পেমেন্ট'),complaint:t('Complaint','অভিযোগ'),
  communication:t('Communication','যোগাযোগ'),routine:t('Routine work','রুটিন কাজ'),security:t('Security','নিরাপত্তা'),open:t('Open','খোলা'),claimed:t('Claimed','দায়িত্ব নেওয়া হয়েছে'),
  escalated:t('Escalated','এসকেলেটেড'),resolved:t('Resolution recorded','সমাধান নথিভুক্ত'),auto_resolved:t('Automatically resolved','স্বয়ংক্রিয়ভাবে সমাধান'),
  queued_local:t('Local alert ready','লোকাল alert প্রস্তুত'),suppressed:t('Repeat alert suppressed','পুনরাবৃত্ত alert স্থগিত'),
  deadline_minutes:t('Task deadline (minutes)','কাজের সময়সীমা (মিনিট)'),reminder_minutes:t('Reminder time (minutes)','স্মরণ করানোর সময় (মিনিট)'),exception_escalation_count:t('Failures before escalation','এসকেলেশনের আগে ব্যর্থতার সংখ্যা'),
  partner_capacity:t('Proposed partner capacity','পার্টনারের প্রস্তাবিত ধারণক্ষমতা'),marketing_customer_percent:t('Customer marketing allocation (%)','গ্রাহক মার্কেটিং বরাদ্দ (%)'),
  compensation_limit_minor:t('Proposed collection compensation (paisa)','সংগ্রহের ক্ষতিপূরণের প্রস্তাব (পয়সা)'),package_price_minor:t('Proposed package price (paisa)','প্যাকেজের প্রস্তাবিত মূল্য (পয়সা)'),
  notification_interval_minutes:t('Message interval (minutes)','বার্তার ব্যবধান (মিনিট)'),delegation_minutes:t('Proposed backup duration (minutes)','ব্যাকআপের প্রস্তাবিত মেয়াদ (মিনিট)'),
});
const levelsFor=(t:MedicalText)=>({1:t('Automatic','স্বয়ংক্রিয়'),2:t('Manager','ম্যানেজার'),3:'Owner'}) as const;
function useOps(){
  const {t,lang}=useMedicalPreferences();
  const labels=labelsFor(t);
  return {t,lang,label:(value:string)=>labels[value]??value,levels:levelsFor(t)};
}
const pattern='[a-z][a-z0-9_]{2,63}';

function CaseCard({row,workspace,send,busy}:{row:ExceptionView}&Props){
  const {t,lang,label,levels}=useOps();
  const live=row.state==='open'||row.state==='claimed'||row.state==='escalated';
  const tone=!live?'success':row.level===3?'danger':row.level===2?'warn':'info';
  return <li className={d.record} data-medical-tone={tone}>
    <div className={b.rowHeading}><strong>{label(row.category)} · {levels[row.level]}</strong><StatusTag tone={tone}>{label(row.state)}</StatusTag></div>
    <small>{row.id} · {row.recordRef}</small>
    <p>{label(row.kind)}{t(' · Opened ',' · খোলা হয়েছে ')}{dateLabel(row.createdAt,lang)}</p>
    <p>{t('Deadline ','সময়সীমা ')}{dateLabel(row.dueAt,lang)} · {row.assignee==='self'?t('Assigned to yourself','নিজের দায়িত্বে'):row.assignee?t('Responsibility assigned','দায়িত্ব বরাদ্দ হয়েছে'):t('Awaiting assignment','দায়িত্বের অপেক্ষায়')}</p>
    <small>{t('Evidence ','প্রমাণ ')}{row.evidenceRef}{row.resolutionRef?t(' · Resolution ',' · সমাধান ')+row.resolutionRef:''}</small>
    <p>{row.recommended==='owner_review'?t('Owner review is required.','মালিকের পর্যালোচনা প্রয়োজন।'):row.recommended==='review'?t('Check the source status.','উৎসের অবস্থা যাচাই করুন।'):t('See the result of the routine workflow.','রুটিন workflow-এর ফল দেখুন।')}</p>
    {row.history.length>0&&<details><summary>{t('Escalation and resolution history','এসকেলেশন ও সমাধানের ইতিহাস')}</summary>
      <ul>{row.history.map(event=><li key={event.id}>{label(event.action)} · {dateLabel(event.at,lang)}</li>)}</ul>
    </details>}
    <div className={s.buttons}>
      <Link className={s.navLink} prefetch={false} href={row.drilldown}>{t('Related task','সংশ্লিষ্ট কাজ')}</Link>
      {row.canClaim&&<button disabled={busy}
        onClick={()=>send({action:'claim',id:row.id})}>{row.state==='claimed'?t('Take over the expired assignment','মেয়াদোত্তীর্ণ দায়িত্ব পুনরায় নিন'):t('Take responsibility','দায়িত্ব নিন')}</button>}
      {row.level===2&&row.state==='claimed'&&row.assignee==='self'&&workspace.role==='manager'&&<button disabled={busy}
        onClick={()=>send({action:'escalate',id:row.id})}>{t('Escalate to Owner','Owner-এর কাছে এসকেলেট করুন')}</button>}
      {live&&row.assignee==='self'&&<button disabled={busy} onClick={()=>send({action:'resolve',id:row.id})}>{t('Verify the source and record resolution','উৎস যাচাই করে সমাধান রেকর্ড করুন')}</button>}
    </div>
  </li>;
}
export function Cases({view,...props}:{view:OperationsPageView}&Props){
  const {t,lang}=useOps();
  const {workspace,busy,send}=props;
  const items=workspace.exceptions;
  return <section className={s.group}><h3>{t('Central exceptions list','কেন্দ্রীয় ব্যতিক্রম তালিকা')}</h3>
    {workspace.role!=='backup'&&<div className={s.buttons}>
      <button disabled={busy} onClick={()=>send({action:'sync'})}>{t('Match current source evidence','উৎসের বর্তমান প্রমাণ মিলিয়ে নিন')}</button>
      <button disabled={busy} onClick={()=>send({action:'simulate',scenario:'routine_retry'})}>{t('Routine retry sample','রুটিন পুনঃচেষ্টার নমুনা')}</button>
      {view==='exceptions'&&<>
        <button disabled={busy} onClick={()=>send({action:'simulate',scenario:'assignment_failure'})}>{t('Assignment failure sample','বরাদ্দ ব্যর্থতার নমুনা')}</button>
        <button disabled={busy} onClick={()=>send({action:'simulate',scenario:'source_recovered'})}>{t('Source recovery sample','উৎসে সমাধানের নমুনা')}</button>
        <button disabled={busy} onClick={()=>send({action:'simulate',scenario:'security_incident'})}>{t('Urgent security sample','জরুরি নিরাপত্তার নমুনা')}</button>
        <button disabled={busy} onClick={()=>send({action:'simulate',scenario:'financial_discrepancy'})}>{t('Urgent financial exception sample','জরুরি আর্থিক ব্যতিক্রমের নমুনা')}</button>
      </>}
    </div>}
    {workspace.role==='manager'&&workspace.criticalCount!==null&&
      <p className={b.notice+' '+s.priority} data-medical-tone={workspace.criticalCount>0?'danger':'neutral'}>{t('Awaiting Owner review: ','Owner-এর পর্যালোচনায় ')}{workspace.criticalCount.toLocaleString(lang==='bn'?'bn-BD':'en-GB')}{t(' critical exceptions','টি জরুরি ব্যতিক্রম')}</p>}
    {!items.length&&<p className={b.notice}>{t('No exceptions are recorded for review.','পর্যালোচনার জন্য কোনো ব্যতিক্রম নথিভুক্ত নেই।')}</p>}
    {items.length>0&&<ul className={b.records}>{items.map(row=><CaseCard key={row.id} row={row} {...props}/>)}</ul>}
  </section>;
}
function Preferences({workspace,send,busy}:Props){
  const {t}=useOps();
  if(!workspace.preferences)return null;
  const {exceptions,summary}=workspace.preferences;
  return <form className={s.form} key={String(exceptions)+String(summary)} onSubmit={event=>{
    event.preventDefault();
    const data=new FormData(event.currentTarget);
    send({action:'preferences',exceptions:data.has('exceptions'),summary:data.has('summary')});
  }}>
    <label><input type="checkbox" name="exceptions" defaultChecked={exceptions}/>{t('Local alerts for exceptions','ব্যতিক্রমের লোকাল alert')}</label>
    <label><input type="checkbox" name="summary" defaultChecked={summary}/>{t('Preference for periodic summaries','পর্যায়ক্রমিক সারসংক্ষেপের পছন্দ')}</label>
    <div><button type="submit" disabled={busy}>{t('Save local preferences','লোকাল পছন্দ সংরক্ষণ করুন')}</button></div>
  </form>;
}
export function Automation({workspace,send,busy}:Props){
  const {t,lang,label}=useOps();
  return <section className={s.group}><h3>{t('Local worker controls','লোকাল worker নিয়ন্ত্রণ')}</h3>
    <ul className={b.records}>{workspace.automation.map(row=><li className={d.record} data-medical-tone={row.failures>0?'warn':'info'} key={row.name}>
      <strong>{label(row.name)} · {row.enabled?t('Simulation running','চালু সিমুলেশন'):t('Simulation paused','স্থগিত সিমুলেশন')}</strong>
      <p>{t('Pending ','অপেক্ষমাণ ')}{row.pending}{t(' · Failed ',' · ব্যর্থ ')}{row.failures}{t(' · Retries ',' · পুনঃচেষ্টা ')}{row.retryStatus}</p>
      <small>{t('Last success ','শেষ সফল ')}{dateLabel(row.lastSuccess,lang)}{t(' · Last failure ',' · শেষ ব্যর্থ ')}{dateLabel(row.lastFailure,lang)}</small>
      {row.auditRef&&<small>{t('Audit reference ','অডিট রেফারেন্স ')}{row.auditRef}</small>}
      <div className={s.buttons}>
        {workspace.role!=='backup'&&<button disabled={busy} onClick={()=>send({action:'automation',worker:row.name,operation:row.enabled?'pause':'resume'})}>
          {row.enabled?t('Pause locally','লোকালভাবে স্থগিত করুন'):t('Resume locally','লোকালভাবে আবার চালু করুন')}</button>}
        <button disabled={busy||!row.enabled} onClick={()=>send({action:'automation',worker:row.name,operation:'retry'})}>{t('Simulate retry','পুনঃচেষ্টা অনুকরণ করুন')}</button>
      </div>
    </li>)}</ul>
    {workspace.role!=='backup'&&<>
      <div className={s.buttons}>
        <button disabled={busy} onClick={()=>send({action:'simulate',scenario:'worker_failure'})}>{t('Failed worker sample','ব্যর্থ worker-এর নমুনা')}</button>
        {workspace.preferences?.summary&&<button disabled={busy} onClick={()=>send({action:'summary'})}>{t('Prepare local summary','লোকাল সারসংক্ষেপ প্রস্তুত করুন')}</button>}
      </div>
      <Preferences {...{workspace,send,busy}}/>
    </>}
  </section>;
}
export function Alerts({workspace}:{workspace:OperationsView}){
  const {t,label,levels}=useOps();
  if(!workspace.notifications.length)return null;
  return <section className={s.group}><h3>{t('Manager and Owner alerts','ম্যানেজার ও Owner alert')}</h3>
    <ul className={b.records}>{workspace.notifications.map(row=><li className={d.record} data-medical-tone={row.level===3?'danger':'info'} key={row.id}>
      <strong>{levels[row.level]} · {label(row.kind)}</strong><p>{label(row.status)}</p>
      <Link href={row.path} prefetch={false}>{t('Authorised review','অনুমোদিত পর্যালোচনা')}</Link></li>)}</ul>
  </section>;
}
export function Audit({workspace}:{workspace:OperationsView}){
  const {t,lang,label}=useOps();
  return <section className={s.group}><h3>{t('Local audit','লোকাল Audit')}</h3>
    <Link href="/audit-center" prefetch={false}>{t('Existing Audit Center','বিদ্যমান Audit Center')}</Link>
    {workspace.audit.length===0&&<p className={b.notice}>{t('There are no local audit events yet.','এখনও কোনো লোকাল audit event নেই।')}</p>}
    <ul className={b.records}>{workspace.audit.map(row=><li className={s.audit} key={row.id}>
      <strong>{label(row.action)}</strong><small>{row.id} · {dateLabel(row.at,lang)}</small>
      <details><summary>{t('Audit hash','অডিটের hash')}</summary><p>{row.hash}</p><p>{t('Previous hash ','আগের hash ')}{row.previousHash}</p></details>
    </li>)}</ul>
  </section>;
}
export function Configuration(props:Props){
  const {t,lang,label}=useOps();
  const {workspace,send,busy}=props;
  const [kind,setKind]=useState<PolicyKind>('deadline_minutes');
  const version=workspace.policies.find(row=>row.kind===kind)?.version??0;
  return <>
    <section className={s.group}><h3>{t('Versioned policy proposals','সংস্করণভিত্তিক নীতি প্রস্তাব')}</h3>
      <form className={b.filters} onSubmit={event=>{
        event.preventDefault();const data=new FormData(event.currentTarget);
        send({action:'policy',kind,value:Number(data.get('value')),reason:data.get('reason'),expectedVersion:version});
      }}>
        <label>{t('Policy type','নীতির ধরন')}<select value={kind} onChange={event=>setKind(event.target.value as PolicyKind)}>
          {policyKinds.map(item=><option key={item} value={item}>{label(item)}</option>)}</select></label>
        <label>{t('Proposed value','প্রস্তাবিত মান')}<input required name="value" type="number" min={0} step={1}/></label>
        <label>{t('Reason code','কারণ কোড')}<input required name="reason" pattern={pattern} maxLength={64} placeholder="reviewed_local_proposal"/></label>
        <button type="submit" disabled={busy}>{t('Submit policy proposal','নীতির প্রস্তাব রাখুন')}</button>
      </form>
      <ul className={b.records}>{workspace.policies.map(row=><li key={row.kind+'-'+row.version}>
        <strong>{label(row.kind)} · {row.value} · v{row.version}</strong><p>{t('Proposed for review · ','পর্যালোচনার প্রস্তাব · ')}{row.reason} · {dateLabel(row.proposedAt,lang)}</p>
      </li>)}</ul>
    </section>
    <section className={s.group}><h3>{t('Temporary backup','অস্থায়ী ব্যাকআপ')}</h3>
      {workspace.nominations.length===0&&<p className={b.notice}>{t('The backup operator must first sign in with a separate local code.','ব্যাকআপ অপারেটরকে পৃথক লোকাল কোডে আগে সাইন ইন করতে হবে।')}</p>}
      {workspace.nominations.length>0&&<form className={b.filters} onSubmit={event=>{
        event.preventDefault();const data=new FormData(event.currentTarget);
        send({action:'delegate',nomination:data.get('nomination'),scope:data.get('scope'),durationMinutes:Number(data.get('duration')),reason:data.get('reason')});
      }}>
        <label>{t('Backup reference','ব্যাকআপ রেফারেন্স')}<select name="nomination">{workspace.nominations.map(row=><option key={row.id}>{row.id}</option>)}</select></label>
        <label>{t('Responsibility','দায়িত্ব')}<select name="scope"><option value="exceptions">{t('Exceptions list','ব্যতিক্রম তালিকা')}</option><option value="work">{t('Automation sample tasks','অটোমেশনের নমুনা কাজ')}</option></select></label>
        <label>{t('Duration (minutes)','মেয়াদ (মিনিট)')}<input name="duration" type="number" required min={1} max={1440}/></label>
        <label>{t('Reason code','কারণ কোড')}<input name="reason" required pattern={pattern} maxLength={64} placeholder="manager_absence"/></label>
        <button type="submit" disabled={busy}>{t('Grant local backup permission','লোকাল ব্যাকআপের অনুমতি দিন')}</button>
      </form>}
      <ul className={b.records}>{workspace.grants.map(row=><li className={d.record} data-medical-tone={row.state==='active'?'info':'neutral'} key={row.id}><strong>{row.nomination} · {row.scope} · {row.state}</strong>
        <p>{dateLabel(row.startsAt,lang)}{t(' to ',' থেকে ')}{dateLabel(row.endsAt,lang)}</p>
        {row.state==='active'&&<form className={b.filters} onSubmit={event=>{
          event.preventDefault();const data=new FormData(event.currentTarget);
          send({action:'revoke',id:row.id,reason:data.get('reason')});
        }}><label>{t('Revocation reason code','প্রত্যাহারের কারণ কোড')}<input name="reason" required pattern={pattern} maxLength={64} placeholder="manager_returned"/></label>
          <button type="submit" disabled={busy}>{t('Revoke backup permission','ব্যাকআপ অনুমতি প্রত্যাহার করুন')}</button></form>}
      </li>)}</ul>
    </section>
    <Preferences {...props}/>
  </>;
}
