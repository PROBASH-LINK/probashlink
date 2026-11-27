'use client';

import {useRef,useState,type FormEvent} from 'react';
import GovernanceVerification from '@/components/master-dashboard/GovernanceVerification';
import {flightTimeIso} from '@/lib/ksa-work/flight-ticket';
import css from './master-work-ledger.module.css';

type Status={ready:boolean;confirmation:null|{employer:string;position:string;joinedAt:string;verifiedAt:string}};

export default function RecruitmentVerification({passengerKey,language,disabled}:{passengerKey:string;language:'en'|'bn';disabled:boolean}) {
  const [status,setStatus]=useState<Status|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const active=useRef(false);
  const t=(en:string,bn:string)=>language==='bn'?bn:en;
  const endpoint='/api/master/alislah-ksa-work/recruitment?'+new URLSearchParams({key:passengerKey});

  async function request(input?:Record<string,unknown>) {
    if(active.current)return;
    active.current=true;
    setBusy(true);setError('');
    try {
      const response=await fetch(endpoint,{cache:'no-store',signal:AbortSignal.timeout(10000),
        ...(input?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input)}:{})});
      const result=await response.json();
      if(!response.ok)throw Error(result.error);
      setStatus(result);
    } catch(cause) {
      setError(cause instanceof Error?cause.message:'RECRUITMENT_UNAVAILABLE');
      if(!input)setStatus(null);
    } finally {active.current=false;setBusy(false);}
  }

  function verify(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if(disabled||!status?.ready||status.confirmation)return;
    const fields=Object.fromEntries(new FormData(event.currentTarget));
    try {void request({...fields,joinedAt:flightTimeIso(String(fields.joinedAt),'Riyadh'),evidenceVerified:fields.evidenceVerified==='on'});}
    catch {setError('INVALID_RECRUITMENT_INPUT');}
  }

  const confirmation=status?.confirmation;
  const date=(value:string)=>new Intl.DateTimeFormat(language==='bn'?'bn-BD':'en-GB',{
    timeZone:'Asia/Riyadh',dateStyle:'medium',timeStyle:'short',
  }).format(new Date(value));

  return <details className={css.panel} onToggle={event=>{if(event.currentTarget.open){setStatus(null);void request();}}}>
    <summary>{t('Recruitment verification','নিয়োগ যাচাই')}</summary>
    {busy&&<p role="status">{t('Checking recruitment records…','নিয়োগের তথ্য যাচাই হচ্ছে…')}</p>}
    {error&&<p role="alert" className={css.error}>{error==='AAL2_REQUIRED'?
      t('Verify your identity with two factors before saving.','সেভ করার আগে দুই ধাপে পরিচয় যাচাই করুন।'):
      error==='INVALID_RECRUITMENT_INPUT'?t('Check the evidence references and joining date.','প্রমাণের রেফারেন্স ও যোগদানের তারিখ মিলিয়ে দেখুন।'):
      t('Recruitment verification could not be confirmed. Refresh the record before retrying.','নিয়োগ যাচাই নিশ্চিত হয়নি। আবার চেষ্টা করার আগে তথ্য হালনাগাদ করুন।')}</p>}
    {error==='AAL2_REQUIRED'&&<GovernanceVerification language={language} onVerified={()=>void request()}/>}
    {confirmation?<dl className={css.facts}>
      <div><dt>{t('Recruitment status','নিয়োগের অবস্থা')}</dt><dd>{t('100% · Recruitment successful · placement and joining verified','১০০% · নিয়োগ সফল · চাকরি ও যোগদান যাচাইকৃত')}</dd></div>
      <div><dt>{t('Employer','নিয়োগকর্তা')}</dt><dd>{confirmation.employer}</dd></div>
      <div><dt>{t('Job position','পদ')}</dt><dd>{confirmation.position}</dd></div>
      <div><dt>{t('Joined · Saudi time','যোগদান · সৌদি সময়')}</dt><dd>{date(confirmation.joinedAt)}</dd></div>
      <div><dt>{t('Verified · Saudi time','যাচাই · সৌদি সময়')}</dt><dd>{date(confirmation.verifiedAt)}</dd></div>
    </dl>:status?.ready?<form className={css.form} onSubmit={verify}>
      <label>{t('Employer','নিয়োগকর্তা')}<input name="employer" required minLength={2} maxLength={160}/></label>
      <label>{t('Job position','পদ')}<input name="position" required minLength={2} maxLength={120}/></label>
      <label>{t('Employer placement evidence reference','নিয়োগের প্রমাণের রেফারেন্স')}<input name="placementReference" required minLength={6} maxLength={120}/></label>
      <label>{t('Joining evidence reference','যোগদানের প্রমাণের রেফারেন্স')}<input name="joiningReference" required minLength={6} maxLength={120}/></label>
      <label>{t('Required processing and clearance evidence reference','প্রযোজ্য প্রসেসিং ও ক্লিয়ারেন্স প্রমাণের রেফারেন্স')}<input name="clearanceReference" required minLength={6} maxLength={120}/></label>
      <label>{t('Actual joining · Saudi time','প্রকৃত যোগদান · সৌদি সময়')}<input name="joinedAt" type="datetime-local" required/></label>
      <label className={css.consent}><input name="evidenceVerified" type="checkbox" required/>
        {t('I checked the actual placement, joining and applicable processing evidence for this passenger.','এ যাত্রীর নিয়োগ, যোগদান ও প্রযোজ্য প্রসেসিংয়ের আসল প্রমাণ যাচাই করেছি।')}</label>
      <button className={css.primary} disabled={disabled||busy}>{t('Record verified recruitment','যাচাইকৃত নিয়োগ সংরক্ষণ')}</button>
    </form>:status&&<p>{t('Verification requires the assigned flight, airport receipt, work placement, Iqama and Kafala.','যাচাইয়ের জন্য নির্ধারিত ফ্লাইট, বিমানবন্দরে রিসিভ, কাজে দেওয়া, ইকামা ও কাফালা প্রয়োজন।')}</p>}
  </details>;
}
