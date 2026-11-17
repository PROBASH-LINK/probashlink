'use client';
import {useEffect,useRef,useState} from 'react';
import {normalizeTakamolPassport,validTakamolPassport,takamolPassportMatch,type TakamolPassportMatch} from '@/lib/takamol/passport-lookup';
import modal from '@/components/workflow/workflow-dialog.module.css';
export default function TakamolStartPassportForm({country,language,send,disabled=false,onStarted}:{country:string;language:'bn'|'en';send:typeof fetch;disabled?:boolean;onStarted:()=>void}){
 const t=(bn:string,en:string)=>language==='bn'?bn:en;
 const dialog=useRef<HTMLDialogElement>(null),controller=useRef<AbortController|null>(null),generation=useRef(0),saving=useRef(false);
 const [number,setNumber]=useState(''),[match,setMatch]=useState<TakamolPassportMatch|null>(null),[busy,setBusy]=useState(false),[isSaving,setIsSaving]=useState(false),[error,setError]=useState('');
 useEffect(()=>()=>{controller.current?.abort();generation.current++;},[country]);
 function reset(){controller.current?.abort();generation.current++;setNumber('');setMatch(null);setError('');setBusy(false);}
 function open(){reset();dialog.current?.showModal();}
 function close(){if(saving.current)return;controller.current?.abort();generation.current++;dialog.current?.close();}
 async function lookup(){
  if(saving.current||disabled)return;
  controller.current?.abort();const c=new AbortController();controller.current=c;const token=++generation.current;
  const passportNo=normalizeTakamolPassport(number);setMatch(null);setError('');
  if(!validTakamolPassport(passportNo)){setError(t('সঠিক পাসপোর্ট নম্বর লিখুন।','Enter a valid passport number.'));setBusy(false);return;}
  setBusy(true);
  try{
   const q=new URLSearchParams({country,passportNo});const r=await send('/api/workflow-records/passport?'+q,{credentials:'same-origin',cache:'no-store',signal:c.signal});const v=await r.json();
   if(!r.ok)throw Error(r.status===409?'AMBIGUOUS':'LOOKUP_FAILED');
   const p=takamolPassportMatch(v.passport,country,passportNo);
   if(c.signal.aborted||token!==generation.current)return;
   setMatch(p);if(!p)setError(t('এই দেশের পাসপোর্ট তালিকায় নম্বরটি পাওয়া যায়নি।','This passport number was not found in the selected country’s Passport List.'));
  }catch(e){if(!c.signal.aborted&&token===generation.current)setError(e instanceof Error&&e.message==='AMBIGUOUS'?t('একই নম্বরের একাধিক রেকর্ড আছে। পাসপোর্ট তালিকা যাচাই করুন।','Multiple records match this number. Check Passport List.'):t('যাত্রীর তথ্য পাওয়া যায়নি। আবার খুঁজুন।','Could not load the passenger. Search again.'));}
  finally{if(token===generation.current)setBusy(false);}
 }
 async function start(){
  if(saving.current||busy||disabled||!match||match.alreadyAdded||normalizeTakamolPassport(number)!==normalizeTakamolPassport(match.passportNo))return;
  saving.current=true;setIsSaving(true);setBusy(true);setError('');
  try{
   const r=await send('/api/workflow-records/passport',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({country,passportNo:normalizeTakamolPassport(match.passportNo),passportId:match.passportId})});const v=await r.json();
   if(!r.ok||!Number.isSafeInteger(v.result?.id)||v.result.id<1)throw Error();
   dialog.current?.close();onStarted();
  }catch{setMatch(null);setError(t('যোগ হওয়া নিশ্চিত হয়নি। নম্বরটি আবার খুঁজে বর্তমান অবস্থা দেখুন।','Addition was not confirmed. Search this passport again to check its current status.'));}
  finally{saving.current=false;setIsSaving(false);setBusy(false);}
 }
 return <><button type="button" disabled={disabled} onClick={open}>{t('+ তাকামুল শুরু করুন','+ Start Takamol')}</button>
  <dialog ref={dialog} className={modal.dialog} aria-label={t('তাকামুল শুরু করুন','Start Takamol')} onCancel={e=>{if(saving.current)e.preventDefault();else{controller.current?.abort();generation.current++;}}}>
   <form onSubmit={e=>{e.preventDefault();void lookup();}}><header className={modal.header}><h2>{t('তাকামুল শুরু করুন','Start Takamol')}</h2><button type="button" className={modal.close} aria-label={t('বন্ধ করুন','Close')} disabled={isSaving} onClick={close}>×</button></header>
    <div className={modal.body}><label>{t('পাসপোর্ট নম্বর','Passport number')}<input autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder={t('পাসপোর্ট নম্বর লিখুন','Enter passport number')} maxLength={20} value={number} disabled={isSaving} onChange={e=>{controller.current?.abort();generation.current++;setNumber(e.target.value);setMatch(null);setError('');setBusy(false);}}/></label>
     <button type="submit" disabled={busy||disabled}>{busy&&!isSaving?t('খোঁজা হচ্ছে…','Searching…'):t('যাত্রী খুঁজুন','Find passenger')}</button>
     {match&&<div className={modal.identity}><strong>{match.name}</strong><p className={modal.passport}><span>{t('পাসপোর্ট','Passport')}</span><b>{match.passportNo}</b></p><p>{t('স্টাফ','Staff')}: {match.staff||'—'}</p>{match.alreadyAdded&&<p role="status">{t('এই যাত্রী ইতিমধ্যে তাকামুলে যুক্ত আছেন।','This passenger has already been added to Takamol.')}</p>}</div>}
     {error&&<p role="alert" className={modal.error}>{error}</p>}
    </div><footer className={modal.footer}><button type="button" disabled={isSaving} onClick={close}>{t('বন্ধ করুন','Close')}</button><button type="button" disabled={busy||disabled||!match||match.alreadyAdded} onClick={()=>void start()}>{isSaving?t('যোগ হচ্ছে…','Adding…'):t('তাকামুলে যোগ করুন','Add to Takamol')}</button></footer>
   </form>
  </dialog></>;
}
