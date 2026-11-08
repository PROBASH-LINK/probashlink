'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import s from './connected-workflow.module.css';
import reminder from './TakamolPaymentReminder.module.css';
import modal from '@/components/workflow/workflow-dialog.module.css';
import {workflowStatusTone} from './workflow-status-colors';
type Row={id:number;passportId:number;name:string;passportNo:string;staff:string|null;status:string};
type Job={id:string;passportId:number;stage:string;revision:number;resultDue:boolean;examDate:string|null};
const labels:Record<string,[string,string]>={payment_pending:['পেমেন্ট বাকি','Payment pending'],verification_pending:['পেমেন্ট যাচাই বাকি','Payment verification pending'],account_pending:['অ্যাকাউন্ট তৈরি বাকি','Account pending'],schedule_pending:['শিডিউল বাকি','Schedule pending'],exam_pending:['পরীক্ষার ফল বাকি','Result pending'],failed:['ফেল — নতুন শিডিউল বাকি','Failed — reschedule'],certificate_pending:['পাস — সার্টিফিকেট বাকি','Passed — certificate pending'],mofa_finger_pending:['MOFA ও Finger বাকি','MOFA & Finger pending']};
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
export default function TakamolWorkflowRow({row,language,send,refreshToken=0}:{row:Row;refreshToken?:number;language:'bn'|'en';send:typeof fetch}){
 const bn=language==='bn',t=(a:string,b:string)=>bn?a:b;
 const [job,setJob]=useState<Job|null>(null),[loaded,setLoaded]=useState(false),[master,setMaster]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [reminderNotice,setReminderNotice]=useState<'queued'|'existing'|'preview'|null>(null),[reminderBusy,setReminderBusy]=useState(false),[reminderRetryAfter,setReminderRetryAfter]=useState(0);
 const reminderRequest=useRef<{jobId:string;requestId:string}|null>(null);
 const [mode,setMode]=useState<'schedule'|'certificate'|'result'>('schedule'),[date,setDate]=useState(''),[result,setResult]=useState(''),[file,setFile]=useState<File|null>(null);
 const tr=useRef<HTMLTableRowElement>(null),dialog=useRef<HTMLDialogElement>(null),formRef=useRef<HTMLFormElement>(null),active=useRef(false),controller=useRef<AbortController|null>(null),uploadId=useRef<string|null>(null);
 const load=useCallback(async()=>{
  controller.current?.abort();const c=new AbortController();controller.current=c;
  try{const r=await send(`/api/takamol/jobs?passportId=${row.passportId}`,{credentials:'same-origin',cache:'no-store',signal:c.signal});const v=await r.json();
   if(!r.ok||typeof v.canEdit!=='boolean'||(v.job!==null&&(!uuid(v.job?.id)||v.job.passportId!==row.passportId||!Object.hasOwn(labels,v.job.stage)||!Number.isSafeInteger(v.job.revision)||v.job.revision<1)))throw Error();
   if(!c.signal.aborted){setJob(v.job);setMaster(v.canEdit);setLoaded(true);setError('');}
  }catch{if(!c.signal.aborted)setError(language==='bn'?'তথ্য পাওয়া যায়নি। আবার চেষ্টা করুন।':'Could not load the record. Please retry.');}
 },[row.passportId,send,language]);
 useEffect(()=>{
  const node=tr.current;if(!node)return;
  const observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){observer.disconnect();void load();}},{rootMargin:'150px'});observer.observe(node);
  return()=>{observer.disconnect();controller.current?.abort();};
 },[load,refreshToken]);
 useEffect(()=>{if(reminderRetryAfter<1)return;const timer=setTimeout(()=>setReminderRetryAfter(seconds=>Math.max(0,seconds-1)),1000);return()=>clearTimeout(timer);},[reminderRetryAfter]);
 function open(next:typeof mode){formRef.current?.reset();setMode(next);setDate('');setResult('');setFile(null);uploadId.current=null;setError('');dialog.current?.showModal();}
 async function save(){
  if(active.current||!master||!job)return;active.current=true;setBusy(true);setError('');
  try{
   let documentId:string|undefined;
   if(mode!=='result'){
    if(!file||file.type!=='application/pdf'||file.size>10*1024*1024)throw Error('FILE');
    uploadId.current??=crypto.randomUUID();const body=new FormData();body.set('kind',mode);body.set('revision',String(job.revision));body.set('requestId',uploadId.current);body.set('file',file);
    const r=await send(`/api/takamol/jobs/${job.id}/documents`,{method:'POST',credentials:'same-origin',body});const v=await r.json();if(!r.ok||!uuid(v.id)||v.jobId!==job.id||v.kind!==mode)throw Error();documentId=v.id;
   }
   const body=mode==='result'?{action:'result_saved',revision:job.revision,result}:{action:mode==='schedule'?'schedule_uploaded':'certificate_uploaded',revision:job.revision,documentId,...(mode==='schedule'?{examDate:date}:{})};
   const r=await send(`/api/takamol/jobs/${job.id}`,{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});const saved=await r.json();if(!r.ok||saved.id!==job.id||saved.revision!==job.revision+1)throw Error();
   dialog.current?.close();await load();
   if(mode==='certificate')window.dispatchEvent(new Event('probashlink:takamol-workflow-updated'));
  }catch{setError(t('সেভ নিশ্চিত হয়নি। বন্ধ করে তথ্য রিফ্রেশ করে দেখুন।','Save was not confirmed. Close and refresh the record before retrying.'));}
  finally{active.current=false;setBusy(false);}
 }
 async function payNow(){
  if(active.current)return;active.current=true;setBusy(true);setError('');
  try{
   let id=job?.id;
   if(!id){const r=await send('/api/takamol/jobs',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({passportId:row.passportId})});const v=await r.json();if(!r.ok||!uuid(v.id))throw Error();id=v.id;}
   const r=await send(`/api/takamol/jobs/${id}/payment-link`,{method:'POST',credentials:'same-origin'});const v=await r.json();
   if(!r.ok||typeof v.url!=='string'||!/^\/takamol-pay\/[a-f0-9]{64}$/.test(v.url))throw Error();
   window.location.assign(v.url);
  }catch{await load();setError(t('পেমেন্ট লিংক পাওয়া যায়নি। তথ্য রিফ্রেশ করে দেখুন।','Payment link unavailable. Refresh the record.'));}
  finally{active.current=false;setBusy(false);}
 }
 async function notifyPayment(){
  if(active.current||!loaded||!master||!job||job.stage!=='payment_pending'||reminderRetryAfter>0)return;
  active.current=true;setBusy(true);setReminderBusy(true);setError('');setReminderNotice(null);
  if(reminderRequest.current?.jobId!==job.id)reminderRequest.current={jobId:job.id,requestId:crypto.randomUUID()};
  const request=reminderRequest.current;
  try{
   const response=await send(`/api/takamol/jobs/${job.id}/payment-reminder`,{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({revision:job.revision,requestId:request.requestId})});
   const value=await response.json();
   if(!response.ok){
    if(value.error==='LOCAL_DEMO_NO_SEND'){setReminderNotice('preview');reminderRequest.current=null;return;}
    if(value.error==='TAKAMOL_REMINDER_COOLDOWN'&&Number.isSafeInteger(value.retryAfterSeconds)&&value.retryAfterSeconds>0&&value.retryAfterSeconds<=60){setReminderRetryAfter(value.retryAfterSeconds);setError(t('একটু অপেক্ষা করে আবার নোটিফাই করুন।','Please wait before requesting another reminder.'));return;}
    if(value.error==='TAKAMOL_CHANGED'){reminderRequest.current=null;await load();setError(t('তথ্য বদলেছে। বর্তমান অবস্থা দেখে আবার চেষ্টা করুন।','The record changed. Check its current status before retrying.'));return;}
    if(value.error==='TAKAMOL_REMINDER_RECIPIENTS_UNAVAILABLE'){setError(t('যাত্রীর WhatsApp এবং দায়িত্বপ্রাপ্ত স্টাফের নম্বর যাচাই করুন।','Check the passenger WhatsApp number and the assigned staff number.'));return;}
    if(value.error==='TAKAMOL_REMINDER_NOT_READY'){setError(t('পেমেন্ট রিমাইন্ডার এখনো প্রস্তুত নয়। কোনো অনুরোধ নেওয়া হয়নি।','Payment reminders are not ready. The request was not accepted.'));return;}
    throw Error();
   }
   if(value.jobId!==job.id||value.passportId!==row.passportId||value.requestId!==request.requestId||!['queued','existing'].includes(value.state)||!Number.isSafeInteger(value.round)||value.round<1||![1,2].includes(value.recipientCount)||value.cooldownSeconds!==60||!Number.isSafeInteger(value.retryAfterSeconds)||value.retryAfterSeconds<0||value.retryAfterSeconds>60)throw Error();
   setReminderNotice(value.state);setReminderRetryAfter(value.retryAfterSeconds);reminderRequest.current=null;
  }catch{setError(t('অনুরোধ নিশ্চিত হয়নি। আবার চেষ্টা করলে একই অনুরোধ যাচাই হবে।','The request was not confirmed. Retry will check the same request.'));}
  finally{active.current=false;setBusy(false);setReminderBusy(false);}
 }
 const status=job?(job.resultDue?t('রেজাল্ট আপডেট করুন','Update result'):labels[job.stage][bn?0:1]):row.status;
 const examDateValue=job?.examDate;
 const examDate=typeof examDateValue==='string'&&/^(?!0000)\d{4}-\d{2}-\d{2}$/.test(examDateValue)?new Date(`${examDateValue}T00:00:00Z`):null;
 const validExamDate=examDate&&!Number.isNaN(examDate.getTime())&&examDate.toISOString().slice(0,10)===examDateValue?examDate:null;
 const examDateLabel=validExamDate?.toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'2-digit',timeZone:'Asia/Dhaka'})??null;
 const examDateFullLabel=validExamDate?.toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric',timeZone:'Asia/Dhaka'})??undefined;
 const statusBadge=<span className={job?.resultDue?s.takamolAlert:`${s.status} ${s.workflowStatus}`} data-stage={job?.stage} data-tone={workflowStatusTone(job?.stage??row.status)}>{status}</span>;
 return <tr ref={tr} className={s.takamolRow}>
  <td data-label={t('যাত্রীর নাম','Passenger name')}><strong>{row.name}</strong></td><td data-label={t('পাসপোর্ট নম্বর','Passport number')}>{row.passportNo}</td><td data-label={t('স্টাফ','Staff')}>{row.staff||'—'}</td>
  <td data-label={t('অবস্থা','Status')}>{examDateLabel?<span className={s.takamolStatusWithDate}>{statusBadge}<small className={s.takamolExamDate}>Exam: <time dateTime={examDateValue!} title={examDateFullLabel} aria-label={`Exam date: ${examDateFullLabel}`}>{examDateLabel}</time></small></span>:statusBadge}</td>
  <td data-label={t('কাজ','Action')}><div className={s.takamolActions}>
   {loaded&&((!job&&row.status==='Pending')||job?.stage==='payment_pending')&&<button type="button" disabled={busy} onClick={()=>void payNow()}>{t('পেমেন্ট করুন','Pay now')}</button>}
   {loaded&&master&&job?.stage==='payment_pending'&&<button type="button" disabled={busy||reminderRetryAfter>0} onClick={()=>void notifyPayment()} title={reminderRetryAfter>0?t(`আবার অনুরোধ করতে ${reminderRetryAfter.toLocaleString('bn-BD')} সেকেন্ড অপেক্ষা করুন।`,`Wait ${reminderRetryAfter} seconds before another request.`):t('যাত্রী ও দায়িত্বপ্রাপ্ত স্টাফকে পেমেন্ট রিমাইন্ডার','Payment reminder for passenger and assigned staff')}>{reminderBusy?t('অনুরোধ হচ্ছে…','Requesting…'):t('নোটিফাই','Notify')}</button>}
   {loaded&&master&&job&&<>
    {['schedule_pending','failed','exam_pending','certificate_pending'].includes(job.stage)&&<><button type="button" disabled={busy} data-takamol-login={job.id} onClick={()=>{if(document.documentElement.dataset.takamolExtension!=='ready')setError(t('Login ব্যবহারের জন্য আপডেট করা Chrome extension চালু করুন।','Enable the updated Chrome extension to use Login.'));}}>Login</button><span data-takamol-login-status role="status"/></>}
    {['schedule_pending','failed'].includes(job.stage)&&<button type="button" disabled={busy} onClick={()=>open('schedule')}>{t('শিডিউল আপলোড','Schedule upload')}</button>}
    {job.stage==='exam_pending'&&<button type="button" disabled={busy} onClick={()=>open('result')}>{t('রেজাল্ট আপডেট','Update result')}</button>}
    {job.stage==='certificate_pending'&&<button type="button" disabled={busy} onClick={()=>open('certificate')}>{t('সার্টিফিকেট আপলোড','Certificate upload')}</button>}
   </>}
  </div>{reminderNotice&&<span className={reminder.notice} role="status">{reminderNotice==='preview'?t('স্থানীয় প্রিভিউ — কোনো WhatsApp পাঠানো হয়নি।','Local preview — no WhatsApp message was sent.'):reminderNotice==='existing'?t('এই অনুরোধটি আগেই নেওয়া হয়েছে; নতুন করে তৈরি হয়নি।','This request was already accepted; no new reminder was created.'):t('যাত্রী ও স্টাফের রিমাইন্ডার পাঠানোর অপেক্ষায় আছে।','Passenger and staff reminders are queued for sending.')}</span>}{error&&<span className={s.takamolError} role="alert">{error}</span>}
  <dialog ref={dialog} className={modal.dialog} onCancel={e=>{if(busy)e.preventDefault();}} aria-label={mode==='result'?t('রেজাল্ট আপডেট','Update result'):mode==='schedule'?t('শিডিউল আপলোড','Schedule upload'):t('সার্টিফিকেট আপলোড','Certificate upload')}>
   <form ref={formRef} onSubmit={e=>{e.preventDefault();void save();}}>
    <header className={modal.header}><h2>{mode==='result'?t('রেজাল্ট আপডেট','Update result'):mode==='schedule'?t('শিডিউল আপলোড','Schedule upload'):t('সার্টিফিকেট আপলোড','Certificate upload')}</h2><button type="button" className={modal.close} aria-label={t('ফর্ম বন্ধ করুন','Close form')} disabled={busy} onClick={()=>dialog.current?.close()}>×</button></header>
    <div className={modal.body}>
    <div className={modal.identity}><strong>{row.name}</strong><p className={modal.passport}><span>PP NO</span><b>{row.passportNo}</b></p></div>
    {mode==='schedule'&&<label className={modal.dateField}><span className={modal.fieldTitle}><span aria-hidden="true" className={modal.calendarIcon}>▦</span>{t('পরীক্ষার তারিখ','Exam date')}</span><input type="date" required value={date} disabled={busy} onChange={e=>setDate(e.target.value)}/></label>}
    {mode==='result'?<label>{t('ফলাফল','Result')}<select required value={result} disabled={busy} onChange={e=>setResult(e.target.value)}><option value="">{t('নির্বাচন করুন','Select')}</option><option value="pass">{t('পাস','Pass')}</option><option value="fail">{t('ফেল','Fail')}</option></select></label>:<label>PDF<input type="file" accept="application/pdf,.pdf" required disabled={busy} key={mode} onChange={e=>{setFile(e.target.files?.[0]??null);uploadId.current=null;}}/></label>}
    {error&&<p role="alert" className={modal.error}>{error}</p>}</div><footer className={modal.footer}><button type="button" disabled={busy} onClick={()=>dialog.current?.close()}>{t('বন্ধ করুন','Close')}</button><button type="submit" disabled={busy}>{busy?t('সেভ হচ্ছে…','Saving…'):t('সেভ করুন','Save')}</button></footer>
   </form>
  </dialog></td>
 </tr>;
}
