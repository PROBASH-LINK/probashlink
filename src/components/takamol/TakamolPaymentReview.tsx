'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import {Check,Clock3,FileText,RefreshCw,ShieldCheck,UserRound,Wallet,ArrowUpRight} from 'lucide-react';
import {useTheme} from '@/components/theme/ThemeProvider';
import {usePaymentLanguage} from '../medical-payments/usePaymentLanguage';
import masterTheme from '@/components/master-dashboard/master-control-center.module.css';
import s from '../medical-payments/medical-payments.module.css';
import TakamolPaymentEvidence from './TakamolPaymentEvidence';
type Payment={reference?:string|null;id:string;passportId:number;name:string;passportNo:string;staff:string|null;amountMinor:number;revision:number;proofId:string};
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9-]{36}$/i.test(v);
type Transport=typeof fetch;
const browserTransport:Transport=(url,init)=>fetch(url,init);
const messages={
 loadFailed:['তাকামুলের পেমেন্ট তালিকা পাওয়া যায়নি। আবার চেষ্টা করুন।','Could not load the Takamol payment list. Please try again.'],
 approvalUnconfirmed:['অনুমোদন নিশ্চিত হয়নি। রিফ্রেশ করে বর্তমান অবস্থা দেখুন; দ্বিতীয় পেমেন্ট তৈরি করবেন না।','Approval was not confirmed. Refresh to check the current status; do not create a second payment.'],
 approved:['পেমেন্ট অনুমোদিত হয়েছে। IT অ্যাকাউন্ট তৈরির ধাপ প্রস্তুত।','Payment approved. The IT account creation step is ready.'],
} as const;
export default function TakamolPaymentReview({transport=browserTransport}:{transport?:Transport}){
 const {theme}=useTheme();
 const {language,t}=usePaymentLanguage();
 const money=(p:Payment)=>'৳ '+(p.amountMinor/100).toLocaleString(language==='bn'?'bn-BD':'en-GB');
 const [rows,setRows]=useState<Payment[]>([]),[cursor,setCursor]=useState<string|null>(null),[selected,setSelected]=useState<Payment|null>(null),[verified,setVerified]=useState(false),[busy,setBusy]=useState(true),[error,setError]=useState<'loadFailed'|'approvalUnconfirmed'|null>(null),[notice,setNotice]=useState<'approved'|null>(null);
 const active=useRef(false),controller=useRef<AbortController|null>(null);
 const load=useCallback(async(after:string|null=null)=>{if(active.current)return;controller.current?.abort();const c=new AbortController();controller.current=c;
 try{const r=await transport('/api/takamol/payments'+(after?'?after='+encodeURIComponent(after):''),{credentials:'same-origin',cache:'no-store',signal:c.signal}),v=await r.json();
 if(!r.ok||!Array.isArray(v.payments)||v.payments.some((p:Payment)=>!uuid(p.id)||!uuid(p.proofId)||p.amountMinor!==2500000||!Number.isSafeInteger(p.revision)||typeof p.name!=='string'||typeof p.passportNo!=='string')||(v.nextCursor!==null&&!uuid(v.nextCursor)))throw Error();
 if(c.signal.aborted)return;
 setError(null);setRows(old=>after?[...new Map([...old,...v.payments].map(p=>[p.id,p])).values()]:v.payments);setCursor(v.nextCursor);setSelected(null);setVerified(false);
 }catch{if(!c.signal.aborted)setError('loadFailed');}finally{if(controller.current===c&&!c.signal.aborted)setBusy(false);}},[transport]);
 // Initial loading is state-initialized; load updates state only after the network result.
 // eslint-disable-next-line react-hooks/set-state-in-effect -- Synchronize the pending-payment queue with the remote API.
 useEffect(()=>{void load();return()=>controller.current?.abort();},[load]);
 async function approve(){if(active.current||!selected||!verified)return;active.current=true;setBusy(true);setError(null);setNotice(null);
 try{const r=await transport('/api/takamol/jobs/'+selected.id,{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'payment_approved',revision:selected.revision})}),v=await r.json();
 if(!r.ok||v.id!==selected.id||v.revision!==selected.revision+1||v.stage!=='account_pending')throw Error();
 setNotice('approved');active.current=false;await load();
 }catch{setError('approvalUnconfirmed');}finally{active.current=false;setBusy(false);}}
 const proofUrl=selected?'/api/takamol/payments/'+selected.id+'/proof':null;
 return <main className={`${masterTheme.shell} ${s.workspace}`} data-theme={theme} lang={language}>
 <header className={s.header}>
 <div className={s.heading}><div><h1><ShieldCheck size={22}/>{t('তাকামুল পেমেন্ট যাচাই','Takamol payment verification')}</h1><p>{t('ব্যাংকের জমা ও প্রমাণ মিলিয়ে নিশ্চিত করুন।','Verify the bank credit and payment evidence.')}</p></div></div>
 <div className={s.toolbar}><label><span>{t('অবস্থা','Status')}</span><select value="pending" aria-label={t('পেমেন্টের অবস্থা','Payment status')} disabled><option value="pending">{t('যাচাইয়ের অপেক্ষায়','Awaiting verification')}</option></select></label><button className={s.button} type="button" disabled={busy} onClick={()=>{setBusy(true);setError(null);void load();}}><RefreshCw size={15} className={busy?s.spinner:undefined}/>{t('হালনাগাদ','Refresh')}</button></div>
 </header>
 {error&&<p className={s.error} role="alert">{t(messages[error][0],messages[error][1])}</p>}{notice&&<p className={s.notice} role="status">{t(messages[notice][0],messages[notice][1])}</p>}
 <div className={s.layout}>
 <section className={s.queue} aria-label={t('পেমেন্টের তালিকা','Payment queue')} aria-busy={busy}>
 <div className={s.queueHead}><h2>{t('পেমেন্টের তালিকা','Payments')}</h2><span className={s.count} role="status">{busy?t('তথ্য আনা হচ্ছে…','Loading…'):rows.length.toLocaleString(language==='bn'?'bn-BD':'en-GB')+' '+t('টি রেকর্ড দেখানো হচ্ছে','records shown')}</span></div>
 {!busy&&!rows.length&&<p className={s.empty}>{t('যাচাইয়ের অপেক্ষায় কোনো তাকামুল পেমেন্ট নেই।','No Takamol payments are awaiting verification.')}</p>}
 <ul className={s.queueList}>{rows.map(p=><li key={p.id}><button type="button" className={s.paymentRow} aria-pressed={selected?.id===p.id} disabled={busy} onClick={()=>{setSelected(p);setVerified(false);setError(null);}}><span><strong>{p.name}</strong><small>{p.passportNo} · AL ISLAH INTERNATIONAL</small>{p.staff&&<small>{t('দায়িত্বপ্রাপ্ত স্টাফ: ','Assigned staff: ')}{p.staff}</small>}</span><span className={s.rowAmount}>{money(p)}<small data-state="pending">{t('যাচাইয়ের অপেক্ষায়','Awaiting verification')}</small></span></button></li>)}</ul>
 {cursor&&<button type="button" className={`${s.button} ${s.more}`} disabled={busy} onClick={()=>{setBusy(true);setError(null);void load(cursor);}}>{t('আরও দেখুন','Load more')}</button>}
 </section>
 <section className={s.detail} aria-label={t('পেমেন্ট যাচাইয়ের তথ্য','Payment verification details')}>
 {!selected?<div className={s.empty}><Clock3 size={26}/><p>{t('যাচাই করতে একটি পেমেন্ট নির্বাচন করুন।','Select a payment to review.')}</p></div>:<>
 <div className={s.detailHead}><div className={s.passengerHead}><span className={s.passengerAvatar}><UserRound size={23}/></span><div><h2>{selected.name}</h2><p>{selected.passportNo} · AL ISLAH INTERNATIONAL</p></div></div><span className={s.status} data-state="pending">{t('যাচাইয়ের অপেক্ষায়','Awaiting verification')}</span></div>
 <div className={s.reviewBody}><dl className={s.metadata}>
 <div className={s.amountSummary}><dt><Wallet size={15}/>{t('তাকামুল ফি','Takamol fee')}</dt><dd>{money(selected)}</dd></div>
 <div><dt>{t('ট্রানজেকশন আইডি / রেফারেন্স','Transaction ID / Reference')}</dt><dd>{selected.reference||'—'}</dd></div>
 <div className={s.actorField}><dt>{t('দায়িত্বপ্রাপ্ত স্টাফ','Assigned staff')}</dt><dd><UserRound size={15}/>{selected.staff||t('নাম পাওয়া যায়নি','Name unavailable')}</dd></div>
 </dl>
 <div className={s.proof}><div className={s.proofHead}><strong><FileText size={16}/>{t('পেমেন্টের প্রমাণ','Payment evidence')}</strong><a href={proofUrl!} target="_blank" rel="noopener noreferrer">{t('প্রমাণ বড় করে দেখুন','Open full evidence')}<ArrowUpRight size={13}/></a></div><TakamolPaymentEvidence key={`${selected.id}:${selected.proofId}`} source={proofUrl!} language={language} transport={transport}/></div></div>
 <div className={s.verification}><label><input type="checkbox" checked={verified} disabled={busy} onChange={e=>setVerified(e.target.checked)}/><span>{t('ব্যাংকের হিসাবে এই অঙ্কের জমা ও ট্রানজেকশন রেফারেন্স মিলিয়ে যাচাই করেছি।','I have verified this amount and transaction reference against the bank credit.')}</span></label><button type="button" className={`${s.button} ${s.primary}`} disabled={busy||!verified} onClick={()=>void approve()}><Check size={16}/>{busy?t('নিশ্চিত করা হচ্ছে…','Confirming…'):t('পেমেন্ট সম্পূর্ণ করুন','Payment Complete')}</button></div>
 </>}
 </section></div></main>;
}
