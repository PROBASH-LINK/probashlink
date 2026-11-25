import { useState, type FormEvent } from 'react';
import { Building2, Camera, Check, FileBadge } from 'lucide-react';
import { partnerDistricts, partnerUpazilas } from '@/lib/medical/partner-geography';
import { partnerCapabilities, partnerFixtureArea, partnerTermsVersion, type Capability, type PartnerApplicationInput,
  type PartnerInstitutionFixture, type PartnerProfile } from '@/lib/medical/partner-registry';
import { capabilityNames } from './partner-api';
import styles from './partners.module.css';

const terms = [
  'অনুমোদিত কাজ ও সক্ষমতার মধ্যে সেবা দেব। অতিরিক্ত সেবার জন্য পৃথক অনুমোদন লাগবে।',
  'গ্রাহকের তথ্য শুধু নির্ধারিত কাজে ব্যবহার করব। ব্যক্তিগত নথি কপি বা অন্য কাউকে পাঠাব না।',
  'সম্মত সময়সীমার মধ্যে কাজ করব। দেরি, প্রত্যাখ্যাত নথি বা অভিযোগ হলে ম্যানেজারকে জানাব।',
  'তিনটি প্রয়োজনীয় নথি যাচাই হলে একটি নথি সংগ্রহের কাজের জন্য চুক্তি অনুযায়ী সর্বোচ্চ মোট ৫০০ টাকা প্রাপ্য হতে পারে।',
  'গ্রাহকের পূর্ণ মেডিকেল প্যাকেজের টাকা সংগ্রহ করব না। আলাদা ক্লিনিক্যাল কর্তৃত্ব ছাড়া ফল বা ফিটনেস ঘোষণা করব না।',
];
type Props = { fixture: PartnerInstitutionFixture; busy:boolean; profile:PartnerProfile|null; submit:(input:PartnerApplicationInput,draft?:boolean)=>void };

export default function Application({ fixture, busy, profile, submit }: Props) {
  const [step, setStep] = useState(1);
  const [filled, setFilled] = useState(!!profile);
  const [division, setDivision] = useState(profile?.division??'');
  const [district, setDistrict] = useState(profile?.district??'');
  const [upazila,setUpazila]=useState(profile?.upazila??'');
  const [extra, setExtra] = useState<string[]>(profile?.coverageDistricts.filter(d=>d!==profile.district)??[]);
  const [extraChoice,setExtraChoice] = useState('');
  const [requested,setRequested] = useState<Capability[]>(profile?.requestedCapabilities??['document_collection']);
  const [supporting,setSupporting] = useState<Capability[]>(profile?.supportingCapabilities??[]);
  const restricted:Capability[] = requested.filter(c => c==='home_service'||c==='sample_collection'||c==='other_verified');
  const [license,setLicense] = useState(profile?.documents.license??false);
  const [photo,setPhoto] = useState(profile?.documents.photo??false);
  const [consent,setConsent] = useState(false);
  const [warning,setWarning] = useState('');
  const districts = partnerDistricts.filter(row => row.division === division);
  const divisions = partnerDistricts.filter((row,i,rows) => i === rows.findIndex(other => other.division === row.division));
  const area = partnerFixtureArea(district);
  function advance(event:FormEvent) {
    event.preventDefault(); setWarning('');
    if (step===1 && (!filled || !district || !upazila || !requested.length)) { setWarning('প্রতিষ্ঠানের নমুনা তথ্য, বিভাগ, জেলা, উপজেলা ও অন্তত একটি সেবা নির্বাচন করুন।'); return; }
    if (step===2 && (!license || !photo)) { setWarning('লাইসেন্স বা নিবন্ধনের নথি এবং প্রতিষ্ঠানের ছবি—দুটি নমুনা যুক্ত করুন।'); return; }
    if (step<3) { setStep(step+1); return; }
    if (!consent) { setWarning('জমা দেওয়ার আগে শর্ত পড়ে সম্মতি দিন।'); return; }
    submit(values());
  }
  function values(): PartnerApplicationInput {
    return {...fixture,division,district,localArea:area.localArea,upazila,coverageDistricts:[district,...extra.filter(item=>item!==district)],
      documents:{license,photo},supportingCapabilities:supporting.filter(c=>restricted.includes(c)),termsVersion:partnerTermsVersion,consent,requestedCapabilities:requested};
  }
  const fields = [
    ['প্রতিষ্ঠানের নাম',fixture.institutionName],['লাইসেন্স বা নিবন্ধন নম্বর',fixture.licenseNumber],
    ['প্রতিষ্ঠানের ঠিকানা',fixture.address],['দায়িত্বপ্রাপ্ত ব্যক্তির নাম',fixture.contactName],['মোবাইল / হোয়াটসঅ্যাপ',fixture.mobile],
  ];
  return <form className={styles.card+' '+styles.formCard} onSubmit={advance}>
    <ol className={styles.steps} aria-label="আবেদনের ধাপ">{['প্রতিষ্ঠানের তথ্য','যাচাইয়ের নথি','শর্ত ও আবেদন'].map((name,i)=>
      <li key={name} aria-current={step===i+1?'step':undefined} data-completed={step>i+1 ? '' : undefined}>
        <span className={styles.stepMark}>{['১','২','৩'][i]}</span>
        <span>{name}</span>
        {step>i+1&&<Check size={16} aria-label="ধাপ সম্পন্ন" role="img"/>}
      </li>)}</ol>
    <fieldset disabled={busy} className={styles.fields}>
      {step===1 && <><legend>প্রতিষ্ঠানের তথ্য</legend>
        <button type="button" className={styles.secondary} onClick={()=>{setFilled(true);setWarning('');}}><Building2 size={18} aria-hidden="true"/>নমুনা তথ্য বসান</button>
        {filled && <dl className={styles.facts+' '+styles.institutionFacts}>{fields.map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}
        <div className={styles.grid}><label>বিভাগ<select value={division} onChange={e=>{setDivision(e.target.value);setDistrict('');setUpazila('');setExtra([]);}}>
          <option value="">বিভাগ বাছুন</option>{divisions.map(d=><option value={d.division} key={d.division}>{d.divisionBn}</option>)}</select></label>
          <label>জেলা<select value={district} onChange={e=>{setDistrict(e.target.value);setUpazila('');setExtra([]);}}>
            <option value="">জেলা বাছুন</option>{districts.map(d=><option value={d.district} key={d.district}>{d.districtBn}</option>)}</select></label>
          <label>উপজেলা<select value={upazila} onChange={e=>setUpazila(e.target.value)}><option value="">উপজেলা বাছুন</option>
            {(partnerUpazilas[district]??[]).map(name=><option key={name} value={name}>{name}</option>)}</select></label></div>
        {district && <><p>স্থানীয় এলাকা: {area.localArea}</p>
          <details className={styles.details}><summary>আরও সেবার জেলা যোগ করুন</summary>
            <label>অতিরিক্ত জেলা<select value={extraChoice} onChange={e=>setExtraChoice(e.target.value)}><option value="">জেলা বাছুন</option>
              {partnerDistricts.filter(d=>d.district!==district&&!extra.includes(d.district)).map(d=><option value={d.district} key={d.district}>{d.districtBn}</option>)}</select></label>
            <button type="button" disabled={!extraChoice || extra.includes(extraChoice) || extraChoice===district} className={styles.secondary} onClick={()=>{setExtra([...extra,extraChoice]);setExtraChoice('');}}>জেলা যোগ করুন</button>
            {extra.length>0 && <ul>{extra.map(d=><li key={d}>{partnerDistricts.find(row=>row.district===d)?.districtBn} <button type="button" className={styles.link} onClick={()=>setExtra(extra.filter(x=>x!==d))}>বাদ দিন</button></li>)}</ul>}
          </details></>}
        <fieldset className={styles.group}><legend>যে সেবার অনুমোদন চাইছেন</legend>
          {partnerCapabilities.map(cap=><label className={styles.check} key={cap}><input type="checkbox" checked={requested.includes(cap)} onChange={e=>setRequested(e.target.checked?[...requested,cap]:requested.filter(x=>x!==cap))}/>{capabilityNames[cap]}</label>)}
        </fieldset>
      </>}
      {step===2 && <><legend>যাচাইয়ের নথি</legend><p>এই প্রিভিউতে কাল্পনিক নমুনা নির্বাচন করুন। বাস্তব ছবি বা লাইসেন্স জমা হয় না।</p>
        <div className={styles.grid}>
          <label className={styles.check}><input type="checkbox" checked={license} onChange={e=>setLicense(e.target.checked)}/><FileBadge size={18} aria-hidden="true"/>প্রতিষ্ঠানের লাইসেন্স বা নিবন্ধনের নমুনা নথি</label>
          <label className={styles.check}><input type="checkbox" checked={photo} onChange={e=>setPhoto(e.target.checked)}/><Camera size={18} aria-hidden="true"/>প্রতিষ্ঠানের নমুনা ছবি</label>
        </div>
        {restricted.length>0&&<fieldset className={styles.group}><legend>সেবাভিত্তিক অতিরিক্ত প্রমাণ</legend>
          <p>নিচের প্রমাণ ছাড়া ওই বিশেষ সেবাটির অনুমোদন হবে না। অন্য সেবার আবেদন জমা দিতে পারবেন।</p>
          {restricted.map(c=><label className={styles.check} key={c}><input type="checkbox" checked={supporting.includes(c)}
            onChange={e=>setSupporting(e.target.checked?[...supporting,c]:supporting.filter(x=>x!==c))}/>{capabilityNames[c]} — পৃথক অনুমোদনের নমুনা নথি</label>)}
        </fieldset>}
        <p>বাসায় সেবা, নমুনা সংগ্রহ ও বিদেশগামীদের পরীক্ষা করতে আলাদা কার্যগত ও প্রযোজ্য প্রাতিষ্ঠানিক অনুমোদন লাগবে।</p></>}
      {step===3 && <><legend>শর্ত ও আবেদন</legend><p>{fixture.institutionName} · {partnerDistricts.find(row=>row.district===district)?.districtBn}</p>
        <ul className={styles.terms}>{terms.map(term=><li key={term}>{term}</li>)}</ul>
        <label className={styles.check}><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/>দায়িত্ব ও শর্ত পড়ে সম্মতি দিচ্ছি।</label>
        <p>আবেদন জমা দেওয়ার পরে লাইসেন্স, পরিচয় ও সেবার অনুমতি আলাদাভাবে যাচাই হবে।</p></>}
      {filled && district && upazila && step<3 && <button type="button" className={styles.link} onClick={()=>submit(values(),true)}>খসড়া সংরক্ষণ করুন</button>}
      {warning && <p role="alert" className={styles.error}>{warning}</p>}
      <div className={styles.actions+' '+styles.formActions}>{step>1 && <button type="button" className={styles.secondary} onClick={()=>{setWarning('');setStep(step-1);}}>আগের ধাপ</button>}
        <button className={styles.primary} type="submit">{step===3?'আবেদন জমা দিন':'পরের ধাপ'}</button></div>
    </fieldset>
  </form>;
}
