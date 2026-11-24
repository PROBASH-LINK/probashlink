import { useState } from 'react';
import Link from 'next/link';
import type {PartnerAvailability, PartnerProfile, PartnerSupportCategory, PartnerTaskView} from '@/lib/medical/partner-registry';
import {requiredDocumentKinds, type DocumentKind} from '@/lib/medical/task';
import {documentLabels} from '../document-labels';
import {bnNumber, capabilityNames, stateNames} from './partner-api';
import styles from './partners.module.css';

export type Update = (payload: Record<string,unknown>, message: string) => void;
const supportLabels: Record<PartnerSupportCategory,string> = {general:'সাধারণ সহায়তা',assignment:'নির্ধারিত কাজ',documents:'নথি সংগ্রহ',payment:'প্রাপ্য টাকার হিসাব',complaint:'অভিযোগ'};
const taskStates = {awaiting_confirmation:'নিশ্চিত করার অপেক্ষায়',pending_documents:'নথি সংগ্রহ চলছে',complete:'নথি সংগ্রহ সম্পন্ন'};
export const readableDate = (iso:string) => new Intl.DateTimeFormat('bn-BD',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Dhaka'}).format(new Date(iso));

function Task({task,profile,busy,update}:{task:PartnerTaskView;profile:PartnerProfile;busy:boolean;update:Update}) {
  const remaining=requiredDocumentKinds.filter(kind=>!task.documents.includes(kind));
  const [choice,setChoice]=useState<DocumentKind>();
  const selected=choice&&remaining.includes(choice)?choice:remaining[0];
  const mutable=profile.state==='active'||profile.state==='unavailable';
  return <section className={styles.task}><h3>অর্ডার <bdi>{task.orderId}</bdi></h3>
    <p>{taskStates[task.status]} · {bnNumber(task.documents.length)} / ৩ নথি</p>
    {mutable && <><button className={styles.primary} disabled={busy||!!task.confirmedAt} onClick={()=>update({action:'confirm',id:profile.id,taskId:task.id},'অর্ডার নিশ্চিত হয়েছে।')}>{task.confirmedAt?'অর্ডার নিশ্চিত হয়েছে':'অর্ডার নিশ্চিত করুন'}</button>
      <fieldset className={styles.group} disabled={busy||!task.confirmedAt||!selected}><legend>তিনটি প্রয়োজনীয় নথি জমা</legend>
        <label>নমুনা নথি<select value={selected??''} onChange={e=>setChoice(remaining.find(k=>k===e.target.value))}>
          {!remaining.length&&<option value="">সব নথি যাচাই হয়েছে</option>}
          {remaining.map(k=><option key={k} value={k}>{documentLabels[k].bn}</option>)}</select></label>
        <button className={styles.secondary} type="button" onClick={()=>selected&&update({action:'upload',id:profile.id,taskId:task.id,kind:selected},'নমুনা নথির যাচাই নথিভুক্ত হয়েছে।')}>নমুনা নথি জমা দিন</button>
      </fieldset></>}
    <details className={styles.details}><summary>কাজের অবস্থা দেখুন</summary>
      <dl className={styles.facts}><div><dt>সময়সীমা</dt><dd>{task.deadlineAt?readableDate(task.deadlineAt):'অর্ডার নিশ্চিত হলে শুরু হবে'}</dd></div>
        {requiredDocumentKinds.map(k=><div key={k}><dt>{documentLabels[k].bn}</dt><dd>{task.documents.includes(k)?'যাচাইকৃত নমুনা':'অপেক্ষমাণ'}</dd></div>)}
        <div><dt>এই কাজের সম্মত ফি</dt><dd>{bnNumber(task.feeMinor/100)} টাকা</dd></div>
        <div><dt>প্রাপ্য টাকার রেফারেন্স</dt><dd>{task.payableRef??'এখনও তৈরি হয়নি'}</dd></div></dl>
      <p>নথি সংগ্রহ শেষ হলেও মেডিকেল পরীক্ষা, ফিটনেস বা টাকা পরিশোধ পৃথকভাবে যাচাই হয়।</p>
    </details></section>;
}

function Availability({profile,busy,update}:{profile:PartnerProfile;busy:boolean;update:Update}) {
  const [value,setValue]=useState<PartnerAvailability>(profile.availability);
  return <details className={styles.details}><summary>কাজের সময় ও সক্ষমতা</summary>
    <form onSubmit={e=>{e.preventDefault();update({action:'availability',id:profile.id,availability:value},'প্রাপ্যতা ও সময় হালনাগাদ হয়েছে।');}}>
      <fieldset className={styles.fields} disabled={busy}><legend>নতুন কাজ নেওয়ার অবস্থা</legend>
        <label className={styles.check}><input type="checkbox" checked={value.available} onChange={e=>setValue({...value,available:e.target.checked})}/>নতুন কাজ নিতে প্রস্তুত</label>
        <div className={styles.grid}><label>কাজ শুরুর সময়<input type="time" required value={value.opens} onChange={e=>setValue({...value,opens:e.target.value})}/></label>
          <label>কাজ শেষের সময়<input type="text" required pattern="([01][0-9]|2[0-3]):[0-5][0-9]|24:00" dir="ltr" value={value.closes} onChange={e=>setValue({...value,closes:e.target.value})}/></label>
          <label>কয়টি কাজ নিতে পারবেন?<input required type="number" min={value.available?1:0} max={10000} step={1} value={value.capacity} onChange={e=>setValue({...value,capacity:e.target.valueAsNumber||0})}/></label></div>
        <p>সময় বাংলাদেশের স্থানীয় সময়। নতুন কাজ বন্ধ করলে আগের অর্ডারের ইতিহাস থাকবে।</p>
        <button type="submit" className={styles.secondary}>প্রাপ্যতা সংরক্ষণ করুন</button>
      </fieldset></form></details>;
}

export default function Dashboard({profile,busy,update}:{profile:PartnerProfile;busy:boolean;update:Update}) {
  const [category,setCategory]=useState<PartnerSupportCategory>('general');
  const current=profile.tasks.filter(t=>t.status!=='complete');
  const history=profile.tasks.filter(t=>t.status==='complete');
  return <div className={styles.card}><h2>{profile.institutionName}</h2><p>{stateNames[profile.state]} · আবেদন <bdi>{profile.id}</bdi></p>
    {profile.state==='draft'||profile.state==='information_required'?<Link className={styles.secondary} href="/medical/partners/apply" prefetch={false}>আবেদন সম্পাদনা করুন</Link>:null}
    <h2>আমার নির্ধারিত কাজ</h2>{current.length?current.map(task=><Task {...{task,profile,busy,update}} key={task.id}/>):<p>বর্তমানে আপনার জন্য কোনো চলমান কাজ নেই।</p>}
    {history.length>0&&<details className={styles.details}><summary>সম্পন্ন কাজ ও প্রাপ্য টাকার হিসাব ({bnNumber(history.length)})</summary>{history.map(task=><Task {...{task,profile,busy,update}} key={task.id}/>)}</details>}
    <details className={styles.details}><summary>প্রতিষ্ঠানের তথ্য ও অনুমোদিত সেবা</summary>
      <dl className={styles.facts}><div><dt>প্রতিষ্ঠানের পরিচয়</dt><dd>{profile.partnerId??'অনুমোদনের অপেক্ষায়'}</dd></div>
        <div><dt>সেবা</dt><dd>{profile.capabilities.map(c=>capabilityNames[c]).join(', ')||'এখনও অনুমোদিত নয়'}</dd></div>
        <div><dt>আবেদন জমার সময়</dt><dd>{profile.appliedAt?readableDate(profile.appliedAt):'খসড়া'}</dd></div>
        <div><dt>কাজের সময়</dt><dd>{profile.availability.opens} – {profile.availability.closes}</dd></div></dl></details>
    {['active','unavailable'].includes(profile.state)&&<Availability key={profile.revision} {...{profile,busy,update}}/>}
    <details id="partner-support" className={styles.details}><summary>সহায়তা ও অভিযোগ</summary>
      <label>বিষয়<select value={category} onChange={e=>setCategory(e.target.value as PartnerSupportCategory)}>{Object.entries(supportLabels).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
      <button type="button" className={styles.secondary} disabled={busy} onClick={()=>update({action:'support',id:profile.id,category},'সহায়তার অনুরোধ নথিভুক্ত হয়েছে।')}>সহায়তার অনুরোধ জানান</button>
      {profile.support.length>0&&<ul>{profile.support.map(s=><li key={s.id}>{supportLabels[s.category]} · সমাধানের অপেক্ষায় · <bdi>{s.id}</bdi></li>)}</ul>}
    </details></div>;
}
