'use client';

import {useState} from 'react';
import Link from 'next/link';
import {deferredNotices,type CommunicationView,type RoutingReply} from '@/lib/medical/communication-policy';
import {MedicalMetrics,type MedicalCommand} from './MedicalMarketingRecords';
import b from '@/components/central-dashboard/central-dashboard.module.css';
import d from '@/components/medical-ui/dashboard.module.css';
import StatusTag from '@/components/medical-ui/StatusTag';
import s from './marketing-dashboard.module.css';

const labels:Record<string,string>={
  queued:'অপেক্ষমাণ',retry:'পুনরায় চেষ্টা',held:'স্থগিত',accepted:'নমুনা গৃহীত',delivered:'নমুনা পৌঁছেছে',read:'নমুনা পড়া হয়েছে',
  failed:'ব্যর্থ',open:'খোলা',claimed:'দায়িত্ব নেওয়া হয়েছে',awaiting_customer:'গ্রাহকের উত্তরের অপেক্ষা',escalated:'এসকেলেটেড',closed:'বন্ধ',
  utility:'Utility',marketing:'Marketing',simulated_approved:'নমুনা অনুমোদিত',draft:'খসড়া',service:'সেবার সম্মতি',
  normal:'স্বাভাবিক',critical:'জরুরি',medical_service:'মেডিকেল সেবা',recruiting_agency:'রিক্রুটিং এজেন্সি',
  customer_order:'গ্রাহক অর্ডার',partner_application:'পার্টনার আবেদন',partner_task:'পার্টনারের কাজ',
  payment_receipt:'পেমেন্ট ও রসিদ',customer_complaint:'অভিযোগ',general_support:'সাধারণ সহায়তা',human_assistance:'মানব সহায়তা',clarify:'বিষয় স্পষ্ট করুন',
};
const name=(value:string)=>labels[value]??value;
type SectionProps={view:CommunicationView;busy:boolean;send:MedicalCommand;reply:RoutingReply|null};
function Routing({busy,send,reply}:SectionProps){
  const [text,setText]=useState('');
  return <>
    <form className={s.form+' '+d.inquiry} onSubmit={event=>{event.preventDefault();send({action:'route',text});}}>
      <label>লোকাল নমুনা প্রশ্ন<textarea required maxLength={500} value={text} onChange={event=>setText(event.target.value)}
        placeholder="আমার অর্ডারের অবস্থা কীভাবে দেখব?"/></label>
      <div><button disabled={busy} type="submit">প্রশ্নের রাউটিং পরীক্ষা করুন</button></div>
    </form>
    <Link className={s.workspaces} href="/management/dashboard/ai-center" prefetch={false}>কেন্দ্রীয় AI Center</Link>
    {reply&&<section className={s.detail+' '+d.reply} aria-label="রাউটিং ফলাফল" aria-live="polite">
      <div className={b.rowHeading}><h3>{name(reply.intent)}</h3><StatusTag tone={reply.humanRequired?'warn':'info'}>নমুনা AI সহায়তা</StatusTag></div><p>{reply.reply}</p>
      {reply.requiresIdentity&&<p>নিজের তথ্য দেখতে পোর্টালে পরিচয় যাচাই প্রয়োজন।</p>}
      {reply.humanRequired&&<p>অনুমোদিত মানব সহায়তার জন্য পাঠানোর প্রস্তাব।</p>}
      {reply.portalPath&&<Link className={s.workspaces} prefetch={false} href={reply.portalPath}>নিরাপদ পোর্টাল</Link>}
    </section>}
  </>;
}
function Alerts({view}:{view:CommunicationView}){
  if(!view.alerts.length)return null;
  return <section className={s.detail}><h3>ম্যানেজার ও Owner alert</h3>
    <ul className={b.records}>{view.alerts.map(item=><li key={item.kind}><strong>{name(item.kind)} · {item.count.toLocaleString('bn-BD')}</strong>
      <Link className={s.workspaces} prefetch={false} href={item.portalPath}>অনুমোদিত পর্যালোচনা</Link></li>)}</ul>
  </section>;
}
function PolicyForm({policy,send,busy}:{policy:NonNullable<CommunicationView['policy']>;send:MedicalCommand;busy:boolean}){
  return <details className={s.detail}><summary>নমুনা worker ও অভিযোগের সময়</summary>
    <form className={b.filters} onSubmit={event=>{
      event.preventDefault();
      const data=new FormData(event.currentTarget);
      const duration=(name:string)=>data.get(name)===''?null:Number(data.get(name));
      send({action:'configure_policy',maxAttempts:Number(data.get('maxAttempts')),
        minimumIntervalMinutes:Number(data.get('minimumIntervalMinutes')),maxPerDay:Number(data.get('maxPerDay')),
        reviewMinutes:duration('reviewMinutes'),criticalReviewMinutes:duration('criticalReviewMinutes')});
    }}>
      <label>সর্বোচ্চ চেষ্টা<input type="number" name="maxAttempts" min={1} max={5} required defaultValue={policy.maxAttempts}/></label>
      <label>মেসেজ বিরতি (মিনিট)<input type="number" name="minimumIntervalMinutes" min={1} max={1440} required defaultValue={policy.minimumIntervalMinutes}/></label>
      <label>২৪ ঘণ্টায় সর্বোচ্চ<input type="number" name="maxPerDay" min={1} max={20} required defaultValue={policy.maxPerDay}/></label>
      <label>অভিযোগ পর্যালোচনা (মিনিট)<input type="number" name="reviewMinutes" min={1} max={43200} defaultValue={policy.reviewMinutes??''}/></label>
      <label>জরুরি পর্যালোচনা (মিনিট)<input type="number" name="criticalReviewMinutes" min={1} max={43200} defaultValue={policy.criticalReviewMinutes??''}/></label>
      <button disabled={busy} type="submit">লোকাল নীতি সংরক্ষণ করুন</button>
    </form>
  </details>;
}
function Automation({view,send,busy}:SectionProps){
  const manage=view.role!=='marketing';
  return <>
    <MedicalMetrics items={Object.entries(view.counts).filter(([key])=>key!=='complaints')
      .map(([key,value])=>[name(key),value] as const)}/>
    {view.consent&&<p className={b.notice}>সেবার সম্মতি {view.consent.service?'আছে':'নেই'} · প্রচারের সম্মতি {view.consent.marketing?'আছে':'নেই'}
      {' · '}{view.consent.optedOut?'যোগাযোগ থেকে সরে গেছেন':'যোগাযোগ থেকে সরে যাননি'}</p>}
    {manage&&<section className={s.detail}><h3>লোকাল webhook ও worker পরীক্ষা</h3>
      <div className={s.buttons}>
        <button disabled={busy} onClick={()=>send({action:'sync_sources'})}>বিদ্যমান ঘটনার রেফারেন্স আনুন</button>
        <button disabled={busy} onClick={()=>send({action:'simulate_inbound',scenario:'inquiry'})}>নমুনা জিজ্ঞাসা গ্রহণ করুন</button>
        <button disabled={busy} onClick={()=>send({action:'simulate_inbound',scenario:'service_opt_in'})}>সেবা সম্মতির নমুনা</button>
        <button disabled={busy} onClick={()=>send({action:'simulate_inbound',scenario:'marketing_opt_in'})}>প্রচার সম্মতির নমুনা</button>
        <button disabled={busy} onClick={()=>send({action:'simulate_inbound',scenario:'opt_out'})}>Opt-out নমুনা</button>
        <button disabled={busy} onClick={()=>send({action:'queue_notice',event:'customer_inquiry'})}>জিজ্ঞাসার ঘটনা রাখুন</button>
        <button disabled={busy} onClick={()=>send({action:'queue_notice',event:'customer_followup'})}>ফলো-আপ ঘটনা রাখুন</button>
        <button disabled={busy} onClick={()=>send({action:'queue_notice',event:'partner_recruitment'})}>পার্টনার নিয়োগের ঘটনা রাখুন</button>
        <button disabled={busy} onClick={()=>send({action:'process',outcome:'accepted'})}>নমুনা worker চালান</button>
        <button disabled={busy} onClick={()=>send({action:'process',outcome:'transient_failure'})}>সাময়িক ব্যর্থতা পরীক্ষা</button>
        <button disabled={busy} onClick={()=>send({action:'process',outcome:'permanent_failure'})}>স্থায়ী ব্যর্থতা পরীক্ষা</button>
      </div></section>}
    {view.events.length>0&&<ul className={b.records}>{view.events.map(row=><li className={d.record} key={row.id}>
      <div className={b.rowHeading}><strong>{row.event}</strong><StatusTag tone={row.status==='failed'?'danger':
        ['retry','held'].includes(row.status)?'warn':['accepted','delivered','read'].includes(row.status)?'success':'info'}>{name(row.status)}</StatusTag></div><small>{row.id} · চেষ্টা {row.attempts}{row.reason?' · '+row.reason:''}</small>
      <Link prefetch={false} className={s.workspaces} href={row.portalPath}>সংশ্লিষ্ট পোর্টাল</Link>
      {manage&&(row.status==='accepted'||row.status==='delivered')&&<div className={s.buttons}>
        {row.status==='accepted'&&<button disabled={busy} onClick={()=>send({action:'simulate_delivery',id:row.id,stage:'delivered'})}>নমুনা ডেলিভারি</button>}
        <button disabled={busy} onClick={()=>send({action:'simulate_delivery',id:row.id,stage:'read'})}>নমুনা পড়া হয়েছে</button>
        {row.status==='accepted'&&<button disabled={busy} onClick={()=>send({action:'simulate_delivery',id:row.id,stage:'failed'})}>নমুনা ডেলিভারি ব্যর্থ</button>}
      </div>}
    </li>)}</ul>}
    <Alerts view={view}/>
    {view.role==='master'&&view.policy&&<PolicyForm policy={view.policy} send={send} busy={busy}/>}
    <details className={s.detail}><summary>টেমপ্লেট ও প্রয়োজনীয় সম্মতি</summary>
      <ul className={b.records}>{view.templates.map(t=><li key={t.event}>
        <strong>{t.name}</strong><small>{t.language} · {name(t.category)} · v{t.version} · {name(t.approval)} · {name(t.consent)}</small>
        <small>ঘটনা {t.event} · ভেরিয়েবল {t.variables.join(', ')}</small>
      </li>)}</ul>
      <p>{deferredNotices.join(' · ')} — ব্যবহারের চুক্তি প্রস্তুত, সক্রিয় ঘটনা নয়।</p>
    </details>
  </>;
}
function Complaints({view,send,busy}:SectionProps){
  if(view.role==='marketing')return <p className={b.notice}>অভিযোগের নথি দেখতে অনুমোদিত ম্যানেজার সেশন প্রয়োজন।</p>;
  return <>
    <MedicalMetrics items={[[ 'এই পরিসরের অভিযোগ',view.counts.complaints]]}/>
    <div className={s.buttons}>
      <button disabled={busy} onClick={()=>send({action:'simulate_inbound',scenario:'complaint'})}>নমুনা অভিযোগ গ্রহণ করুন</button>
      <button disabled={busy} onClick={()=>send({action:'simulate_inbound',scenario:'critical_complaint'})}>জরুরি অভিযোগের নমুনা</button>
    </div>
    {view.complaints.length>0&&<ul className={b.records}>{view.complaints.map(row=><li className={d.record} key={row.id} data-medical-tone={row.state==='closed'?'success':row.priority==='critical'?'danger':'warn'}>
      <div className={b.rowHeading}><strong>{row.id} · {name(row.priority)}</strong><StatusTag tone={row.state==='closed'?
        'success':row.priority==='critical'?'danger':row.state==='awaiting_customer'?'info':'warn'}>{name(row.state)}</StatusTag></div>
      <p>{name(row.category)} · {row.assignee?'দায়িত্ব বরাদ্দ হয়েছে':'দায়িত্বের অপেক্ষা'} · {row.dueAt?new Date(row.dueAt).toLocaleString('bn-BD',{timeZone:'Asia/Dhaka'}):'কনফিগার করা সময় নেই'}</p>
      {row.history.length>0&&<details><summary>অভিযোগের ইতিহাস</summary><ul className={s.history}>
        {row.history.map((event,index)=><li key={event.at+'-'+index}>{name(event.action)} · {new Date(event.at).toLocaleString('bn-BD',{timeZone:'Asia/Dhaka'})}</li>)}
      </ul></details>}
      <div className={s.buttons}>
        {row.state==='open'&&<button disabled={busy} onClick={()=>send({action:'complaint',id:row.id,decision:'claim'})}>দায়িত্ব নিন</button>}
        {row.assignee==='self'&&(row.state==='claimed'||row.state==='escalated')&&<button disabled={busy} onClick={()=>send({action:'complaint',id:row.id,decision:'answer'})}>সমাধানের তথ্য নথিভুক্ত করুন</button>}
        {row.assignee==='self'&&row.state==='claimed'&&<button disabled={busy} onClick={()=>send({action:'complaint',id:row.id,decision:'escalate'})}>এসকেলেট করুন</button>}
        {row.state==='awaiting_customer'&&<button disabled={busy} onClick={()=>send({action:'simulate_inbound',scenario:'customer_confirmed',id:row.id})}>নমুনা গ্রাহক নিশ্চিতকরণ</button>}
      </div>
    </li>)}</ul>}
    <Alerts view={view}/>
  </>;
}
export default function MedicalCommunicationRecords(props:SectionProps){
  if(props.view.section==='routing')return <Routing {...props}/>;
  if(props.view.section==='automation')return <Automation {...props}/>;
  return <Complaints {...props}/>;
}
