import { useState } from 'react';
import Link from 'next/link';
import type {PartnerAvailability, PartnerProfile, PartnerSupportCategory, PartnerTaskView} from '@/lib/medical/partner-registry';
import {requiredDocumentKinds} from '@/lib/medical/task';
import {documentLabels} from '../document-labels';
import {capabilityName, localNumber} from './partner-api';
import {useMedicalPreferences} from '@/components/medical-ui/MedicalPreferences';
import type {MedicalLanguage} from '@/lib/medical/ui-preferences';
import {ProfileStatus, Status} from './PartnerStatus';
import styles from './partners.module.css';

export type Update = (payload: Record<string,unknown>, message: string) => void;
const supportLabels: Record<PartnerSupportCategory,readonly [string,string]> = {general:['General support', 'সাধারণ সহায়তা'],assignment:['Assigned work', 'নির্ধারিত কাজ'],documents:['Document collection', 'নথি সংগ্রহ'],payment:['Payment amount due', 'প্রাপ্য টাকার হিসাব'],complaint:['Complaint', 'অভিযোগ']};
const taskStates: Record<PartnerTaskView['status'],readonly [string,string]> = {awaiting_confirmation:['Waiting for confirmation', 'নিশ্চিত করার অপেক্ষায়'],pending_documents:['Document collection in progress', 'নথি সংগ্রহ চলছে'],complete:['Document collection complete', 'নথি সংগ্রহ সম্পন্ন']};
export const readableDate = (iso:string,lang:MedicalLanguage='bn') => new Intl.DateTimeFormat(lang==='en'?'en-GB':'bn-BD',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Dhaka'}).format(new Date(iso));

function Task({task,profile,busy,update}:{task:PartnerTaskView;profile:PartnerProfile;busy:boolean;update:Update}) {
  const {lang,t}=useMedicalPreferences();const num=(v:number)=>localNumber(v,lang);
  const mutable=profile.state==='active'||profile.state==='unavailable';
  return <section className={styles.task}>
    <div className={styles.sectionHeading}><h3>{t('Order', 'অর্ডার')} <bdi>{task.orderId}</bdi></h3>
      <Status tone={task.status==='complete'?'good':task.status==='awaiting_confirmation'?'warning':'info'}>{t(...taskStates[task.status])}</Status></div>
    <p>{num(task.documents.length)} {t('/ 3 documents', '/ ৩ নথি')}</p>
    <progress max={3} value={task.documents.length} aria-label={t('Verified document progress', 'যাচাইকৃত নথির অগ্রগতি')}/>
    {mutable && !task.confirmedAt && <button className={styles.primary} disabled={busy} onClick={()=>update({action:'confirm',id:profile.id,taskId:task.id},t('Order confirmed.', 'অর্ডার নিশ্চিত হয়েছে।'))}>{t('Confirm order', 'অর্ডার নিশ্চিত করুন')}</button>}
    {task.confirmedAt && <p>{t('Order confirmed.', 'অর্ডার নিশ্চিত হয়েছে।')}</p>}
    {task.status!=='complete' && <p>{t('To submit documents, open the order from your active assignments.', 'নথি জমা দিতে নিজের সক্রিয় বরাদ্দের অর্ডার খুলুন।')} <Link href="/medical/partners/documents" prefetch={false}>{t('View my document collection', 'নিজের নথি সংগ্রহ দেখুন')}</Link></p>}
    <details className={styles.details}><summary>{t('View job status', 'কাজের অবস্থা দেখুন')}</summary>
      <dl className={styles.facts}><div><dt>{t('Deadline', 'সময়সীমা')}</dt><dd>{task.deadlineAt?readableDate(task.deadlineAt,lang):t('Starts once the order is confirmed', 'অর্ডার নিশ্চিত হলে শুরু হবে')}</dd></div>
        {requiredDocumentKinds.map(k=><div key={k}><dt>{t(documentLabels[k].en,documentLabels[k].bn)}</dt><dd>{task.documents.includes(k)?t('Verified sample', 'যাচাইকৃত নমুনা'):t('Pending', 'অপেক্ষমাণ')}</dd></div>)}
        <div><dt>{t('Agreed fee for this job', 'এই কাজের সম্মত ফি')}</dt><dd>{num(task.feeMinor/100)} {t('BDT', 'টাকা')}</dd></div>
        <div><dt>{t('Payment reference', 'প্রাপ্য টাকার রেফারেন্স')}</dt><dd>{task.payableRef??t('Not created yet', 'এখনও তৈরি হয়নি')}</dd></div></dl>
      <p>{t('Finishing document collection does not replace the separate checks for the medical test, fitness or payment.', 'নথি সংগ্রহ শেষ হলেও মেডিকেল পরীক্ষা, ফিটনেস বা টাকা পরিশোধ পৃথকভাবে যাচাই হয়।')}</p>
    </details></section>;
}

function Availability({profile,busy,update}:{profile:PartnerProfile;busy:boolean;update:Update}) {
  const t=useMedicalPreferences().t;
  const [value,setValue]=useState<PartnerAvailability>(profile.availability);
  return <details className={styles.details}><summary>{t('Working hours and capacity', 'কাজের সময় ও সক্ষমতা')}</summary>
    <form onSubmit={e=>{e.preventDefault();update({action:'availability',id:profile.id,availability:value},t('Availability and working hours updated.', 'প্রাপ্যতা ও সময় হালনাগাদ হয়েছে।'));}}>
      <fieldset className={styles.fields} disabled={busy}><legend>{t('Availability for new jobs', 'নতুন কাজ নেওয়ার অবস্থা')}</legend>
        <label className={styles.check}><input type="checkbox" checked={value.available} onChange={e=>setValue({...value,available:e.target.checked})}/>{t('Ready to accept new jobs', 'নতুন কাজ নিতে প্রস্তুত')}</label>
        <div className={styles.grid}><label>{t('Work start time', 'কাজ শুরুর সময়')}<input type="time" required value={value.opens} onChange={e=>setValue({...value,opens:e.target.value})}/></label>
          <label>{t('Work end time', 'কাজ শেষের সময়')}<input type="text" required pattern="([01][0-9]|2[0-3]):[0-5][0-9]|24:00" dir="ltr" value={value.closes} onChange={e=>setValue({...value,closes:e.target.value})}/></label>
          <label>{t('How many jobs can you take?', 'কয়টি কাজ নিতে পারবেন?')}<input required type="number" min={value.available?1:0} max={10000} step={1} value={value.capacity} onChange={e=>setValue({...value,capacity:e.target.valueAsNumber||0})}/></label></div>
        <p>{t('Times are Bangladesh local time. If you stop taking new jobs, your past order history is kept.', 'সময় বাংলাদেশের স্থানীয় সময়। নতুন কাজ বন্ধ করলে আগের অর্ডারের ইতিহাস থাকবে।')}</p>
        <button type="submit" className={styles.secondary}>{t('Save availability', 'প্রাপ্যতা সংরক্ষণ করুন')}</button>
      </fieldset></form></details>;
}

export default function Dashboard({profile,busy,update}:{profile:PartnerProfile;busy:boolean;update:Update}) {
  const {lang,t}=useMedicalPreferences();const num=(v:number)=>localNumber(v,lang);
  const [category,setCategory]=useState<PartnerSupportCategory>('general');
  const current=profile.tasks.filter(t=>t.status!=='complete');
  const history=profile.tasks.filter(t=>t.status==='complete');
  return <div className={styles.card}>
    <div className={styles.sectionHeading}><h2>{profile.institutionName}</h2><ProfileStatus state={profile.state}/></div>
    <p>{t('Application', 'আবেদন')} <bdi>{profile.id}</bdi></p>
    {profile.state==='draft'||profile.state==='information_required'?<Link className={styles.secondary} href="/medical/partners/apply" prefetch={false}>{t('Edit application', 'আবেদন সম্পাদনা করুন')}</Link>:null}
    <h2 className={styles.workHeading}>{t('My assigned work', 'আমার নির্ধারিত কাজ')} <span>{num(current.length)}</span></h2>{current.length?current.map(task=><Task {...{task,profile,busy,update}} key={task.id}/>):<p className={styles.empty}>{t('You have no jobs in progress right now.', 'বর্তমানে আপনার জন্য কোনো চলমান কাজ নেই।')}</p>}
    {history.length>0&&<details className={styles.details}><summary>{t('Completed work and payment records (', 'সম্পন্ন কাজ ও প্রাপ্য টাকার হিসাব (')}{num(history.length)})</summary>{history.map(task=><Task {...{task,profile,busy,update}} key={task.id}/>)}</details>}
    <details className={styles.details}><summary>{t('Institution details and approved services', 'প্রতিষ্ঠানের তথ্য ও অনুমোদিত সেবা')}</summary>
      <dl className={styles.facts}><div><dt>{t('Institution ID', 'প্রতিষ্ঠানের পরিচয়')}</dt><dd>{profile.partnerId??t('Awaiting approval', 'অনুমোদনের অপেক্ষায়')}</dd></div>
        <div><dt>{t('Services', 'সেবা')}</dt><dd>{profile.capabilities.map(c=>capabilityName(c,lang)).join(', ')||t('Not approved yet', 'এখনও অনুমোদিত নয়')}</dd></div>
        <div><dt>{t('Application submitted', 'আবেদন জমার সময়')}</dt><dd>{profile.appliedAt?readableDate(profile.appliedAt,lang):t('Draft', 'খসড়া')}</dd></div>
        <div><dt>{t('Working hours', 'কাজের সময়')}</dt><dd>{profile.availability.opens} – {profile.availability.closes}</dd></div></dl></details>
    {['active','unavailable'].includes(profile.state)&&<Availability key={profile.revision} {...{profile,busy,update}}/>}
    <details id="partner-support" className={styles.details}><summary>{t('Support and complaints', 'সহায়তা ও অভিযোগ')}</summary>
      <label>{t('Topic', 'বিষয়')}<select value={category} onChange={e=>setCategory(e.target.value as PartnerSupportCategory)}>{Object.entries(supportLabels).map(([value,label])=><option key={value} value={value}>{t(...label)}</option>)}</select></label>
      <button type="button" className={styles.secondary} disabled={busy} onClick={()=>update({action:'support',id:profile.id,category},t('Support request recorded.', 'সহায়তার অনুরোধ নথিভুক্ত হয়েছে।'))}>{t('Send a support request', 'সহায়তার অনুরোধ জানান')}</button>
      {profile.support.length>0&&<ul>{profile.support.map(s=><li key={s.id}>{t(...supportLabels[s.category])} {t('· Awaiting resolution ·', '· সমাধানের অপেক্ষায় ·')} <bdi>{s.id}</bdi></li>)}</ul>}
    </details></div>;
}
