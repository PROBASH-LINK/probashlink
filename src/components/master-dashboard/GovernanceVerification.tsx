'use client';

import {useState,type FormEvent} from 'react';
import {createClient} from '@/utils/supabase/client';
import s from './agency-dashboard.module.css';

export default function GovernanceVerification({language,onVerified}:{language:'bn'|'en';onVerified:()=>void}){
  const [factors,setFactors]=useState<{id:string;name:string}[]|null>(null);
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState('');
  const t=(bn:string,en:string)=>language==='bn'?bn:en;
  async function load(){
    setBusy(true);setNotice('');
    try{
      const {data,error}=await (await createClient()).auth.mfa.listFactors();
      if(error)throw error;
      setFactors(data.totp.filter(factor=>factor.status==='verified').map((factor,index)=>({id:factor.id,name:factor.friendly_name??String(index+1)})));
    }catch{setNotice(t('অথেনটিকেটর পাওয়া যায়নি।','Could not load your authenticators.'));}
    finally{setBusy(false);}
  }
  async function verify(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    const data=new FormData(event.currentTarget);
    const factorId=String(data.get('factor')),code=String(data.get('code')).trim();
    if(!/^\d{6}$/.test(code)||!factors?.some(factor=>factor.id===factorId))return;
    setBusy(true);setNotice('');
    try{
      const {error}=await (await createClient()).auth.mfa.challengeAndVerify({factorId,code});
      if(error)throw error;
      setFactors(null);
      onVerified();
    }catch{setNotice(t('কোড যাচাই হয়নি। নতুন কোড দিয়ে চেষ্টা করুন।','Code verification failed. Try a current code.'));}
    finally{setBusy(false);}
  }
  return <div className="space-y-2">
    {factors===null?<button type="button" className={s.secondary} disabled={busy} onClick={()=>void load()}>{t('অথেনটিকেটর দিয়ে যাচাই করুন','Verify with authenticator')}</button>:
      factors.length===0?<p>{t('এই অ্যাকাউন্টে যাচাইকৃত অথেনটিকেটর সেট করা নেই।','This account has no verified authenticator configured.')}</p>:
      <form className="flex flex-wrap items-end gap-3" onSubmit={verify}>
        <label>{t('অথেনটিকেটর','Authenticator')}<select name="factor">{factors.map(factor=><option key={factor.id} value={factor.id}>{factor.name}</option>)}</select></label>
        <label>{t('ছয় সংখ্যার কোড','Six-digit code')}<input name="code" required maxLength={6} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}"/></label>
        <button className={s.secondary} disabled={busy}>{t('কোড যাচাই করুন','Verify code')}</button>
      </form>}
    {notice&&<p role="status">{notice}</p>}
  </div>;
}
