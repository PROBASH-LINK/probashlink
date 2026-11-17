'use client';
import {useRef,useState} from 'react';
import {usePaymentLanguage} from './usePaymentLanguage';
import s from './center-account.module.css';
const native:typeof fetch=(url,options)=>fetch(url,options);
const messages={
 created:['ব্যক্তিগত লিংক তৈরি হয়েছে।','Private link created.'],
 revoked:['প্রতিনিধির লিংক বন্ধ করা হয়েছে।','Representative link disabled.'],
 unconfirmed:['পরিবর্তনের ফল নিশ্চিত নয়। একই কাজ আবার চেষ্টা করুন।','The change could not be confirmed. Retry the same action.'],
} as const;
export default function RepresentativeLinkControls({send=native,centerId='prime-sm75'}:{send?:typeof fetch;centerId?:string}){
 const {language,t}=usePaymentLanguage();
 const [link,setLink]=useState(''),[expiry,setExpiry]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState<keyof typeof messages|null>(null);
 const attempt=useRef<{token:string;requestId:string}|null>(null),working=useRef(false);
 async function act(action:'create'|'revoke'){
  if(working.current)return;working.current=true;setBusy(true);setMessage(null);
  if(action==='create'&&!attempt.current){const bytes=crypto.getRandomValues(new Uint8Array(32));attempt.current={token:[...bytes].map(b=>b.toString(16).padStart(2,'0')).join(''),requestId:crypto.randomUUID()};}
  try{const response=await send('/api/medical-representative/link',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(action==='revoke'?{action,centerId}:{action,centerId,...attempt.current})});const v=await response.json();if(!response.ok||v.centerId!==centerId||(action==='create'?typeof v.id!=='string'||!/^[a-f0-9-]{36}$/.test(v.id)||typeof v.expiresAt!=='string'||!Number.isFinite(Date.parse(v.expiresAt)):v.revoked!==true))throw Error();
   if(action==='create'){setLink(new URL('/medical-reports',location.origin).href+'#'+attempt.current!.token);setExpiry(v.expiresAt);setMessage('created');}else{setLink('');setExpiry('');setMessage('revoked');}attempt.current=null;
  }catch{setMessage('unconfirmed');}
  finally{working.current=false;setBusy(false);}
 }
 const expiryDate=Number.isFinite(Date.parse(expiry))?new Date(expiry).toLocaleDateString(language==='bn'?'bn-BD':'en-GB',{timeZone:'Asia/Dhaka'}):'—';
 return <section className={s.linkPanel} lang={language}><div><strong>{t('মেডিকেল প্রতিনিধি','Medical representative')}</strong><p>{t('শুধু রিপোর্ট হালনাগাদ ও হিসাবের মোট অঙ্ক দেখা যাবে। এই সেন্টারের নতুন লিংক তৈরি করলে তার আগেরটি বন্ধ হবে।','Report updates and account totals only. A new link disables this center’s previous link.')}</p></div><div className={s.actions}><button type="button" disabled={busy} onClick={()=>void act('create')}>{t('ব্যক্তিগত লিংক তৈরি / বদলান','Create / replace private link')}</button><button type="button" disabled={busy} onClick={()=>void act('revoke')}>{t('লিংক বন্ধ করুন','Disable link')}</button></div>{link&&<label>{t('ব্যক্তিগত লিংক','Private link')}<input readOnly value={link} aria-label={t('মেডিকেল প্রতিনিধির ব্যক্তিগত লিংক','Medical representative private link')} onFocus={e=>e.currentTarget.select()}/><small>{t('মেয়াদ শেষ: ','Expires ')}{expiryDate}</small></label>}{message&&<p role="status">{t(messages[message][0],messages[message][1])}</p>}</section>;
}
