'use client';
import {useStaffPageLanguage} from '@/components/staff-dashboard/StaffRuntime';
import {useEffect,useState} from 'react';
import {useBrowserLocation} from '@/components/useBrowserLocation';
import {ArrowLeft,ArrowRight,Check,ClipboardCheck,FileText,Fingerprint,ShieldCheck,Stethoscope,Upload,Wallet} from 'lucide-react';
import {companies,companyLabels,type CompanyId} from '@/lib/companies/catalog';
import {paidServices,paidServiceAmount,paymentLabels,workLabels,passportCopyMaxBytes,passportNumber,type PaidService,type PaidServicesSnapshot,type PassportOption,type ServiceRequest} from '@/lib/paid-services/model';
import styles from './paid-services.module.css';
import {useCompanyAdminLanguage} from '@/components/company-admin/CompanyAdminPreferences';
import {useCompanyAdminRuntime} from '@/components/company-admin/CompanyAdminRuntime';
import CentralServicesEntry from '@/components/central-services/CentralServicesEntry';
import {paidText} from '@/lib/paid-services/language';
const messages:Record<string,string>={PAYMENT_CHECKOUT_REJECTED:'Payment gateway link তৈরি করতে পারেনি। আপনার আবেদন ও কপি রাখা আছে; পরে পেমেন্ট খুলুন।',PAYMENT_PROVIDER_ACCESS_DENIED:'Payment gateway-এর সংযোগ যাচাই প্রয়োজন। HR/Admin-কে জানান; এখন টাকা পাঠাবেন না।',PAID_SERVICES_SETUP_PENDING:'সার্ভিসের সংযোগ প্রস্তুত হচ্ছে। পেমেন্ট এখনো চালু হয়নি।',PAYMENT_SETUP_PENDING:'Payment gateway সংযোগ প্রস্তুত হচ্ছে।',CHECKOUT_RECONCILIATION_REQUIRED:'আগের payment link তৈরির ফল যাচাই প্রয়োজন। নতুন payment করবেন না; HR/Admin-কে জানান।',PAYMENT_VERIFICATION_FAILED:'পেমেন্ট এখনো নিশ্চিত করা যায়নি। আবার যাচাই করুন; নতুন করে টাকা পাঠাবেন না।',PAYMENT_SETTLEMENT_UNAVAILABLE:'পেমেন্টের রেকর্ড নিশ্চিত করা যায়নি। আবার যাচাই করুন; দ্বিতীয়বার টাকা পাঠাবেন না।',SIGN_IN_REQUIRED:'Session শেষ হয়েছে। আবার লগইন করুন।',INVALID_SERVICE_INPUT:'তথ্য বা পাসপোর্ট নির্বাচন যাচাই করে আবার চেষ্টা করুন।',PASSPORT_COPY_UPLOAD_FAILED:'পাসপোর্ট কপি আপলোড হয়নি। আবার চেষ্টা করুন।',PASSPORT_COPY_TOO_LARGE:'পাসপোর্ট কপি ৪ MB-এর মধ্যে দিন।'};
export default function PaidServicesWorkspace({company,preview=false,previewRole='Staff',compactLayout=false}:{company:CompanyId;preview?:boolean;compactLayout?:boolean;previewRole?:'Staff'|'HR'|'Admin'|'Operations'}){
 const {language:moduleLanguage}=useCompanyAdminLanguage(),adminRuntime=useCompanyAdminRuntime();
 const language=useStaffPageLanguage(moduleLanguage);
 const compact=compactLayout||adminRuntime?.profile.role==='Admin'||preview&&previewRole==='Admin';
 const t=(bn:string,en?:string)=>language==='en'?(en??paidText(bn,language)):paidText(bn,language);
 const amount=(value:number)=>`৳${value.toLocaleString(language==='bn'?'bn-BD':'en-US')}`;
 const title=(service:PaidService)=>language==='bn'?paidServices[service].title:paidServices[service].enTitle;
 const description=(service:PaidService)=>language==='bn'?paidServices[service].description:paidServices[service].enDescription;
 const [data,setData]=useState<PaidServicesSnapshot|null>(()=>preview?{company,role:previewRole,requests:[]}:null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[revision,setRevision]=useState(0);
 const [service,setService]=useState<PaidService|null>(null),[step,setStep]=useState<'details'|'review'>('details'),[name,setName]=useState(''),[number,setNumber]=useState(''),[file,setFile]=useState<File|null>(null),[passport,setPassport]=useState<PassportOption|null>(null),[search,setSearch]=useState(''),[loadedOptions,setOptions]=useState<PassportOption[]>([]),[optionsError,setOptionsError]=useState(''),[optionsLoading,setOptionsLoading]=useState(false),[created,setCreated]=useState<ServiceRequest|null>(null),[draftId,setDraftId]=useState(''),[localNotice,setNotice]=useState<string|null>(null);
 const location=useBrowserLocation(),returnParams=new URLSearchParams(location.search);
 const notice=localNotice??(!preview&&returnParams.get('request_id')&&returnParams.get('invoice_id')?'পেমেন্ট ফিরে এসেছে। নিচে “পেমেন্ট যাচাই” চাপুন।':'');
 const options:PassportOption[]=preview&&service&&service!=='medical'?[{id:'1',name:'SAMPLE CANDIDATE',passport_no:'SAMPLE001',staff:'Sample Staff'}]:loadedOptions;
 const endpoint=`/api/paid-services?company=${company}`;
 const role=data?.role||previewRole;
 useEffect(()=>{
  if(preview)return;
  const abort=new AbortController();
  fetch(endpoint,{cache:'no-store',signal:abort.signal}).then(async r=>{const v=await r.json();if(!r.ok)throw Error(messages[v.error]||'সার্ভিসের তথ্য লোড হয়নি। আবার চেষ্টা করুন।');if(v.company!==company||!Array.isArray(v.requests)||!['Staff','HR','Admin','Operations'].includes(v.role))throw Error('তথ্য যাচাই করা যায়নি।');if(!abort.signal.aborted){setData(v);setError('');}}).catch(e=>{if(!abort.signal.aborted)setError(e.message);});
  return()=>abort.abort();
 },[company,endpoint,preview,revision]);
 useEffect(()=>{
  if(!service||service==='medical')return;
  if(preview)return;
  const abort=new AbortController(),timer=setTimeout(()=>{
   setOptionsLoading(true);setOptionsError('');
   fetch(`${endpoint}&view=passports&search=${encodeURIComponent(search)}`,{cache:'no-store',signal:abort.signal}).then(async r=>{const v=await r.json();if(!r.ok||v.company!==company||!Array.isArray(v.rows))throw Error('অনুমোদিত পাসপোর্ট লোড হয়নি। আবার চেষ্টা করুন।');if(!abort.signal.aborted)setOptions(v.rows);}).catch(e=>{if(!abort.signal.aborted)setOptionsError(e.message);}).finally(()=>{if(!abort.signal.aborted)setOptionsLoading(false);});
  },250);
  return()=>{clearTimeout(timer);abort.abort();};
 },[company,endpoint,preview,search,service]);
 async function send(body:Record<string,unknown>){const r=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}),v=await r.json();if(!r.ok)throw Error(messages[v.error]||'কাজটি সম্পন্ন হয়নি। তথ্য রেখে আবার চেষ্টা করুন।');return v;}
 async function verify(id:string,invoice:string){setBusy(true);setError('');try{const result=await send({action:'verify',requestId:id,invoiceId:invoice});setNotice(result.completed?'পেমেন্ট যাচাই হয়েছে। সার্ভিসের কাজ শুরুর জন্য প্রস্তুত।':'পেমেন্ট এখনো সম্পন্ন হয়নি। যাচাইয়ের অপেক্ষায় আছে।');setRevision(n=>n+1);}catch(e){setError(e instanceof Error?e.message:'পেমেন্ট যাচাই হয়নি।');}finally{setBusy(false);}}
 // Return URL is only a hint. Verification always uses the authenticated API.
 function choose(id:PaidService){setService(id);setStep('details');setCreated(null);setDraftId(crypto.randomUUID());setName('');setNumber('');setFile(null);setPassport(null);setSearch('');setOptions([]);setError('');setNotice('');}
 function review(){setError('');try{if(service==='medical'){passportNumber(number);if(name.trim().length<2)throw Error('পাসপোর্টের নাম লিখুন।');if(!file)throw Error('পাসপোর্ট কপি দিন।');}else if(!passport)throw Error('একটি পাসপোর্ট নির্বাচন করুন।');setStep('review');}catch(e){setError(e instanceof Error?e.message:'তথ্য যাচাই করুন।');}}
 function visitCheckout(value:{payment_url?:unknown;payment_origin?:unknown}){
  if(!data?.paymentOrigin||data.company!==company||value.payment_origin!==data.paymentOrigin||typeof value.payment_url!=='string')throw Error('পেমেন্ট লিংকের ঠিকানা যাচাই হয়নি।');
  const url=new URL(value.payment_url);
  if(url.protocol!=='https:'||url.origin!==data.paymentOrigin||url.username||url.password)throw Error('পেমেন্ট লিংকের ঠিকানা যাচাই হয়নি।');
  window.location.assign(url.href);
 }
 async function pay(){if(preview||!service||!data?.paymentOrigin)return;setBusy(true);setError('');try{
  const resultCreated=await send({action:'create',requestId:draftId,service,name,passportNo:number,passportId:passport?.id});
  let record:ServiceRequest=resultCreated.request;setCreated(record);
  if(!record)throw Error('সার্ভিসের আবেদন তৈরি হয়নি।');
  if(service==='medical'&&!record.has_document){if(!file)throw Error('পাসপোর্ট কপি দিন।');const f=new FormData();f.set('request_id',record.id);f.set('file',file);const r=await fetch(endpoint,{method:'POST',body:f}),v=await r.json();if(!r.ok)throw Error(messages[v.error]||'পাসপোর্ট কপি আপলোড হয়নি।');record={...record,has_document:true};setCreated(record);}
  const result=await send({action:'checkout',requestId:record.id});visitCheckout(result);
 }catch(e){setError(e instanceof Error?e.message:'পেমেন্ট খোলা যায়নি।');}finally{setBusy(false);}}
 const invoiceFor=(row:ServiceRequest)=>row.invoice_id||(returnParams?.get('request_id')===row.id?returnParams.get('invoice_id'):null);
 const Icons={medical:Stethoscope,takamul:ClipboardCheck,manpower:FileText,mofa_finger:Fingerprint};
 return <main className={styles.root} lang={language} style={{'--service-accent':companies[company].color} as React.CSSProperties}>
  {preview&&<div className={styles.preview}>{t('ডেমো preview · কোনো ডাটা সেভ বা পেমেন্ট হবে না')}</div>}
  {!compact&&<header className={styles.header}><div><span>{companyLabels[company]}</span><h1>{t('পেইড সার্ভিস')}</h1><p>{t('সার্ভিস বেছে আবেদন করুন। পেমেন্ট সম্পন্ন হলে কাজ শুরু হবে।')}</p></div><ShieldCheck aria-hidden="true" size={26}/></header>}
  {!compact&&<CentralServicesEntry company={company} preview={preview}/>}
  {error&&<div role="alert" className={styles.error}>{t(error)}{!service&&<button onClick={()=>setRevision(n=>n+1)}>{t('আবার চেষ্টা করুন')}</button>}</div>}
  {notice&&<div role="status" className={styles.notice}>{t(notice)}</div>}
  {!service?<><section className={styles.cards} aria-label="Paid services">{(Object.keys(paidServices) as PaidService[]).map(id=>{const Icon=Icons[id];return <article key={id}><div className={styles.serviceIcon}><Icon size={25}/></div><h2>{title(id)}</h2><strong>{amount(paidServiceAmount(company,id))}</strong><p>{description(id)}</p><button className={styles.primary} onClick={()=>choose(id)}>{t("সার্ভিস নিন")} <ArrowRight size={16}/></button></article>;})}</section>
   <section className={styles.history}><div className={styles.sectionTitle}><h2>{t("সার্ভিসের আবেদন")} <small>{t('সর্বশেষ ৫০টি')}</small></h2><button disabled={preview||busy} onClick={()=>setRevision(n=>n+1)}>{t('রিফ্রেশ')}</button></div>{!data&&!error?<p role="status">{t('লোড হচ্ছে…')}</p>:!data?null:!data.requests.length?<p className={styles.empty}>{t('এখনো কোনো আবেদন নেই।')}</p>:data.requests.map(row=><article className={styles.request} key={row.id}><div><h3>{title(row.service)} · {amount(row.amount)}</h3><p>{row.candidate_name} · {row.passport_no}</p><small>{t(paymentLabels[row.payment_state]||'পেমেন্ট যাচাই প্রয়োজন')} · {t(workLabels[row.work_state])}</small></div><div className={styles.requestActions}>{row.has_document&&<button disabled={preview||busy} onClick={async()=>{try{const r=await fetch(`${endpoint}&view=document&request_id=${row.id}`,{cache:'no-store'}),v=await r.json();if(!r.ok)throw Error('কপি খোলা যায়নি।');window.open(v.url,'_blank','noopener,noreferrer');}catch{setError('পাসপোর্ট কপি খোলা যায়নি।');}}}>{t('পাসপোর্ট কপি')}</button>}{row.payment_state!=='paid'&&<button disabled={preview||busy||!data.paymentOrigin} onClick={async()=>{const q=new URLSearchParams(window.location.search),invoice=row.invoice_id||(q.get('request_id')===row.id?q.get('invoice_id'):null);if(invoice)await verify(row.id,invoice);else{setBusy(true);try{const v=await send({action:'checkout',requestId:row.id});visitCheckout(v);}catch(e){setError(e instanceof Error?e.message:'পেমেন্ট খোলা যায়নি।');}finally{setBusy(false);}}}}>{t(invoiceFor(row)?'পেমেন্ট যাচাই':'পেমেন্ট খুলুন')}</button>}{row.payment_state==='paid'&&!['Staff','Operations'].includes(role)&&row.work_state!=='completed'&&<button disabled={preview||busy} onClick={async()=>{setBusy(true);try{await send({action:'work-status',requestId:row.id,status:row.work_state==='queued'?'in_progress':'completed'});setRevision(n=>n+1);}catch(e){setError(e instanceof Error?e.message:'Status বদলায়নি।');}finally{setBusy(false);}}}>{t(row.work_state==='queued'?'কাজ শুরু করুন':'কাজ সম্পন্ন করুন')}</button>}</div></article>)}</section></>:<section className={styles.formCard}>
   <button className={styles.back} disabled={busy} onClick={()=>{setService(null);setError('');}}><ArrowLeft size={16}/>{t("সব সার্ভিস")}</button><h2>{title(service)} <span>{amount(created?.amount??paidServiceAmount(company,service))}</span></h2>
   <ol className={styles.steps}><li data-active={step==='details'}>{t('১. তথ্য')}</li><li data-active={step==='review'}>{t('২. Review')}</li><li>{t('৩. Payment')}</li></ol>
   {step==='details'?<form onSubmit={e=>{e.preventDefault();review();}}>
    {service==='medical'?<><label>{t('পাসপোর্ট অনুযায়ী নাম')}<input value={name} maxLength={160} required onChange={e=>setName(e.target.value)}/></label><label>{t('পাসপোর্ট নম্বর')}<input value={number} minLength={4} maxLength={24} required onChange={e=>setNumber(e.target.value.toUpperCase())}/></label><label className={styles.upload}><Upload size={22}/><strong>{file?.name||t('পাসপোর্ট কপি আপলোড করুন')}</strong><span>{t('PDF, JPG বা PNG · সর্বোচ্চ ৪ MB')}</span><input type="file" accept="application/pdf,image/jpeg,image/png" onChange={e=>{const f=e.target.files?.[0]||null;if(f&&(f.size>passportCopyMaxBytes||!['application/pdf','image/jpeg','image/png'].includes(f.type))){setError('PDF, JPG বা PNG ফাইল ৪ MB-এর মধ্যে দিন।');e.target.value='';return;}setError('');setFile(f);}}/></label></>:<><p className={styles.help}>{t(role==='Staff'?'শুধু আপনার নামে এন্ট্রি করা পাসপোর্ট নির্বাচন করতে পারবেন।':'নিজের এজেন্সির সকল এন্ট্রি করা পাসপোর্ট নির্বাচন করতে পারবেন।')}{t("সর্বশেষ ৩০টি দেখাবে; অন্য পাসপোর্ট নাম বা নম্বর দিয়ে খুঁজুন।")}</p><label>{t('পাসপোর্ট খুঁজুন')}<input placeholder={t('নাম বা পাসপোর্ট নম্বর')} value={search} maxLength={80} onChange={e=>{setSearch(e.target.value);setPassport(null);setOptions([]);}}/></label>{optionsLoading?<p role="status">{t("পাসপোর্ট লোড হচ্ছে…")}</p>:optionsError?<p role="alert">{t(optionsError)}</p>:<div className={styles.options} role="group" aria-label={t('পাসপোর্ট নির্বাচন')}>{options.map(row=><button type="button" key={row.id} aria-pressed={passport?.id===row.id} onClick={()=>setPassport(row)}><span><strong>{row.name}</strong><small>{row.passport_no} · {row.staff}</small></span>{passport?.id===row.id&&<Check size={18}/>}</button>)}{!options.length&&<p>{t("কোনো পাসপোর্ট পাওয়া যায়নি। নাম বা নম্বর দিয়ে খুঁজুন।")}</p>}</div>}</>}
    <button className={styles.primary} type="submit">{t("Review করুন")} <ArrowRight size={16}/></button>
   </form>:<><dl className={styles.review}><div><dt>{t('সার্ভিস')}</dt><dd>{title(service)}</dd></div><div><dt>{t('নাম')}</dt><dd>{service==='medical'?name:passport?.name}</dd></div><div><dt>{t('পাসপোর্ট')}</dt><dd>{service==='medical'?number:passport?.passport_no}</dd></div>{service==='medical'&&<div><dt>{t('পাসপোর্ট কপি')}</dt><dd>{file?.name}</dd></div>}<div><dt>{t("সার্ভিস মূল্য")}</dt><dd>{amount(created?.amount??paidServiceAmount(company,service))}</dd></div></dl><p className={styles.help}>{t("Gateway-এর চূড়ান্ত payable amount checkout-এ দেখাবে। সম্পূর্ণ পেমেন্ট যাচাই হওয়ার আগে সার্ভিসের কাজ শুরু হবে না।")}</p><div className={styles.actions}><button disabled={busy||!!created} onClick={()=>setStep('details')}>{t('তথ্য সংশোধন')}</button><button className={styles.primary} disabled={busy||preview||!data?.paymentOrigin} onClick={()=>void pay()}><Wallet size={17}/>{t(busy?'প্রস্তুত হচ্ছে…':'UddoktaPay দিয়ে পেমেন্ট')}</button></div>{!preview&&data&&!data.paymentOrigin&&<p className={styles.help}>এই এজেন্সির অনলাইন পেমেন্ট এখনো কনফিগার করা হয়নি।</p>}{preview&&<p className={styles.help}>{t('Preview-তে payment বন্ধ আছে।')}</p>}</>}
  </section>}
 </main>;
}
