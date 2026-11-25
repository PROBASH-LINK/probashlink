'use client';

import {useMemo,useState} from 'react';
import Link from 'next/link';
import {deferredNotices,type CommunicationView,type RoutingReply} from '@/lib/medical/communication-policy';
import {MedicalMetrics,type MedicalCommand} from './MedicalMarketingRecords';
import {useMedicalPreferences} from '@/components/medical-ui/MedicalPreferences';
import b from '@/components/central-dashboard/central-dashboard.module.css';
import d from '@/components/medical-ui/dashboard.module.css';
import StatusTag from '@/components/medical-ui/StatusTag';
import s from './marketing-dashboard.module.css';

// Interface labels as [English, Bengali] pairs.
const labels:Record<string,readonly [string,string]>={
  queued:['Queued','অপেক্ষমাণ'],retry:['Retry','পুনরায় চেষ্টা'],held:['On hold','স্থগিত'],accepted:['Sample accepted','নমুনা গৃহীত'],delivered:['Sample delivered','নমুনা পৌঁছেছে'],read:['Sample read','নমুনা পড়া হয়েছে'],
  failed:['Failed','ব্যর্থ'],open:['Open','খোলা'],claimed:['Claimed','দায়িত্ব নেওয়া হয়েছে'],awaiting_customer:['Awaiting customer reply','গ্রাহকের উত্তরের অপেক্ষা'],escalated:['Escalated','এসকেলেটেড'],closed:['Closed','বন্ধ'],
  utility:['Utility','Utility'],marketing:['Marketing','Marketing'],simulated_approved:['Sample approved','নমুনা অনুমোদিত'],draft:['Draft','খসড়া'],service:['Service consent','সেবার সম্মতি'],
  normal:['Normal','স্বাভাবিক'],critical:['Critical','জরুরি'],medical_service:['Medical service','মেডিকেল সেবা'],recruiting_agency:['Recruiting agency','রিক্রুটিং এজেন্সি'],
  customer_order:['Customer order','গ্রাহক অর্ডার'],partner_application:['Partner application','পার্টনার আবেদন'],partner_task:['Partner task','পার্টনারের কাজ'],
  payment_receipt:['Payment and receipt','পেমেন্ট ও রসিদ'],customer_complaint:['Complaint','অভিযোগ'],general_support:['General support','সাধারণ সহায়তা'],human_assistance:['Human assistance','মানব সহায়তা'],clarify:['Clarify the topic','বিষয় স্পষ্ট করুন'],
};
/** Language-aware labels and date/number formatting for the Official WhatsApp and AI interfaces. */
function useCommunicationText(){
  const {lang,t}=useMedicalPreferences();
  return useMemo(()=>{
    const locale=lang==='bn'?'bn-BD':'en-GB';
    const name=(value:string)=>{const pair=labels[value];return pair?t(pair[0],pair[1]):value;};
    const dateTime=(value:string)=>new Date(value).toLocaleString(locale,{timeZone:'Asia/Dhaka'});
    return {t,name,locale,dateTime};
  },[lang,t]);
}
type SectionProps={view:CommunicationView;busy:boolean;send:MedicalCommand;reply:RoutingReply|null};
function Routing({busy,send,reply}:SectionProps){
  const {t,name}=useCommunicationText();
  const [text,setText]=useState('');
  return <>
    <form className={s.form+' '+d.inquiry} onSubmit={event=>{event.preventDefault();send({action:'route',text});}}>
      <label>{t('Local sample question','লোকাল নমুনা প্রশ্ন')}<textarea required maxLength={500} value={text} onChange={event=>setText(event.target.value)}
        placeholder={t('How do I check my order status?','আমার অর্ডারের অবস্থা কীভাবে দেখব?')}/></label>
      <div><button disabled={busy} type="submit">{t('Test question routing','প্রশ্নের রাউটিং পরীক্ষা করুন')}</button></div>
    </form>
    <Link className={s.workspaces} href="/management/dashboard/ai-center" prefetch={false}>{t('Central AI Center','কেন্দ্রীয় AI Center')}</Link>
    {reply&&<section className={s.detail+' '+d.reply} aria-label={t('Routing result','রাউটিং ফলাফল')} aria-live="polite">
      <div className={b.rowHeading}><h3>{name(reply.intent)}</h3><StatusTag tone={reply.humanRequired?'warn':'info'}>{t('Sample AI assistance','নমুনা AI সহায়তা')}</StatusTag></div><p>{reply.reply}</p>
      {reply.requiresIdentity&&<p>{t('Identity verification in the portal is required to view your own information.','নিজের তথ্য দেখতে পোর্টালে পরিচয় যাচাই প্রয়োজন।')}</p>}
      {reply.humanRequired&&<p>{t('Proposed to be sent for approved human assistance.','অনুমোদিত মানব সহায়তার জন্য পাঠানোর প্রস্তাব।')}</p>}
      {reply.portalPath&&<Link className={s.workspaces} prefetch={false} href={reply.portalPath}>{t('Secure portal','নিরাপদ পোর্টাল')}</Link>}
    </section>}
  </>;
}
function Alerts({view}:{view:CommunicationView}){
  const {t,name,locale}=useCommunicationText();
  if(!view.alerts.length)return null;
  return <section className={s.detail}><h3>{t('Manager and Owner alerts','ম্যানেজার ও Owner alert')}</h3>
    <ul className={b.records}>{view.alerts.map(item=><li key={item.kind}><strong>{name(item.kind)} · {item.count.toLocaleString(locale)}</strong>
      <Link className={s.workspaces} prefetch={false} href={item.portalPath}>{t('Approved review','অনুমোদিত পর্যালোচনা')}</Link></li>)}</ul>
  </section>;
}
function PolicyForm({policy,send,busy}:{policy:NonNullable<CommunicationView['policy']>;send:MedicalCommand;busy:boolean}){
  const {t}=useCommunicationText();
  return <details className={s.detail}><summary>{t('Sample worker and complaint timings','নমুনা worker ও অভিযোগের সময়')}</summary>
    <form className={b.filters} onSubmit={event=>{
      event.preventDefault();
      const data=new FormData(event.currentTarget);
      const duration=(name:string)=>data.get(name)===''?null:Number(data.get(name));
      send({action:'configure_policy',maxAttempts:Number(data.get('maxAttempts')),
        minimumIntervalMinutes:Number(data.get('minimumIntervalMinutes')),maxPerDay:Number(data.get('maxPerDay')),
        reviewMinutes:duration('reviewMinutes'),criticalReviewMinutes:duration('criticalReviewMinutes')});
    }}>
      <label>{t('Maximum attempts','সর্বোচ্চ চেষ্টা')}<input type="number" name="maxAttempts" min={1} max={5} required defaultValue={policy.maxAttempts}/></label>
      <label>{t('Message interval (minutes)','মেসেজ বিরতি (মিনিট)')}<input type="number" name="minimumIntervalMinutes" min={1} max={1440} required defaultValue={policy.minimumIntervalMinutes}/></label>
      <label>{t('Maximum per 24 hours','২৪ ঘণ্টায় সর্বোচ্চ')}<input type="number" name="maxPerDay" min={1} max={20} required defaultValue={policy.maxPerDay}/></label>
      <label>{t('Complaint review (minutes)','অভিযোগ পর্যালোচনা (মিনিট)')}<input type="number" name="reviewMinutes" min={1} max={43200} defaultValue={policy.reviewMinutes??''}/></label>
      <label>{t('Critical review (minutes)','জরুরি পর্যালোচনা (মিনিট)')}<input type="number" name="criticalReviewMinutes" min={1} max={43200} defaultValue={policy.criticalReviewMinutes??''}/></label>
      <button disabled={busy} type="submit">{t('Save local policy','লোকাল নীতি সংরক্ষণ করুন')}</button>
    </form>
  </details>;
}
function Automation({view,send,busy}:SectionProps){
  const {t,name}=useCommunicationText();
  const manage=view.role!=='marketing';
  return <>
    <MedicalMetrics items={Object.entries(view.counts).filter(([key])=>key!=='complaints')
      .map(([key,value])=>[name(key),value] as const)}/>
    {view.consent&&<p className={b.notice}>{t('Service consent','সেবার সম্মতি')} {view.consent.service?t('granted','আছে'):t('not granted','নেই')} · {t('Marketing consent','প্রচারের সম্মতি')} {view.consent.marketing?t('granted','আছে'):t('not granted','নেই')}
      {' · '}{view.consent.optedOut?t('Has opted out of contact','যোগাযোগ থেকে সরে গেছেন'):t('Has not opted out of contact','যোগাযোগ থেকে সরে যাননি')}</p>}
    {manage&&<section className={s.detail}><h3>{t('Local webhook and worker tests','লোকাল webhook ও worker পরীক্ষা')}</h3>
      <div className={s.buttons}>
        <button disabled={busy} onClick={()=>send({action:'sync_sources'})}>{t('Fetch existing event references','বিদ্যমান ঘটনার রেফারেন্স আনুন')}</button>
        <button disabled={busy} onClick={()=>send({action:'simulate_inbound',scenario:'inquiry'})}>{t('Receive sample inquiry','নমুনা জিজ্ঞাসা গ্রহণ করুন')}</button>
        <button disabled={busy} onClick={()=>send({action:'simulate_inbound',scenario:'service_opt_in'})}>{t('Sample service opt-in','সেবা সম্মতির নমুনা')}</button>
        <button disabled={busy} onClick={()=>send({action:'simulate_inbound',scenario:'marketing_opt_in'})}>{t('Sample marketing opt-in','প্রচার সম্মতির নমুনা')}</button>
        <button disabled={busy} onClick={()=>send({action:'simulate_inbound',scenario:'opt_out'})}>{t('Opt-out sample','Opt-out নমুনা')}</button>
        <button disabled={busy} onClick={()=>send({action:'queue_notice',event:'customer_inquiry'})}>{t('Queue inquiry event','জিজ্ঞাসার ঘটনা রাখুন')}</button>
        <button disabled={busy} onClick={()=>send({action:'queue_notice',event:'customer_followup'})}>{t('Queue follow-up event','ফলো-আপ ঘটনা রাখুন')}</button>
        <button disabled={busy} onClick={()=>send({action:'queue_notice',event:'partner_recruitment'})}>{t('Queue partner recruitment event','পার্টনার নিয়োগের ঘটনা রাখুন')}</button>
        <button disabled={busy} onClick={()=>send({action:'process',outcome:'accepted'})}>{t('Run sample worker','নমুনা worker চালান')}</button>
        <button disabled={busy} onClick={()=>send({action:'process',outcome:'transient_failure'})}>{t('Test temporary failure','সাময়িক ব্যর্থতা পরীক্ষা')}</button>
        <button disabled={busy} onClick={()=>send({action:'process',outcome:'permanent_failure'})}>{t('Test permanent failure','স্থায়ী ব্যর্থতা পরীক্ষা')}</button>
      </div></section>}
    {view.events.length>0&&<ul className={b.records}>{view.events.map(row=><li className={d.record} key={row.id}>
      <div className={b.rowHeading}><strong>{row.event}</strong><StatusTag tone={row.status==='failed'?'danger':
        ['retry','held'].includes(row.status)?'warn':['accepted','delivered','read'].includes(row.status)?'success':'info'}>{name(row.status)}</StatusTag></div><small>{row.id} · {t('Attempts','চেষ্টা')} {row.attempts}{row.reason?' · '+row.reason:''}</small>
      <Link prefetch={false} className={s.workspaces} href={row.portalPath}>{t('Related portal','সংশ্লিষ্ট পোর্টাল')}</Link>
      {manage&&(row.status==='accepted'||row.status==='delivered')&&<div className={s.buttons}>
        {row.status==='accepted'&&<button disabled={busy} onClick={()=>send({action:'simulate_delivery',id:row.id,stage:'delivered'})}>{t('Sample delivery','নমুনা ডেলিভারি')}</button>}
        <button disabled={busy} onClick={()=>send({action:'simulate_delivery',id:row.id,stage:'read'})}>{t('Sample read','নমুনা পড়া হয়েছে')}</button>
        {row.status==='accepted'&&<button disabled={busy} onClick={()=>send({action:'simulate_delivery',id:row.id,stage:'failed'})}>{t('Sample delivery failed','নমুনা ডেলিভারি ব্যর্থ')}</button>}
      </div>}
    </li>)}</ul>}
    <Alerts view={view}/>
    {view.role==='master'&&view.policy&&<PolicyForm policy={view.policy} send={send} busy={busy}/>}
    <details className={s.detail}><summary>{t('Templates and required consent','টেমপ্লেট ও প্রয়োজনীয় সম্মতি')}</summary>
      <ul className={b.records}>{view.templates.map(tpl=><li key={tpl.event}>
        <strong>{tpl.name}</strong><small>{tpl.language} · {name(tpl.category)} · v{tpl.version} · {name(tpl.approval)} · {name(tpl.consent)}</small>
        <small>{t('Event','ঘটনা')} {tpl.event} · {t('Variables','ভেরিয়েবল')} {tpl.variables.join(', ')}</small>
      </li>)}</ul>
      <p>{deferredNotices.join(' · ')} — {t('usage contract prepared, not an active event','ব্যবহারের চুক্তি প্রস্তুত, সক্রিয় ঘটনা নয়')}।</p>
    </details>
  </>;
}
function Complaints({view,send,busy}:SectionProps){
  const {t,name,dateTime}=useCommunicationText();
  if(view.role==='marketing')return <p className={b.notice}>{t('An approved manager session is required to view complaint records.','অভিযোগের নথি দেখতে অনুমোদিত ম্যানেজার সেশন প্রয়োজন।')}</p>;
  return <>
    <MedicalMetrics items={[[ t('Complaints in this scope','এই পরিসরের অভিযোগ'),view.counts.complaints]]}/>
    <div className={s.buttons}>
      <button disabled={busy} onClick={()=>send({action:'simulate_inbound',scenario:'complaint'})}>{t('Receive sample complaint','নমুনা অভিযোগ গ্রহণ করুন')}</button>
      <button disabled={busy} onClick={()=>send({action:'simulate_inbound',scenario:'critical_complaint'})}>{t('Critical complaint sample','জরুরি অভিযোগের নমুনা')}</button>
    </div>
    {view.complaints.length>0&&<ul className={b.records}>{view.complaints.map(row=><li className={d.record} key={row.id} data-medical-tone={row.state==='closed'?'success':row.priority==='critical'?'danger':'warn'}>
      <div className={b.rowHeading}><strong>{row.id} · {name(row.priority)}</strong><StatusTag tone={row.state==='closed'?
        'success':row.priority==='critical'?'danger':row.state==='awaiting_customer'?'info':'warn'}>{name(row.state)}</StatusTag></div>
      <p>{name(row.category)} · {row.assignee?t('Owner assigned','দায়িত্ব বরাদ্দ হয়েছে'):t('Awaiting an owner','দায়িত্বের অপেক্ষা')} · {row.dueAt?dateTime(row.dueAt):t('No configured time','কনফিগার করা সময় নেই')}</p>
      {row.history.length>0&&<details><summary>{t('Complaint history','অভিযোগের ইতিহাস')}</summary><ul className={s.history}>
        {row.history.map((event,index)=><li key={event.at+'-'+index}>{name(event.action)} · {dateTime(event.at)}</li>)}
      </ul></details>}
      <div className={s.buttons}>
        {row.state==='open'&&<button disabled={busy} onClick={()=>send({action:'complaint',id:row.id,decision:'claim'})}>{t('Take ownership','দায়িত্ব নিন')}</button>}
        {row.assignee==='self'&&(row.state==='claimed'||row.state==='escalated')&&<button disabled={busy} onClick={()=>send({action:'complaint',id:row.id,decision:'answer'})}>{t('Record resolution details','সমাধানের তথ্য নথিভুক্ত করুন')}</button>}
        {row.assignee==='self'&&row.state==='claimed'&&<button disabled={busy} onClick={()=>send({action:'complaint',id:row.id,decision:'escalate'})}>{t('Escalate','এসকেলেট করুন')}</button>}
        {row.state==='awaiting_customer'&&<button disabled={busy} onClick={()=>send({action:'simulate_inbound',scenario:'customer_confirmed',id:row.id})}>{t('Sample customer confirmation','নমুনা গ্রাহক নিশ্চিতকরণ')}</button>}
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
