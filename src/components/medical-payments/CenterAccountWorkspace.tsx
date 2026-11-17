'use client';
import {useEffect,useRef,useState} from 'react';
import {medicalFeeMinor} from '@/lib/medical-payments/model';
import {ALISLAH_MEDICAL_CENTER_CATALOG,isMedicalCenterId} from '@/lib/medical-payments/centers';
import RepresentativeLinkControls from './RepresentativeLinkControls';
import {usePaymentLanguage} from './usePaymentLanguage';
import s from './center-account.module.css';
type Totals={medicalCount:number;payableMinor:number;paidMinor:number;dueMinor:number};
type Entry={id:number;kind:'payable'|'paid';amountMinor:number;date:string;reference:string|null;name:string|null;passportNo:string|null;balanceMinor:number};
type Account={center:{id:string;nameEn:string;nameBn:string;code:string};rateMinor:number|null;pendingRateCount:number;totals:Totals;entries:Entry[];nextCursor:number|null};
const native:typeof fetch=(url,options)=>fetch(url,options);
const errors={
 load:['হিসাব আনা যায়নি। আবার হালনাগাদ করুন।','The account could not be loaded. Please refresh.'],
 more:['আরও লেনদেন আনা যায়নি।','More entries could not be loaded.'],
 amount:['বকেয়া অঙ্কের মধ্যে একটি পরিমাণ লিখুন।','Enter an amount within the outstanding balance.'],
 previous:['আগের সেভের ফল নিশ্চিত নয়। একই তথ্য রেখে আবার চেষ্টা করুন অথবা বন্ধ করে আগে হিসাব হালনাগাদ করুন।','The previous save is unconfirmed. Keep its details and retry, or close and refresh the account first.'],
 reference:['এই পেমেন্ট রেফারেন্স আগে নথিভুক্ত হয়েছে। বন্ধ করে হিসাব হালনাগাদ করুন।','This payment reference is already recorded. Close and refresh the account.'],
 balance:['বকেয়ার অঙ্ক পরিবর্তিত হয়েছে। বন্ধ করে হিসাব হালনাগাদ করুন।','The balance changed. Close and refresh the account.'],
 save:['সেভের ফল নিশ্চিত নয়। একই তথ্য ও রেফারেন্স দিয়ে আবার চেষ্টা করুন।','Save was not confirmed. Retry with the same details and reference.'],
} as const;
type ErrorKey=keyof typeof errors;
function dhakaToday(){const p=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Dhaka',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());return ['year','month','day'].map(k=>p.find(x=>x.type===k)?.value).join('-');}
function checked(v:Account,centerId:string){
 const clinic=ALISLAH_MEDICAL_CENTER_CATALOG.find(center=>center.id===centerId)?.clinic;
 if(v?.center?.id!==centerId||!clinic||!isMedicalCenterId(centerId)||v.center.code!==clinic.code||
  typeof v.center.nameEn!=='string'||!v.center.nameEn.trim()||typeof v.center.nameBn!=='string'||!v.center.nameBn.trim()||
  !(v.rateMinor===null||Number.isSafeInteger(v.rateMinor)&&v.rateMinor>0)||!Number.isSafeInteger(v.pendingRateCount)||v.pendingRateCount<0||
  !v?.totals||!Array.isArray(v.entries)||['medicalCount','payableMinor','paidMinor','dueMinor'].some(key=>!Number.isSafeInteger(v.totals[key as keyof Totals])||v.totals[key as keyof Totals]<0)||
  v.totals.payableMinor-v.totals.paidMinor!==v.totals.dueMinor||!(v.nextCursor===null||Number.isSafeInteger(v.nextCursor)&&v.nextCursor>0)||
  v.entries.some(r=>!Number.isSafeInteger(r.id)||r.id<1||!Number.isSafeInteger(r.amountMinor)||r.amountMinor<1||!Number.isSafeInteger(r.balanceMinor)||!['paid','payable'].includes(r.kind)||typeof r.date!=='string'))throw Error('INVALID_ACCOUNT_RESPONSE');
 return v;
}
export default function CenterAccountWorkspace({send=native}:{send?:typeof fetch}){
 const {language,t}=usePaymentLanguage();
 const [centerId,setCenterId]=useState('prime-sm75'),[locked,setLocked]=useState(false);
 return <div><nav className={s.tabs} aria-label={t('মেডিকেল সেন্টার','Medical center')}>{ALISLAH_MEDICAL_CENTER_CATALOG.map(center=><button key={center.id} type="button" disabled={locked} aria-pressed={center.id===centerId} onClick={()=>setCenterId(center.id)}>{language==='bn'?center.clinic.nameBn:center.clinic.nameEn} · {center.clinic.code}</button>)}</nav><CenterAccountDetails key={centerId} centerId={centerId} send={send} setLocked={setLocked}/></div>;
}
function CenterAccountDetails({send,centerId,setLocked}:{send:typeof fetch;centerId:string;setLocked:(locked:boolean)=>void}){
 const {language,t}=usePaymentLanguage();
 const locale=language==='bn'?'bn-BD':'en-GB';
 const money=(minor:number)=>`${t('৳','BDT')} ${(minor/100).toLocaleString(locale,{minimumFractionDigits:2,maximumFractionDigits:2})}`;
 const displayDate=(value:string)=>Number.isFinite(Date.parse(value))?new Date(value).toLocaleDateString(locale,{timeZone:'Asia/Dhaka',day:'2-digit',month:'short',year:'numeric'}):value;
 const [data,setData]=useState<Account|null>(null),[error,setError]=useState<ErrorKey|null>(null),[busy,setBusy]=useState(false),[saving,setSaving]=useState(false),[reload,setReload]=useState(0);
 const [rateEditing,setRateEditing]=useState(false);
 const [amount,setAmount]=useState(''),[date,setDate]=useState(''),[reference,setReference]=useState('');
 const dialog=useRef<HTMLDialogElement>(null),attempt=useRef<{id:string;payload:string}|null>(null),working=useRef(false),read=useRef<AbortController|null>(null),write=useRef<AbortController|null>(null);
 useEffect(()=>{const c=new AbortController();read.current=c;
  send('/api/medical-center-account?centerId='+encodeURIComponent(centerId),{credentials:'same-origin',cache:'no-store',signal:c.signal}).then(async r=>{if(!r.ok)throw Error();return checked(await r.json(),centerId);}).then(v=>{if(!c.signal.aborted){setData(v);setError(null);}}).catch(()=>{if(!c.signal.aborted){setData(null);setError('load');}});
  return()=>c.abort();
 },[send,reload,centerId]);
 useEffect(()=>()=>{read.current?.abort();write.current?.abort();},[]);
 async function more(){if(busy||!data?.nextCursor)return;setBusy(true);setError(null);const c=new AbortController();read.current?.abort();read.current=c;
  try{const r=await send('/api/medical-center-account?centerId='+encodeURIComponent(centerId)+'&before='+data.nextCursor,{credentials:'same-origin',cache:'no-store',signal:c.signal});if(!r.ok)throw Error();const v=checked(await r.json(),centerId);if(!c.signal.aborted)setData({...v,entries:[...data.entries,...v.entries]});}catch{if(!c.signal.aborted)setError('more');}finally{setBusy(false);}
 }
 function open(rate=false){if(!data)return;setRateEditing(rate);setLocked(true);setAmount(rate&&data.rateMinor!==null?String(data.rateMinor/100):'');setReference('');setDate(dhakaToday());setError(null);attempt.current=null;dialog.current?.showModal();}
 async function save(){if(working.current||!data)return;let minor:number;try{minor=medicalFeeMinor(amount);if(minor<1||minor>100000000||!rateEditing&&minor>data.totals.dueMinor)throw Error();}catch{setError('amount');return;}
  const payload=JSON.stringify(rateEditing?{action:'rate',centerId,rateMinor:minor}:{action:'pay',centerId,amountMinor:minor,date,reference});if(attempt.current&&attempt.current.payload!==payload){setError('previous');return;}attempt.current??={id:crypto.randomUUID(),payload};
  working.current=true;setSaving(true);setError(null);const c=new AbortController();write.current=c;
  try{const r=await send('/api/medical-center-account',{method:'POST',credentials:'same-origin',cache:'no-store',signal:c.signal,headers:{'Content-Type':'application/json'},body:JSON.stringify({...JSON.parse(payload),requestId:attempt.current.id})});const v=await r.json();if(!r.ok)throw Error(v.error);const result=v.result;if(result?.centerId!==centerId||(rateEditing?result.rateMinor!==minor||!Number.isSafeInteger(result.rateVersion)||result.rateVersion<1||result.futureOnly!==true:!Number.isSafeInteger(result.id)||result.id<1))throw Error('INVALID_ACCOUNT_RESPONSE');dialog.current?.close();setLocked(false);setData(null);setReload(x=>x+1);}
  catch(e){if(!c.signal.aborted)setError(e instanceof Error&&e.message==='CENTER_REFERENCE_USED'?'reference':e instanceof Error&&e.message==='CENTER_BALANCE_CHANGED'?'balance':'save');}
  finally{working.current=false;setSaving(false);}
 }
 const totals=data?.totals;
 const errorMessage=error?t(errors[error][0],errors[error][1]):null;
 const columns=[['তারিখ','Date'],['লেনদেন','Entry'],['যাত্রী / রেফারেন্স','Passenger / Reference'],['প্রদেয়','Payable'],['পরিশোধিত','Paid'],['বকেয়া','Balance']] as const;
 return <main className={s.page} lang={language}><header className={s.heading}><div><h1>{t('মেডিকেল সেন্টারের হিসাব','Medical center accounts')}</h1><p>{data&&(language==='bn'?data.center.nameBn:data.center.nameEn)} · {data?.center.code}{data?.rateMinor!=null?' · '+t('প্রতি মেডিকেল ','Per medical ')+money(data.rateMinor):' · '+t('রেট দেওয়া বাকি','Rate not set')}</p></div><div className={s.actions}><button type="button" disabled={!data||saving||busy} onClick={()=>open(true)}>{t('রেট দিন','Set rate')}</button><button type="button" disabled={saving||busy} onClick={()=>{setData(null);setReload(x=>x+1);}}>{t('হালনাগাদ','Refresh')}</button><button type="button" className={s.primary} disabled={!totals||totals.dueMinor===0||saving} onClick={()=>open()}>{t('পেমেন্ট নথিভুক্ত করুন','Record payment')}</button></div></header>
  {errorMessage&&<p role="alert" className={s.error}>{errorMessage}</p>}{!data&&!error&&<p role="status">{t('হিসাব আনা হচ্ছে…','Loading account…')}</p>}
  {data&&data.pendingRateCount>0&&<p role="status">{data.pendingRateCount.toLocaleString(locale)} {t('টি মেডিকেলের রেট নির্ধারণ বাকি—এগুলোর প্রদেয় এখনও হিসাব হয়নি।','medicals await a rate; their payable amount has not been calculated.')}</p>}{totals&&<><div className={s.totals}>{[
   {id:'payable',label:t('মোট প্রদেয়','Total payable'),value:totals.payableMinor},
   {id:'paid',label:t('মোট পরিশোধিত','Total paid'),value:totals.paidMinor},
   {id:'due',label:t('মোট বকেয়া','Outstanding balance'),value:totals.dueMinor},
  ].map(({id,label,value})=><article key={id} className={s.total}><span>{label}</span><strong>{money(value)}</strong></article>)}</div><section className={s.activity}><header><strong>{t('হিসাবের লেনদেন','Account activity')}</strong><span>{data.entries.length.toLocaleString(locale)}{data.nextCursor?'+':''} {t('টি লেনদেন','entries')}</span></header>{!data.entries.length?<p className={s.empty}>{t('এখনো কোনো রেকর্ড নেই।','No records yet.')}</p>:<table><thead><tr>{columns.map(([bn,en])=><th key={en}>{t(bn,en)}</th>)}</tr></thead><tbody>{data.entries.map(e=><tr key={e.id}><td data-label={t(...columns[0])}>{displayDate(e.date)}</td><td data-label={t(...columns[1])}><span className={s.kind} data-kind={e.kind}>{e.kind==='paid'?t('পেমেন্ট','Payment'):t('যাত্রীর প্রদেয়','Passenger payable')}</span></td><td data-label={t(...columns[2])}>{e.name||t('সেন্টারে পেমেন্ট','Center payment')}<small>{e.passportNo||e.reference||'—'}</small></td><td data-label={t(...columns[3])}>{e.kind==='payable'?money(e.amountMinor):'—'}</td><td data-label={t(...columns[4])}>{e.kind==='paid'?money(e.amountMinor):'—'}</td><td data-label={t(...columns[5])}>{money(e.balanceMinor)}</td></tr>)}</tbody></table>}{data.nextCursor&&<button type="button" disabled={busy} onClick={()=>void more()}>{t('আরও দেখুন','Load more')}</button>}</section></>}
  <RepresentativeLinkControls key={centerId} send={send} centerId={centerId}/>
  <dialog ref={dialog} className={s.dialog} aria-label={rateEditing?t('মেডিকেলের রেট','Medical rate'):t('সেন্টারে পেমেন্ট নথিভুক্ত করুন','Record center payment')} onCancel={e=>{if(saving)e.preventDefault();else{setLocked(false);attempt.current=null;}}}><form onSubmit={e=>{e.preventDefault();void save();}}><h2>{rateEditing?t('মেডিকেলের রেট','Medical rate'):t('সেন্টারে পেমেন্ট নথিভুক্ত করুন','Record center payment')}</h2><p>{rateEditing?t('এই রেট পরবর্তী মেডিকেলের হিসাবে ব্যবহার হবে। আগের বিল বদলাবে না।','This rate applies to future medicals. Existing bills stay unchanged.'):t('সেন্টারে ইতিমধ্যে দেওয়া পেমেন্ট নথিভুক্ত করুন।','Record a payment already made to the center.')}</p>{!rateEditing&&<label>{t('পেমেন্টের তারিখ','Payment date')}<input type="date" required value={date} max={dhakaToday()} disabled={saving} onChange={e=>setDate(e.target.value)}/></label>}<label>{t('টাকার অঙ্ক (BDT)','Amount (BDT)')}<input inputMode="decimal" required value={amount} disabled={saving} onChange={e=>setAmount(e.target.value)}/></label>{!rateEditing&&<label>{t('পেমেন্ট রেফারেন্স','Payment reference')}<input required maxLength={100} value={reference} disabled={saving} onChange={e=>setReference(e.target.value)}/></label>}{errorMessage&&<p role="alert" className={s.error}>{errorMessage}</p>}<footer><button type="button" disabled={saving} onClick={()=>{dialog.current?.close();setLocked(false);attempt.current=null;setData(null);setReload(x=>x+1);}}>{t('বাতিল','Cancel')}</button><button type="submit" className={s.primary} disabled={saving}>{saving?t('সেভ হচ্ছে…','Saving…'):rateEditing?t('রেট সেভ করুন','Save rate'):t('পেমেন্ট সেভ করুন','Save payment')}</button></footer></form></dialog>
 </main>;
}
