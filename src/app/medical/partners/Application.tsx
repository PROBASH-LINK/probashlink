import { useState, type FormEvent } from 'react';
import { Building2, Camera, Check, FileBadge } from 'lucide-react';
import { partnerDistricts, partnerUpazilas } from '@/lib/medical/partner-geography';
import { partnerCapabilities, partnerFixtureArea, partnerTermsVersion, type Capability, type PartnerApplicationInput,
  type PartnerInstitutionFixture, type PartnerProfile } from '@/lib/medical/partner-registry';
import { capabilityName } from './partner-api';
import { useMedicalPreferences } from '@/components/medical-ui/MedicalPreferences';
import styles from './partners.module.css';

const terms: readonly (readonly [string, string])[] = [
  ['I will provide services only within the approved work and capabilities. Extra services need separate approval.', 'অনুমোদিত কাজ ও সক্ষমতার মধ্যে সেবা দেব। অতিরিক্ত সেবার জন্য পৃথক অনুমোদন লাগবে।'],
  ['I will use customer information only for the assigned work. I will not copy private documents or send them to anyone else.', 'গ্রাহকের তথ্য শুধু নির্ধারিত কাজে ব্যবহার করব। ব্যক্তিগত নথি কপি বা অন্য কাউকে পাঠাব না।'],
  ['I will work within the agreed time limit. I will tell the manager about any delay, rejected document or complaint.', 'সম্মত সময়সীমার মধ্যে কাজ করব। দেরি, প্রত্যাখ্যাত নথি বা অভিযোগ হলে ম্যানেজারকে জানাব।'],
  ['When the three required documents are verified, up to a total of BDT 500 may be payable for one document collection job, as per the agreement.', 'তিনটি প্রয়োজনীয় নথি যাচাই হলে একটি নথি সংগ্রহের কাজের জন্য চুক্তি অনুযায়ী সর্বোচ্চ মোট ৫০০ টাকা প্রাপ্য হতে পারে।'],
  ['I will not collect the customer\'s full medical package fee. I will not announce results or fitness without separate clinical authority.', 'গ্রাহকের পূর্ণ মেডিকেল প্যাকেজের টাকা সংগ্রহ করব না। আলাদা ক্লিনিক্যাল কর্তৃত্ব ছাড়া ফল বা ফিটনেস ঘোষণা করব না।'],
];
type Props = { fixture: PartnerInstitutionFixture; busy:boolean; profile:PartnerProfile|null; submit:(input:PartnerApplicationInput,draft?:boolean)=>void };

export default function Application({ fixture, busy, profile, submit }: Props) {
  const { lang, t } = useMedicalPreferences();
  const districtLabel = (row?: { district: string; districtBn: string }) => (row ? (lang === 'en' ? row.district : row.districtBn) : undefined);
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
    if (step===1 && (!filled || !district || !upazila || !requested.length)) { setWarning(t('Please load the sample institution details and choose a division, district, upazila and at least one service.', 'প্রতিষ্ঠানের নমুনা তথ্য, বিভাগ, জেলা, উপজেলা ও অন্তত একটি সেবা নির্বাচন করুন।')); return; }
    if (step===2 && (!license || !photo)) { setWarning(t('Please add both samples: the licence or registration document and the institution photo.', 'লাইসেন্স বা নিবন্ধনের নথি এবং প্রতিষ্ঠানের ছবি—দুটি নমুনা যুক্ত করুন।')); return; }
    if (step<3) { setStep(step+1); return; }
    if (!consent) { setWarning(t('Please read the terms and give your consent before submitting.', 'জমা দেওয়ার আগে শর্ত পড়ে সম্মতি দিন।')); return; }
    submit(values());
  }
  function values(): PartnerApplicationInput {
    return {...fixture,division,district,localArea:area.localArea,upazila,coverageDistricts:[district,...extra.filter(item=>item!==district)],
      documents:{license,photo},supportingCapabilities:supporting.filter(c=>restricted.includes(c)),termsVersion:partnerTermsVersion,consent,requestedCapabilities:requested};
  }
  const fields = [
    [t('Institution name', 'প্রতিষ্ঠানের নাম'),fixture.institutionName],[t('Licence or registration number', 'লাইসেন্স বা নিবন্ধন নম্বর'),fixture.licenseNumber],
    [t('Institution address', 'প্রতিষ্ঠানের ঠিকানা'),fixture.address],[t('Name of responsible person', 'দায়িত্বপ্রাপ্ত ব্যক্তির নাম'),fixture.contactName],[t('Mobile / WhatsApp', 'মোবাইল / হোয়াটসঅ্যাপ'),fixture.mobile],
  ];
  return <form className={styles.card+' '+styles.formCard} onSubmit={advance}>
    <ol className={styles.steps} aria-label={t('Application steps', 'আবেদনের ধাপ')}>{[t('Institution details', 'প্রতিষ্ঠানের তথ্য'),t('Verification documents', 'যাচাইয়ের নথি'),t('Terms and application', 'শর্ত ও আবেদন')].map((name,i)=>
      <li key={name} aria-current={step===i+1?'step':undefined} data-completed={step>i+1 ? '' : undefined}>
        <span className={styles.stepMark}>{[t('1', '১'),t('2', '২'),t('3', '৩')][i]}</span>
        <span>{name}</span>
        {step>i+1&&<Check size={16} aria-label={t('Step completed', 'ধাপ সম্পন্ন')} role="img"/>}
      </li>)}</ol>
    <fieldset disabled={busy} className={styles.fields}>
      {step===1 && <><legend>{t('Institution details', 'প্রতিষ্ঠানের তথ্য')}</legend>
        <button type="button" className={styles.secondary} onClick={()=>{setFilled(true);setWarning('');}}><Building2 size={18} aria-hidden="true"/>{t('Fill in sample details', 'নমুনা তথ্য বসান')}</button>
        {filled && <dl className={styles.facts+' '+styles.institutionFacts}>{fields.map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}
        <div className={styles.grid}><label>{t('Division', 'বিভাগ')}<select value={division} onChange={e=>{setDivision(e.target.value);setDistrict('');setUpazila('');setExtra([]);}}>
          <option value="">{t('Choose division', 'বিভাগ বাছুন')}</option>{divisions.map(d=><option value={d.division} key={d.division}>{lang==='en'?d.division:d.divisionBn}</option>)}</select></label>
          <label>{t('District', 'জেলা')}<select value={district} onChange={e=>{setDistrict(e.target.value);setUpazila('');setExtra([]);}}>
            <option value="">{t('Choose district', 'জেলা বাছুন')}</option>{districts.map(d=><option value={d.district} key={d.district}>{districtLabel(d)}</option>)}</select></label>
          <label>{t('Upazila', 'উপজেলা')}<select value={upazila} onChange={e=>setUpazila(e.target.value)}><option value="">{t('Choose upazila', 'উপজেলা বাছুন')}</option>
            {(partnerUpazilas[district]??[]).map(name=><option key={name} value={name}>{name}</option>)}</select></label></div>
        {district && <><p>{t('Local area:', 'স্থানীয় এলাকা:')} {area.localArea}</p>
          <details className={styles.details}><summary>{t('Add more service districts', 'আরও সেবার জেলা যোগ করুন')}</summary>
            <label>{t('Additional district', 'অতিরিক্ত জেলা')}<select value={extraChoice} onChange={e=>setExtraChoice(e.target.value)}><option value="">{t('Choose district', 'জেলা বাছুন')}</option>
              {partnerDistricts.filter(d=>d.district!==district&&!extra.includes(d.district)).map(d=><option value={d.district} key={d.district}>{districtLabel(d)}</option>)}</select></label>
            <button type="button" disabled={!extraChoice || extra.includes(extraChoice) || extraChoice===district} className={styles.secondary} onClick={()=>{setExtra([...extra,extraChoice]);setExtraChoice('');}}>{t('Add district', 'জেলা যোগ করুন')}</button>
            {extra.length>0 && <ul>{extra.map(d=><li key={d}>{districtLabel(partnerDistricts.find(row=>row.district===d))} <button type="button" className={styles.link} onClick={()=>setExtra(extra.filter(x=>x!==d))}>{t('Remove', 'বাদ দিন')}</button></li>)}</ul>}
          </details></>}
        <fieldset className={styles.group}><legend>{t('Services you are applying to be approved for', 'যে সেবার অনুমোদন চাইছেন')}</legend>
          {partnerCapabilities.map(cap=><label className={styles.check} key={cap}><input type="checkbox" checked={requested.includes(cap)} onChange={e=>setRequested(e.target.checked?[...requested,cap]:requested.filter(x=>x!==cap))}/>{capabilityName(cap, lang)}</label>)}
        </fieldset>
      </>}
      {step===2 && <><legend>{t('Verification documents', 'যাচাইয়ের নথি')}</legend><p>{t('In this preview, choose fictional samples. No real photos or licences are submitted.', 'এই প্রিভিউতে কাল্পনিক নমুনা নির্বাচন করুন। বাস্তব ছবি বা লাইসেন্স জমা হয় না।')}</p>
        <div className={styles.grid}>
          <label className={styles.check}><input type="checkbox" checked={license} onChange={e=>setLicense(e.target.checked)}/><FileBadge size={18} aria-hidden="true"/>{t('Sample institution licence or registration document', 'প্রতিষ্ঠানের লাইসেন্স বা নিবন্ধনের নমুনা নথি')}</label>
          <label className={styles.check}><input type="checkbox" checked={photo} onChange={e=>setPhoto(e.target.checked)}/><Camera size={18} aria-hidden="true"/>{t('Sample institution photo', 'প্রতিষ্ঠানের নমুনা ছবি')}</label>
        </div>
        {restricted.length>0&&<fieldset className={styles.group}><legend>{t('Extra proof for specific services', 'সেবাভিত্তিক অতিরিক্ত প্রমাণ')}</legend>
          <p>{t('Without the proof below, that specific service will not be approved. You can still submit the application for your other services.', 'নিচের প্রমাণ ছাড়া ওই বিশেষ সেবাটির অনুমোদন হবে না। অন্য সেবার আবেদন জমা দিতে পারবেন।')}</p>
          {restricted.map(c=><label className={styles.check} key={c}><input type="checkbox" checked={supporting.includes(c)}
            onChange={e=>setSupporting(e.target.checked?[...supporting,c]:supporting.filter(x=>x!==c))}/>{capabilityName(c, lang)} {t('— separate approval sample document', '— পৃথক অনুমোদনের নমুনা নথি')}</label>)}
        </fieldset>}
        <p>{t('Home service, sample collection and tests for people travelling abroad each need separate operational and applicable institutional approval.', 'বাসায় সেবা, নমুনা সংগ্রহ ও বিদেশগামীদের পরীক্ষা করতে আলাদা কার্যগত ও প্রযোজ্য প্রাতিষ্ঠানিক অনুমোদন লাগবে।')}</p></>}
      {step===3 && <><legend>{t('Terms and application', 'শর্ত ও আবেদন')}</legend><p>{fixture.institutionName} · {districtLabel(partnerDistricts.find(row=>row.district===district))}</p>
        <ul className={styles.terms}>{terms.map(term=><li key={term[0]}>{t(...term)}</li>)}</ul>
        <label className={styles.check}><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/>{t('I have read the responsibilities and terms and I agree.', 'দায়িত্ব ও শর্ত পড়ে সম্মতি দিচ্ছি।')}</label>
        <p>{t('After you submit, your licence, identity and service permissions will be checked separately.', 'আবেদন জমা দেওয়ার পরে লাইসেন্স, পরিচয় ও সেবার অনুমতি আলাদাভাবে যাচাই হবে।')}</p></>}
      {filled && district && upazila && step<3 && <button type="button" className={styles.link} onClick={()=>submit(values(),true)}>{t('Save draft', 'খসড়া সংরক্ষণ করুন')}</button>}
      {warning && <p role="alert" className={styles.error}>{warning}</p>}
      <div className={styles.actions+' '+styles.formActions}>{step>1 && <button type="button" className={styles.secondary} onClick={()=>{setWarning('');setStep(step-1);}}>{t('Previous step', 'আগের ধাপ')}</button>}
        <button className={styles.primary} type="submit">{step===3?t('Submit application', 'আবেদন জমা দিন'):t('Next step', 'পরের ধাপ')}</button></div>
    </fieldset>
  </form>;
}
