'use client';
import {useEffect,useRef,useState} from 'react';
import modal from '@/components/workflow/workflow-dialog.module.css';

export type MofaPassportMatch={company:'alislah';country:string;passportId:number;name:string;passportNo:string;staff:string|null;alreadyAdded:boolean;manualMofa:boolean;takamolCompleted:boolean};
export const normalizeMofaPassport=(value:string)=>value.trim().toUpperCase();
export const validMofaPassport=(value:string)=>/^[A-Z0-9]{5,20}$/.test(value);
export function checkedMofaPassport(value:unknown,country:string,passportNo:string):MofaPassportMatch|null{
 if(value===null)return null;
 const p=value as MofaPassportMatch;
 const name=typeof p?.name==='string'?p.name.replace(/^ +| +$/g,''):'';
 if(!p||p.company!=='alislah'||p.country!==country||!Number.isSafeInteger(p.passportId)||p.passportId<1||typeof p.name!=='string'||!name||Array.from(name).length>300||/[\u0000-\u001f\u007f<>]/.test(name)||typeof p.passportNo!=='string'||normalizeMofaPassport(p.passportNo)!==passportNo||!(p.staff===null||typeof p.staff==='string'&&p.staff.length<=200)||typeof p.alreadyAdded!=='boolean'||typeof p.manualMofa!=='boolean'||typeof p.takamolCompleted!=='boolean')throw Error('INVALID_MOFA_PASSPORT_RESPONSE');
 return p;
}

export default function MofaStartPassportForm({country,language,send,disabled=false,onStarted}:{country:string;language:'bn'|'en';send:typeof fetch;disabled?:boolean;onStarted:()=>void}){
 const t=(bn:string,en:string)=>language==='bn'?bn:en;
 const dialog=useRef<HTMLDialogElement>(null),controller=useRef<AbortController|null>(null),generation=useRef(0),saving=useRef(false),alive=useRef(true);
 const [number,setNumber]=useState(''),[match,setMatch]=useState<MofaPassportMatch|null>(null),[busy,setBusy]=useState(false),[isSaving,setIsSaving]=useState(false),[error,setError]=useState('');
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;controller.current?.abort();};},[country]);
 function reset(){controller.current?.abort();generation.current++;setNumber('');setMatch(null);setError('');setBusy(false);}
 function open(){reset();dialog.current?.showModal();}
 function close(){if(saving.current)return;controller.current?.abort();generation.current++;dialog.current?.close();}
 async function lookup(){
  if(saving.current||disabled)return;
  controller.current?.abort();const c=new AbortController();controller.current=c;const token=++generation.current;
  const passportNo=normalizeMofaPassport(number);setMatch(null);setError('');
  if(!validMofaPassport(passportNo)){setError(t('সঠিক পাসপোর্ট নম্বর লিখুন।','Enter a valid passport number.'));setBusy(false);return;}
  setBusy(true);
  try{
   const q=new URLSearchParams({country,passportNo});const r=await send('/api/mofa-passengers/passport?'+q,{credentials:'same-origin',cache:'no-store',signal:c.signal});const v=await r.json();
   if(!r.ok)throw Error(r.status===409?'AMBIGUOUS':'LOOKUP_FAILED');
   const p=checkedMofaPassport(v.passport,country,passportNo);
   if(c.signal.aborted||token!==generation.current||!alive.current)return;
   setMatch(p);if(!p)setError(t('এই দেশের পাসপোর্ট তালিকায় নম্বরটি পাওয়া যায়নি।','This passport number was not found in the selected country’s Passport List.'));
  }catch(e){if(!c.signal.aborted&&token===generation.current&&alive.current)setError(e instanceof Error&&e.message==='AMBIGUOUS'?t('একই নম্বরের একাধিক রেকর্ড আছে। পাসপোর্ট তালিকা যাচাই করুন।','Multiple records match this number. Check Passport List.'):t('যাত্রীর তথ্য পাওয়া যায়নি। আবার খুঁজুন।','Could not load the passenger. Search again.'));}
  finally{if(token===generation.current&&alive.current)setBusy(false);}
 }
 async function start(){
  if(saving.current||busy||disabled||!match||match.alreadyAdded||normalizeMofaPassport(number)!==normalizeMofaPassport(match.passportNo))return;
  saving.current=true;setIsSaving(true);setBusy(true);setError('');const token=++generation.current,c=new AbortController();controller.current?.abort();controller.current=c;
  try{
   const r=await send('/api/mofa-passengers/passport',{method:'POST',credentials:'same-origin',cache:'no-store',signal:c.signal,headers:{'Content-Type':'application/json'},body:JSON.stringify({country,passportNo:normalizeMofaPassport(match.passportNo),passportId:match.passportId})});const v=await r.json();
   if(c.signal.aborted||token!==generation.current||!alive.current)return;
   if(!r.ok||!Number.isSafeInteger(v.result?.id)||v.result.id<1||!Number.isSafeInteger(v.result.revision)||v.result.revision<0)throw Error('MOFA_ADD_UNCONFIRMED');
   dialog.current?.close();onStarted();
  }catch{if(!c.signal.aborted&&token===generation.current&&alive.current){setMatch(null);setError(t('যোগ হওয়া নিশ্চিত হয়নি। নম্বরটি আবার খুঁজে বর্তমান অবস্থা দেখুন।','Addition was not confirmed. Search this passport again to check its current status.'));}}
  finally{saving.current=false;if(alive.current&&token===generation.current){setIsSaving(false);setBusy(false);}}
 }
 return <><button type="button" disabled={disabled} onClick={open}>{t('+ MOFA / Finger শুরু করুন','+ Start MOFA / Finger')}</button>
  <dialog ref={dialog} className={modal.dialog} aria-label={t('MOFA / Finger শুরু করুন','Start MOFA / Finger')} onCancel={e=>{if(saving.current)e.preventDefault();else{controller.current?.abort();generation.current++;}}}>
   <form onSubmit={e=>{e.preventDefault();void lookup();}}><header className={modal.header}><h2>{t('MOFA / Finger শুরু করুন','Start MOFA / Finger')}</h2><button type="button" className={modal.close} aria-label={t('বন্ধ করুন','Close')} disabled={isSaving} onClick={close}>×</button></header>
    <div className={modal.body}><label>{t('পাসপোর্ট নম্বর','Passport number')}<input autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder={t('পাসপোর্ট নম্বর লিখুন','Enter passport number')} maxLength={20} value={number} disabled={isSaving} onChange={e=>{controller.current?.abort();generation.current++;setNumber(e.target.value);setMatch(null);setError('');setBusy(false);}}/></label>
     <button type="submit" disabled={busy||disabled}>{busy&&!isSaving?t('খোঁজা হচ্ছে…','Searching…'):t('যাত্রী খুঁজুন','Find passenger')}</button>
     {match&&<div className={modal.identity}><strong>{match.name}</strong><p className={modal.passport}><span>{t('পাসপোর্ট','Passport')}</span><b>{match.passportNo}</b></p><p>{t('স্টাফ','Staff')}: {match.staff||'—'}</p>{match.alreadyAdded&&<p role="status">{t('এই যাত্রী ইতিমধ্যে MOFA / Finger-এ যুক্ত আছেন।','This passenger has already been added to MOFA / Finger.')}</p>}</div>}
     {error&&<p role="alert" className={modal.error}>{error}</p>}
    </div><footer className={modal.footer}><button type="button" disabled={isSaving} onClick={close}>{t('বন্ধ করুন','Close')}</button><button type="button" disabled={busy||disabled||!match||match.alreadyAdded} onClick={()=>void start()}>{isSaving?t('যোগ হচ্ছে…','Adding…'):t('MOFA / Finger-এ যোগ করুন','Add to MOFA / Finger')}</button></footer>
   </form>
  </dialog></>;
}
