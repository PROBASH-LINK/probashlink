import { useState } from 'react';
import {partnerEffectiveState, partnerQualityEvidence, partnerReviewReasons, type Capability, type PartnerProfile, type PartnerReviewInput, type ReviewAction} from '@/lib/medical/partner-registry';
import {summarizePartnerCoverage} from '@/lib/medical/partner-coverage';
import {capabilityLabel, districtLabel, divisionLabel, formatDateTime, formatNumber, partnerStateLabel, partnerStateOptions} from './assignment-labels';
import type {Update} from './Dashboard';
import {useMedicalPreferences} from '@/components/medical-ui/MedicalPreferences';
import {ProfileStatus} from './PartnerStatus';
import styles from './partners.module.css';

const actionNames:Record<ReviewAction,string>={begin_review:'পর্যালোচনা শুরু করুন',request_info:'অতিরিক্ত তথ্য চান',verify_identity:'পরিচয় যাচাই নথিভুক্ত করুন',verify_license:'লাইসেন্স যাচাই নথিভুক্ত করুন',verify_capabilities:'সেবার প্রমাণ যাচাই করুন',verify:'যাচাই সম্পন্ন করুন',approve:'কার্যক্রমের অনুমোদন দিন',suspend:'সাময়িক স্থগিত করুন',reject:'আবেদন প্রত্যাখ্যান করুন',resume:'কার্যক্রম পুনরায় চালু করুন',seed_demo_task:'একটি নমুনা কাজ দিন'};
const reasons:Record<ReviewAction,string>={begin_review:'আবেদন যাচাইয়ের জন্য গ্রহণ',request_info:'আবেদনে প্রয়োজনীয় তথ্য অসম্পূর্ণ',verify_identity:'নমুনা পরিচয় প্রমাণ যাচাই',verify_license:'নমুনা লাইসেন্স ও মেয়াদ যাচাই',verify_capabilities:'সেবাভিত্তিক পৃথক নমুনা প্রমাণ যাচাই',verify:'প্রয়োজনীয় যাচাই সম্পন্ন',approve:'যাচাই শেষে কার্যক্রমের অনুমোদন',suspend:'কার্যক্রম পর্যালোচনার জন্য স্থগিত',reject:'প্রযোজ্য শর্ত অপূর্ণ',resume:'পুনরায় কার্যক্রমের অনুমোদন',seed_demo_task:'যোগ্য প্রতিষ্ঠানকে স্থানীয় নমুনা কাজ'};
const reviews:Record<PartnerProfile['state'],ReviewAction[]>={draft:[],submitted:['begin_review','reject'],under_review:['verify_identity','verify_license','verify_capabilities','verify','request_info','reject'],information_required:[],verified:['approve','reject'],active:['seed_demo_task','suspend'],unavailable:['suspend'],suspended:['resume'],rejected:[],expired:['begin_review']};
const recLabels:Record<string,string>={no_eligible_partner:'যোগ্য পার্টনার নেই',review_missing_evidence:'চাহিদার তথ্য যাচাই প্রয়োজন',repeated_assignment_failures:'বারবার বরাদ্দ ব্যর্থ',capacity_gap:'সক্ষমতায় ঘাটতি',high_demand:'চাহিদা বেশি',monitor:'পর্যবেক্ষণ করুন',pause_recruitment:'বর্তমানে নিয়োগ বিরতি'};

const actionNamesEn:Record<ReviewAction,string>={begin_review:'Start review',request_info:'Request more information',verify_identity:'Record identity verification',verify_license:'Record license verification',verify_capabilities:'Verify service evidence',verify:'Complete verification',approve:'Approve operations',suspend:'Suspend temporarily',reject:'Reject application',resume:'Resume operations',seed_demo_task:'Assign a sample task'};
const reasonsEn:Record<ReviewAction,string>={begin_review:'Application accepted for verification',request_info:'Required application information is incomplete',verify_identity:'Sample identity evidence verified',verify_license:'Sample license and expiry verified',verify_capabilities:'Separate sample evidence verified for each service',verify:'Required verification completed',approve:'Operations approved after verification',suspend:'Operations suspended for review',reject:'Applicable conditions not met',resume:'Operations approved again',seed_demo_task:'Local sample task for an eligible institution'};
const recLabelsEn:Record<string,string>={no_eligible_partner:'No eligible partner',review_missing_evidence:'Demand information needs verification',repeated_assignment_failures:'Repeated assignment failures',capacity_gap:'Capacity gap',high_demand:'High demand',monitor:'Monitor',pause_recruitment:'Recruitment currently paused'};

export function Review({profile,now,busy,update}:{profile:PartnerProfile;now:number;busy:boolean;update:Update}){
  const {lang,t}=useMedicalPreferences();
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
    <p>{t('Application', 'আবেদন')} <bdi>{profile.id}</bdi></p>
    <dl className={styles.facts}>
      <div><dt>{t('Identity / License', 'পরিচয় / লাইসেন্স')}</dt><dd>{profile.verification.identity?t('Identity verified', 'পরিচয় যাচাইকৃত'):t('Identity verification pending', 'পরিচয় যাচাই বাকি')} · {profile.verification.license?t('License verified', 'লাইসেন্স যাচাইকৃত'):t('License verification pending', 'লাইসেন্স যাচাই বাকি')}</dd></div>
      <div><dt>{t('Attached sample evidence', 'সংযুক্ত নমুনা প্রমাণ')}</dt><dd>{[profile.documents.license?t('License', 'লাইসেন্স'):'',profile.documents.photo?t('Institution photo', 'প্রতিষ্ঠানের ছবি'):''].filter(Boolean).join(', ')||t('None', 'নেই')}</dd></div>
      <div><dt>{t('License expiry', 'লাইসেন্সের মেয়াদ')}</dt><dd>{profile.verification.expiresOn??t('Not recorded', 'নথিভুক্ত হয়নি')}</dd></div>
      <div><dt>{t('Authorized services', 'অনুমোদিত সেবা')}</dt><dd>{profile.capabilities.map(c=>capabilityLabel(c,lang)).join(', ')||t('None', 'নেই')}</dd></div>
      <div><dt>{t('Capacity / ongoing work', 'সক্ষমতা / চলমান কাজ')}</dt><dd>{formatNumber(profile.availability.capacity,lang)} / {formatNumber(profile.tasks.filter(task=>task.status!=='complete').length,lang)}</dd></div>
      <div><dt>{t('Completed work / complaints', 'সম্পন্ন কাজ / অভিযোগ')}</dt><dd>{formatNumber(quality.completed,lang)} / {formatNumber(quality.openComplaints,lang)}</dd></div>
    </dl>
    {actions.length>0&&<form onSubmit={e=>{e.preventDefault();if(!choice||!confirmed)return;
      const review:PartnerReviewInput={action:choice,reason:partnerReviewReasons[choice]};
      if(choice==='verify_license')review.expiresOn=expiry;
      if(choice==='verify_capabilities'){review.capabilities=caps;review.evidenceKinds=caps;}
      if(choice==='seed_demo_task')review.feeMinor=Math.round(Number(fee)*100);
      update({action:'review',id:profile.id,review},t('The review decision has been recorded.', 'পর্যালোচনার সিদ্ধান্ত নথিভুক্ত হয়েছে।'));}}>
      <fieldset className={styles.fields} disabled={busy}><legend>{t('Review decision', 'পর্যালোচনার সিদ্ধান্ত')}</legend>
        <label>{t('Action', 'পদক্ষেপ')}<select required value={choice} onChange={e=>{setChoice(e.target.value as ReviewAction|'');setConfirmed(false);}}>
          <option value="">{t('Select an action', 'পদক্ষেপ বাছুন')}</option>{actions.map(a=><option key={a} value={a}>{(lang==='bn'?actionNames:actionNamesEn)[a]}</option>)}</select></label>
        {choice==='verify_license'&&<label>{t('Verified sample license expiry date', 'যাচাইকৃত নমুনা লাইসেন্সের মেয়াদ')}<input type="date" required value={expiry} onChange={e=>setExpiry(e.target.value)}/></label>}
        {choice==='verify_capabilities'&&<fieldset className={styles.group}><legend>{t('Services with separate sample evidence matched', 'যে সেবাগুলোর পৃথক নমুনা প্রমাণ মিলেছে')}</legend>
          {profile.requestedCapabilities.map(c=><label className={styles.check} key={c}><input type="checkbox" checked={caps.includes(c)} disabled={!canVerify(c)} onChange={e=>setCaps(e.target.checked?[...caps,c]:caps.filter(x=>x!==c))}/>{capabilityLabel(c,lang)}{!canVerify(c)&&t(' · Separate evidence not submitted', ' · পৃথক প্রমাণ জমা হয়নি')}</label>)}</fieldset>}
        {choice==='seed_demo_task'&&<label>{t('Agreed document collection fee (BDT)', 'সম্মত নথি সংগ্রহ ফি (টাকা)')}<input type="number" required min="0" max="500" step="0.01" value={fee} onChange={e=>setFee(e.target.value)}/></label>}
        {choice&&<label className={styles.check}><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/>{t('I have reviewed the reason and evidence:', 'কারণ ও প্রমাণ পর্যালোচনা করেছি:')} {(lang==='bn'?reasons:reasonsEn)[choice]}{t('.', '।')}</label>}
        <button className={styles.primary} disabled={!choice||!confirmed||(choice==='verify_capabilities'&&!caps.length)}>{t('Save decision', 'সিদ্ধান্ত সংরক্ষণ করুন')}</button>
      </fieldset></form>}
    <details className={styles.details}><summary>{t('Work quality and deadlines', 'কাজের মান ও সময়সীমা')}</summary>
      <dl className={styles.facts}><div><dt>{t('Assigned / confirmed work', 'নির্ধারিত / নিশ্চিত কাজ')}</dt><dd>{formatNumber(quality.assigned,lang)} / {formatNumber(quality.confirmed,lang)}</dd></div>
        <div><dt>{t('Completed / completed on time', 'সম্পন্ন / সময়ের মধ্যে সম্পন্ন')}</dt><dd>{formatNumber(quality.completed,lang)} / {formatNumber(quality.metDeadline,lang)}</dd></div>
        <div><dt>{t('Complaints awaiting resolution', 'নিষ্পত্তির অপেক্ষায় অভিযোগ')}</dt><dd>{formatNumber(quality.openComplaints,lang)}</dd></div></dl>
      <p>{t('No verified measure exists for document rejection rate or service rating.', 'নথি প্রত্যাখ্যানের হার ও সেবার রেটিংয়ের জন্য যাচাইকৃত পরিমাপ নেই।')}</p>
    </details>
    <details className={styles.details}><summary>{t('Decisions, complaints and payable history', 'সিদ্ধান্ত, অভিযোগ ও প্রাপ্য টাকার ইতিহাস')}</summary>
      {profile.reviews.length?<ul>{profile.reviews.map((r,i)=><li key={i}>{(lang==='bn'?actionNames:actionNamesEn)[r.action]} · {formatDateTime(r.at,lang)} · {r.reviewer}{r.evidenceRef&&<> · <bdi>{r.evidenceRef}</bdi></>}</li>)}</ul>:<p>{t('No decisions have been recorded.', 'কোনো সিদ্ধান্ত নথিভুক্ত হয়নি।')}</p>}
      {profile.support.map(s=><p key={s.id}>{t('Support request ·', 'সহায়তার অনুরোধ ·')} <bdi>{s.id}</bdi> {t('· Awaiting resolution', '· সমাধানের অপেক্ষায়')}</p>)}
      {profile.tasks.filter(task=>task.payableRef).map(task=><p key={task.id}>{t('Payable reference ·', 'প্রাপ্য টাকার রেফারেন্স ·')} <bdi>{task.payableRef}</bdi> · {formatNumber(task.feeMinor/100,lang)} {t('BDT', 'টাকা')}</p>)}
    </details></article>;
}

export default function Manager({profiles,busy,update}:{profiles:PartnerProfile[];busy:boolean;update:Update}){
  const {lang,t}=useMedicalPreferences();
  const [region,setRegion]=useState('');
  const [pick,setPick]=useState('');
  const [phase,setPhase]=useState<''|PartnerProfile['state']>('');
  const [now]=useState(()=>Date.now());
  const coverage=summarizePartnerCoverage(profiles,now);
  const filtered=profiles.filter(p=>!phase||partnerEffectiveState(p,now)===phase);
  const selected=filtered.find(p=>p.id===pick)??filtered[0];
  const covered=coverage.filter(r=>r.availablePartners>0).length;
  return <div className={styles.card}><h2>{t('Medical sector nationwide', 'সারা দেশের মেডিকেল খাত')}</h2>
    <dl className={styles.metrics}>
      <div><dt>{t('Institutions in the sample registry', 'নমুনা রেজিস্ট্রিতে প্রতিষ্ঠান')}</dt><dd>{formatNumber(profiles.length,lang)}</dd></div>
      <div><dt>{t('Districts with eligible partners', 'কাজের যোগ্য পার্টনার আছে এমন জেলা')}</dt><dd>{formatNumber(covered,lang)}</dd></div>
      <div><dt>{t('Districts without eligible partners', 'কাজের যোগ্য পার্টনার নেই এমন জেলা')}</dt><dd>{formatNumber(coverage.length-covered,lang)}</dd></div>
    </dl>
    <details className={styles.details}><summary>{t('District-wise services, demand and capacity (', 'জেলাভিত্তিক সেবা, চাহিদা ও সক্ষমতা (')}{formatNumber(coverage.length,lang)} {t('districts)', 'জেলা)')}</summary>
      <label>{t('Division', 'বিভাগ')}<select value={region} onChange={e=>setRegion(e.target.value)}><option value="">{t('All divisions', 'সব বিভাগ')}</option>
        {coverage.filter((r,i,a)=>i===a.findIndex(x=>x.division===r.division)).map(r=><option key={r.division} value={r.division}>{divisionLabel(r.division,r.divisionBn,lang)}</option>)}</select></label>
      <ul className={styles.coverage}>{coverage.filter(row=>!region||row.division===region).map(row=><li key={row.district}><strong>{districtLabel(row.district,lang)}</strong>
        <span>{t('Eligible', 'যোগ্য')} {formatNumber(row.availablePartners,lang)} {t('· Active', '· সক্রিয়')} {formatNumber(row.activePartners,lang)} {t('· Applications', '· আবেদন')} {formatNumber(row.pendingApplications,lang)} {t('· Remaining capacity', '· বাকি সক্ষমতা')} {formatNumber(row.remainingCapacity,lang)}</span>
        <small>{(lang==='bn'?recLabels:recLabelsEn)[row.recruitment]??t('Awaiting review', 'পর্যালোচনার অপেক্ষায়')}</small></li>)}</ul>
    </details>
    <h2>{t('Application and verification queue', 'আবেদন ও যাচাইয়ের সারি')}</h2><label>{t('Status', 'অবস্থা')}<select value={phase} onChange={e=>{setPhase(e.target.value as typeof phase);setPick('');}}>
      <option value="">{t('All statuses', 'সব অবস্থা')}</option>{partnerStateOptions(lang).map(([v,label])=><option value={v} key={v}>{label}</option>)}</select></label>
    {!selected?<p className={styles.empty}>{t('There are no applications in this list.', 'এই তালিকায় কোনো আবেদন নেই।')}</p>:<><label>{t('Select institution', 'প্রতিষ্ঠান নির্বাচন করুন')}<select value={selected.id} onChange={e=>setPick(e.target.value)}>
      {filtered.map(p=><option key={p.id} value={p.id}>{p.institutionName} · {partnerStateLabel(partnerEffectiveState(p,now),lang)}</option>)}</select></label>
      <Review key={selected.id+'/'+selected.revision} profile={selected} {...{now,busy,update}}/></>}
  </div>;
}
