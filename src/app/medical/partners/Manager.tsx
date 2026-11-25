import { useState } from 'react';
import {partnerEffectiveState, partnerQualityEvidence, partnerReviewReasons, type Capability, type PartnerProfile, type PartnerReviewInput, type ReviewAction} from '@/lib/medical/partner-registry';
import {summarizePartnerCoverage} from '@/lib/medical/partner-coverage';
import {bnNumber, capabilityNames, stateNames} from './partner-api';
import {readableDate, type Update} from './Dashboard';
import {ProfileStatus} from './PartnerStatus';
import styles from './partners.module.css';

const actionNames:Record<ReviewAction,string>={begin_review:'পর্যালোচনা শুরু করুন',request_info:'অতিরিক্ত তথ্য চান',verify_identity:'পরিচয় যাচাই নথিভুক্ত করুন',verify_license:'লাইসেন্স যাচাই নথিভুক্ত করুন',verify_capabilities:'সেবার প্রমাণ যাচাই করুন',verify:'যাচাই সম্পন্ন করুন',approve:'কার্যক্রমের অনুমোদন দিন',suspend:'সাময়িক স্থগিত করুন',reject:'আবেদন প্রত্যাখ্যান করুন',resume:'কার্যক্রম পুনরায় চালু করুন',seed_demo_task:'একটি নমুনা কাজ দিন'};
const reasons:Record<ReviewAction,string>={begin_review:'আবেদন যাচাইয়ের জন্য গ্রহণ',request_info:'আবেদনে প্রয়োজনীয় তথ্য অসম্পূর্ণ',verify_identity:'নমুনা পরিচয় প্রমাণ যাচাই',verify_license:'নমুনা লাইসেন্স ও মেয়াদ যাচাই',verify_capabilities:'সেবাভিত্তিক পৃথক নমুনা প্রমাণ যাচাই',verify:'প্রয়োজনীয় যাচাই সম্পন্ন',approve:'যাচাই শেষে কার্যক্রমের অনুমোদন',suspend:'কার্যক্রম পর্যালোচনার জন্য স্থগিত',reject:'প্রযোজ্য শর্ত অপূর্ণ',resume:'পুনরায় কার্যক্রমের অনুমোদন',seed_demo_task:'যোগ্য প্রতিষ্ঠানকে স্থানীয় নমুনা কাজ'};
const reviews:Record<PartnerProfile['state'],ReviewAction[]>={draft:[],submitted:['begin_review','reject'],under_review:['verify_identity','verify_license','verify_capabilities','verify','request_info','reject'],information_required:[],verified:['approve','reject'],active:['seed_demo_task','suspend'],unavailable:['suspend'],suspended:['resume'],rejected:[],expired:['begin_review']};
const recLabels:Record<string,string>={no_eligible_partner:'যোগ্য পার্টনার নেই',review_missing_evidence:'চাহিদার তথ্য যাচাই প্রয়োজন',repeated_assignment_failures:'বারবার বরাদ্দ ব্যর্থ',capacity_gap:'সক্ষমতায় ঘাটতি',high_demand:'চাহিদা বেশি',monitor:'পর্যবেক্ষণ করুন',pause_recruitment:'বর্তমানে নিয়োগ বিরতি'};

export function Review({profile,now,busy,update}:{profile:PartnerProfile;now:number;busy:boolean;update:Update}){
  const [choice,setChoice]=useState<ReviewAction|''>('');
  const [expiry,setExpiry]=useState('');
  const [caps,setCaps]=useState<Capability[]>([]);
  const [fee,setFee]=useState('');
  const [confirmed,setConfirmed]=useState(false);
  const state=partnerEffectiveState(profile,now);
  const quality=partnerQualityEvidence(profile);
  const canVerify=(c:Capability)=>!['home_service','sample_collection','other_verified'].includes(c)||!!profile.supportingCapabilities?.includes(c);
  const actions=reviews[state].filter(a=>a!=='verify_identity'||!profile.verification.identity)
    .filter(a=>a!=='verify_license'||!profile.verification.license)
    .filter(a=>a!=='seed_demo_task'||(!profile.tasks.length&&profile.capabilities.includes('document_collection')&&profile.availability.available&&profile.availability.capacity>0));
  return <article className={styles.review}><div className={styles.sectionHeading}><h3>{profile.institutionName}</h3><ProfileStatus state={state}/></div>
    <p>আবেদন <bdi>{profile.id}</bdi></p>
    <dl className={styles.facts}>
      <div><dt>পরিচয় / লাইসেন্স</dt><dd>{profile.verification.identity?'পরিচয় যাচাইকৃত':'পরিচয় যাচাই বাকি'} · {profile.verification.license?'লাইসেন্স যাচাইকৃত':'লাইসেন্স যাচাই বাকি'}</dd></div>
      <div><dt>সংযুক্ত নমুনা প্রমাণ</dt><dd>{[profile.documents.license?'লাইসেন্স':'',profile.documents.photo?'প্রতিষ্ঠানের ছবি':''].filter(Boolean).join(', ')||'নেই'}</dd></div>
      <div><dt>লাইসেন্সের মেয়াদ</dt><dd>{profile.verification.expiresOn??'নথিভুক্ত হয়নি'}</dd></div>
      <div><dt>অনুমোদিত সেবা</dt><dd>{profile.capabilities.map(c=>capabilityNames[c]).join(', ')||'নেই'}</dd></div>
      <div><dt>সক্ষমতা / চলমান কাজ</dt><dd>{bnNumber(profile.availability.capacity)} / {bnNumber(profile.tasks.filter(t=>t.status!=='complete').length)}</dd></div>
      <div><dt>সম্পন্ন কাজ / অভিযোগ</dt><dd>{bnNumber(quality.completed)} / {bnNumber(quality.openComplaints)}</dd></div>
    </dl>
    {actions.length>0&&<form onSubmit={e=>{e.preventDefault();if(!choice||!confirmed)return;
      const review:PartnerReviewInput={action:choice,reason:partnerReviewReasons[choice]};
      if(choice==='verify_license')review.expiresOn=expiry;
      if(choice==='verify_capabilities'){review.capabilities=caps;review.evidenceKinds=caps;}
      if(choice==='seed_demo_task')review.feeMinor=Math.round(Number(fee)*100);
      update({action:'review',id:profile.id,review},'পর্যালোচনার সিদ্ধান্ত নথিভুক্ত হয়েছে।');}}>
      <fieldset className={styles.fields} disabled={busy}><legend>পর্যালোচনার সিদ্ধান্ত</legend>
        <label>পদক্ষেপ<select required value={choice} onChange={e=>{setChoice(e.target.value as ReviewAction|'');setConfirmed(false);}}>
          <option value="">পদক্ষেপ বাছুন</option>{actions.map(a=><option key={a} value={a}>{actionNames[a]}</option>)}</select></label>
        {choice==='verify_license'&&<label>যাচাইকৃত নমুনা লাইসেন্সের মেয়াদ<input type="date" required value={expiry} onChange={e=>setExpiry(e.target.value)}/></label>}
        {choice==='verify_capabilities'&&<fieldset className={styles.group}><legend>যে সেবাগুলোর পৃথক নমুনা প্রমাণ মিলেছে</legend>
          {profile.requestedCapabilities.map(c=><label className={styles.check} key={c}><input type="checkbox" checked={caps.includes(c)} disabled={!canVerify(c)} onChange={e=>setCaps(e.target.checked?[...caps,c]:caps.filter(x=>x!==c))}/>{capabilityNames[c]}{!canVerify(c)&&' · পৃথক প্রমাণ জমা হয়নি'}</label>)}</fieldset>}
        {choice==='seed_demo_task'&&<label>সম্মত নথি সংগ্রহ ফি (টাকা)<input type="number" required min="0" max="500" step="0.01" value={fee} onChange={e=>setFee(e.target.value)}/></label>}
        {choice&&<label className={styles.check}><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/>কারণ ও প্রমাণ পর্যালোচনা করেছি: {reasons[choice]}।</label>}
        <button className={styles.primary} disabled={!choice||!confirmed||(choice==='verify_capabilities'&&!caps.length)}>সিদ্ধান্ত সংরক্ষণ করুন</button>
      </fieldset></form>}
    <details className={styles.details}><summary>কাজের মান ও সময়সীমা</summary>
      <dl className={styles.facts}><div><dt>নির্ধারিত / নিশ্চিত কাজ</dt><dd>{bnNumber(quality.assigned)} / {bnNumber(quality.confirmed)}</dd></div>
        <div><dt>সম্পন্ন / সময়ের মধ্যে সম্পন্ন</dt><dd>{bnNumber(quality.completed)} / {bnNumber(quality.metDeadline)}</dd></div>
        <div><dt>নিষ্পত্তির অপেক্ষায় অভিযোগ</dt><dd>{bnNumber(quality.openComplaints)}</dd></div></dl>
      <p>নথি প্রত্যাখ্যানের হার ও সেবার রেটিংয়ের জন্য যাচাইকৃত পরিমাপ নেই।</p>
    </details>
    <details className={styles.details}><summary>সিদ্ধান্ত, অভিযোগ ও প্রাপ্য টাকার ইতিহাস</summary>
      {profile.reviews.length?<ul>{profile.reviews.map((r,i)=><li key={i}>{actionNames[r.action]} · {readableDate(r.at)} · {r.reviewer}{r.evidenceRef&&<> · <bdi>{r.evidenceRef}</bdi></>}</li>)}</ul>:<p>কোনো সিদ্ধান্ত নথিভুক্ত হয়নি।</p>}
      {profile.support.map(s=><p key={s.id}>সহায়তার অনুরোধ · <bdi>{s.id}</bdi> · সমাধানের অপেক্ষায়</p>)}
      {profile.tasks.filter(t=>t.payableRef).map(t=><p key={t.id}>প্রাপ্য টাকার রেফারেন্স · <bdi>{t.payableRef}</bdi> · {bnNumber(t.feeMinor/100)} টাকা</p>)}
    </details></article>;
}

export default function Manager({profiles,busy,update}:{profiles:PartnerProfile[];busy:boolean;update:Update}){
  const [region,setRegion]=useState('');
  const [pick,setPick]=useState('');
  const [phase,setPhase]=useState<''|PartnerProfile['state']>('');
  const [now]=useState(()=>Date.now());
  const coverage=summarizePartnerCoverage(profiles,now);
  const filtered=profiles.filter(p=>!phase||partnerEffectiveState(p,now)===phase);
  const selected=filtered.find(p=>p.id===pick)??filtered[0];
  const covered=coverage.filter(r=>r.availablePartners>0).length;
  return <div className={styles.card}><h2>সারা দেশের মেডিকেল খাত</h2>
    <dl className={styles.metrics}>
      <div><dt>নমুনা রেজিস্ট্রিতে প্রতিষ্ঠান</dt><dd>{bnNumber(profiles.length)}</dd></div>
      <div><dt>কাজের যোগ্য পার্টনার আছে এমন জেলা</dt><dd>{bnNumber(covered)}</dd></div>
      <div><dt>কাজের যোগ্য পার্টনার নেই এমন জেলা</dt><dd>{bnNumber(coverage.length-covered)}</dd></div>
    </dl>
    <details className={styles.details}><summary>জেলাভিত্তিক সেবা, চাহিদা ও সক্ষমতা ({bnNumber(coverage.length)} জেলা)</summary>
      <label>বিভাগ<select value={region} onChange={e=>setRegion(e.target.value)}><option value="">সব বিভাগ</option>
        {coverage.filter((r,i,a)=>i===a.findIndex(x=>x.division===r.division)).map(r=><option key={r.division} value={r.division}>{r.divisionBn}</option>)}</select></label>
      <ul className={styles.coverage}>{coverage.filter(row=>!region||row.division===region).map(row=><li key={row.district}><strong>{row.districtBn}</strong>
        <span>যোগ্য {bnNumber(row.availablePartners)} · সক্রিয় {bnNumber(row.activePartners)} · আবেদন {bnNumber(row.pendingApplications)} · বাকি সক্ষমতা {bnNumber(row.remainingCapacity)}</span>
        <small>{recLabels[row.recruitment]??'পর্যালোচনার অপেক্ষায়'}</small></li>)}</ul>
    </details>
    <h2>আবেদন ও যাচাইয়ের সারি</h2><label>অবস্থা<select value={phase} onChange={e=>{setPhase(e.target.value as typeof phase);setPick('');}}>
      <option value="">সব অবস্থা</option>{Object.entries(stateNames).map(([v,label])=><option value={v} key={v}>{label}</option>)}</select></label>
    {!selected?<p className={styles.empty}>এই তালিকায় কোনো আবেদন নেই।</p>:<><label>প্রতিষ্ঠান নির্বাচন করুন<select value={selected.id} onChange={e=>setPick(e.target.value)}>
      {filtered.map(p=><option key={p.id} value={p.id}>{p.institutionName} · {stateNames[partnerEffectiveState(p,now)]}</option>)}</select></label>
      <Review key={selected.id+'/'+selected.revision} profile={selected} {...{now,busy,update}}/></>}
  </div>;
}
