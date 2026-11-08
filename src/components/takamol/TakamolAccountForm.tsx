'use client';
import {useEffect,useRef,useState} from 'react';
import css from './TakamolApprovedAccount.module.css';
import {Check,Clock3,Download} from 'lucide-react';
type Job={id:string;stage:string;revision:number;name:string;passportNo:string};
type Props={jobId:string;accountToken?:never}|{jobId?:never;accountToken:string};
const completedAccountStages=['schedule_pending','exam_pending','failed','certificate_pending','mofa_finger_pending'];
export default function TakamolAccountForm({jobId,accountToken}:Props){
 const [language,setLanguage]=useState<'bn'|'en'>('bn');
 const t=(bn:string,en:string)=>language==='bn'?bn:en;
 const [job,setJob]=useState<Job|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[saved,setSaved]=useState(false),[login,setLogin]=useState(false);
 const [completedStage,setCompletedStage]=useState('schedule_pending');
 const [documents,setDocuments]=useState<Partial<Record<'passport'|'photo',string>>>({}),[documentsFailed,setDocumentsFailed]=useState(false);
 const documentUrls=useRef<string[]>([]);
 const loading=useRef<AbortController|null>(null);
 function clearDocuments(){for(const url of documentUrls.current)URL.revokeObjectURL(url);documentUrls.current=[];setDocuments({});}
 const [email,setEmail]=useState(''),[password,setPassword]=useState('');const writing=useRef(false);
 useEffect(()=>{const c=new AbortController();loading.current=c;const urls:string[]=[];
  void (async()=>{try{
   const r=await fetch(accountToken?'/api/takamol/account-link':`/api/takamol/accounts/${jobId}/context`,accountToken?{method:'POST',credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:accountToken}),signal:c.signal}:{credentials:'same-origin',cache:'no-store',signal:c.signal});
   if(!accountToken&&r.status===401){setLogin(true);throw Error();}const v=await r.json();
   if(accountToken&&r.ok&&v.status==='submitted'){if(!c.signal.aborted){setSaved(true);setCompletedStage('schedule_pending');setJob(null);setEmail('');setPassword('');clearDocuments();setError('');setLogin(false);c.abort();}return;}
   if(!r.ok||typeof v.id!=='string'||(!accountToken&&v.id!==jobId)||(accountToken&&(v.status!=='ready'||v.stage!=='account_pending'))||!Number.isSafeInteger(v.revision)||v.revision<1||typeof v.stage!=='string'||typeof v.name!=='string'||typeof v.passportNo!=='string')throw Error();
   if(c.signal.aborted)return;
   if(!accountToken&&completedAccountStages.includes(v.stage)){setSaved(true);setCompletedStage(v.stage);setJob(null);setEmail('');setPassword('');clearDocuments();setError('');setLogin(false);c.abort();return;}
   setJob(v);
   if(accountToken){
    await Promise.allSettled((['passport','photo'] as const).map(async kind=>{try{
     const file=await fetch(`/api/takamol/account-link/files/${kind}`,{method:'POST',credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:accountToken}),signal:c.signal});
     if(!file.ok||!/^image\/(jpeg|png|webp)(?:;|$)/.test(file.headers.get('content-type')||''))throw Error();
     const blob=await file.blob();if(!blob.size||blob.size>4*1024*1024)throw Error();if(c.signal.aborted)return;
     const url=URL.createObjectURL(blob);urls.push(url);documentUrls.current.push(url);setDocuments(old=>({...old,[kind]:url}));
    }catch{if(!c.signal.aborted)setDocumentsFailed(true);}}));
   }
  }catch{if(!c.signal.aborted)setError(accountToken?'link-unavailable':'তথ্য পাওয়া যায়নি। অনুমোদিত IT অ্যাকাউন্ট দিয়ে লগইন করে আবার খুলুন।');}})();
  return()=>{c.abort();for(const url of urls)URL.revokeObjectURL(url);documentUrls.current=documentUrls.current.filter(url=>!urls.includes(url));};
 },[jobId,accountToken]);
 async function submit(){
  if(writing.current||job?.stage!=='account_pending')return;writing.current=true;setBusy(true);setError('');
  try{const r=await fetch(accountToken?'/api/takamol/account-link/submit':`/api/takamol/accounts/${jobId}`,{method:'POST',credentials:accountToken?'omit':'same-origin',cache:'no-store',referrerPolicy:'no-referrer',headers:{'Content-Type':'application/json'},body:JSON.stringify({...(accountToken?{token:accountToken}:{}),revision:job.revision,email,password})});const v=await r.json();
   if(!r.ok||(accountToken?v.status!=='submitted':v.id!==jobId||v.revision!==job.revision+1||v.stage!=='schedule_pending'))throw Error();
   setPassword('');setEmail('');setSaved(true);setCompletedStage('schedule_pending');loading.current?.abort();clearDocuments();setJob(null);setLogin(false);
  }catch{setPassword('');setError('submit-unconfirmed');}
  finally{writing.current=false;setBusy(false);}
 }
 const submitted=saved;
 const canSubmit=job?.stage==='account_pending'&&!submitted;
 const scheduleCompleted=['exam_pending','certificate_pending','mofa_finger_pending'].includes(completedStage);
 return <main className={css.page} lang={language}><section className={css.dialog} data-step={submitted?'saved':'payment'} data-company="alislah">
 <header className={css.header}><span className={css.headerIcon}><Check size={16}/></span><div><h2>{t('তাকামুল অ্যাকাউন্ট','Takamol Account')}</h2><small>AL ISLAH INTERNATIONAL</small></div><div className={css.headerActions}><button type="button" className={css.languageButton} onClick={()=>setLanguage(language==='bn'?'en':'bn')}>{language==='bn'?'English':'বাংলা'}</button></div></header>
 <div className={css.body}>
 {submitted?<div role="status" aria-live="polite" className={css.completion}><ul className={css.completionList}>
 <li data-state="complete"><Check size={18} aria-hidden="true"/><span>{t('পেমেন্ট সম্পন্ন','Payment completed')}</span></li>
 <li data-state="complete"><Check size={18} aria-hidden="true"/><span>{t('অ্যাকাউন্ট তৈরি হয়েছে','Account created')}</span></li>
 <li data-state={scheduleCompleted?'complete':'pending'}>{scheduleCompleted?<Check size={18} aria-hidden="true"/>:<Clock3 size={18} aria-hidden="true"/>}<span>{scheduleCompleted?t('শিডিউল সম্পন্ন','Schedule completed'):completedStage==='failed'?t('নতুন শিডিউল বাকি','Reschedule pending'):t('শিডিউল বাকি','Schedule pending')}</span></li>
 </ul></div>:<>
 {error&&<p role="alert" className={css.error}>{error==='link-unavailable'?t('লিংকটি এখন ব্যবহার করা যাচ্ছে না। সঠিক বা নতুন লিংক নিয়ে আবার খুলুন।','This link is unavailable. Open the correct or a new link.'):error==='submit-unconfirmed'?t('জমা নিশ্চিত হয়নি। পেজ রিফ্রেশ করে বর্তমান অবস্থা দেখুন; প্রয়োজন হলে আবার জমা দিন।','Submission was not confirmed. Refresh to check the current status before retrying.'):error}</p>}
 {login&&<a href="/management/login">{t('IT অ্যাকাউন্টে লগইন করুন','Sign in with your IT account')}</a>}
 {job&&<><div className={css.sectionTitle}><strong>{job.name}</strong></div><p className={css.meta}>{job.passportNo} · AL ISLAH</p>
 <div className={css.paymentState}><span className={css.paymentStateIcon}><Check size={15}/></span><h3 className={css.state}>{canSubmit?t('পেমেন্ট সম্পন্ন · অ্যাকাউন্ট তৈরি বাকি','Payment Completed · Account Pending'):t('অ্যাকাউন্ট জমা দেওয়ার ধাপ এখন খোলা নেই','Account submission is not currently open')}</h3></div>
 <div className={css.docs}>{(['passport','photo'] as const).map(kind=>{const url=accountToken?documents[kind]:`/api/takamol/accounts/${jobId}/files/${kind}`;return <article key={kind}><strong>{kind==='passport'?t('পাসপোর্ট কপি','Passport Copy'):t('যাত্রীর ছবি','Passenger Photo')}</strong>{url?<><a className={css.imageLink} href={url} target="_blank" rel="noopener noreferrer"><img src={url} alt={kind==='passport'?t('পাসপোর্টের মূল পাতা','Passport biodata page'):t('যাত্রীর ছবি','Passenger photo')}/></a><a className={css.downloadButton} href={accountToken?url:url+'?download=1'} download={accountToken?kind:undefined}><Download size={16}/><span>{t('ডাউনলোড','Download')}</span></a></>:<div className={css.documentsUnavailable}>{documentsFailed?t('ছবি লোড হয়নি। আবার পেজ খুলুন।','Image unavailable. Reopen this page.'):t('ছবি আসছে…','Loading image…')}</div>}</article>})}</div>

 {canSubmit&&<form onSubmit={e=>{e.preventDefault();void submit();}} autoComplete="off"><div className={css.credentialRow}>
 <label className={css.field}><span className={css.credentialLabel}>{t('ইমেইল','Email')}<span className={css.requiredStar}>*</span></span><input type="email" autoComplete="off" autoCapitalize="none" spellCheck={false} required maxLength={254} value={email} disabled={busy||!canSubmit} onChange={e=>setEmail(e.target.value)}/></label>
 <label className={css.field}><span className={css.credentialLabel}>{t('পাসওয়ার্ড','Password')}<span className={css.requiredStar}>*</span></span><input type="text" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} data-lpignore="true" data-1p-ignore required maxLength={1024} value={password} disabled={busy||!canSubmit} onChange={e=>setPassword(e.target.value)}/></label>
 </div><div className={css.footer}><button className={`${css.button} ${css.primary}`} type="submit" disabled={busy||!canSubmit}>{busy?t('জমা হচ্ছে…','Submitting…'):t('সাবমিট করুন','Submit')}</button></div></form>}
 </>}
 </>}
 </div></section></main>;
}
