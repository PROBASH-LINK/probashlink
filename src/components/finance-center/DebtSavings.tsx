'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import ReadySavings from './ReadySavings';
import type {CompanyPreviewReader} from '@/lib/companies/preview-reader';
import css from './debt-savings.module.css';
type Summary={opening:number;openedOn:string;paid:number;remaining:number;saved:number;available:number};
type Payment={id:string;amount:number;paid_on:string;source:'savings'|'other';note:string};
const money=(n:number)=>new Intl.NumberFormat('bn-BD',{maximumFractionDigits:2}).format(n)+' ৳';
const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Dhaka',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const errors:Record<string,string>={EXCEEDS_DEBT:'বাকি দেনার চেয়ে বেশি পরিশোধ দেওয়া যাবে না।',INSUFFICIENT_SAVINGS:'সঞ্চয়ের অবশিষ্ট টাকা যথেষ্ট নয়। অন্য উৎস হলে সেটি নির্বাচন করুন।',FUTURE_DATE:'ভবিষ্যতের তারিখে পরিশোধ রেকর্ড করা যাবে না।',OWNER_REQUIRED:'এই হিসাব দেখার জন্য মালিকের লগইন প্রয়োজন।',INVALID_AMOUNT:'সঠিক টাকার পরিমাণ দিন।',INVALID_DATE:'সঠিক তারিখ দিন।',SIGN_IN_REQUIRED:'আবার লগইন করুন।',IDEMPOTENCY_CONFLICT:'এই অনুরোধটি আগেই অন্য তথ্য দিয়ে সেভ হয়েছে। রিফ্রেশ করে দেখুন।'};
export type DebtWorkspace={readOnly:true;companyName:string;load:(page:number)=>Promise<{configured:boolean;summary:Summary|null;payments:Payment[];count:number}>;reader:CompanyPreviewReader};
export default function DebtSavings({workspace}:{workspace?:DebtWorkspace}={}){
 const [configured,setConfigured]=useState(true);
 const [summary,setSummary]=useState<Summary|null>(null),[payments,setPayments]=useState<Payment[]>([]),[count,setCount]=useState(0),[page,setPage]=useState(0);
 const [loading,setLoading]=useState(true),[error,setError]=useState(''),[message,setMessage]=useState(''),[saving,setSaving]=useState(false);
 const [amount,setAmount]=useState(''),[paidOn,setPaidOn]=useState(today),[source,setSource]=useState<'savings'|'other'>('savings'),[note,setNote]=useState('');
 const requestKey=useRef<{payload:string;id:string}|null>(null);const inFlight=useRef(false);
 const load=useCallback(async()=>{setLoading(true);setError('');try{if(workspace){const data=await workspace.load(page);setConfigured(data.configured);setSummary(data.summary);setPayments(data.payments);setCount(data.count);return;}const r=await fetch(`/api/finance/debt?page=${page}`,{cache:'no-store'});const data=await r.json();if(!r.ok)throw new Error(data.error);setSummary(data.summary);setPayments(data.payments);setCount(data.count);}catch(e){setSummary(null);setError(errors[e instanceof Error?e.message:'']||'হিসাব লোড হয়নি। আবার চেষ্টা করুন; এটি শূন্য হিসাব নয়।');}finally{setLoading(false);}},[page,workspace]);
 useEffect(()=>{void load();},[load]);
 async function record(e:React.FormEvent){e.preventDefault();if(workspace?.readOnly)return;if(inFlight.current)return;inFlight.current=true;setSaving(true);setError('');setMessage('');
 const payload=JSON.stringify({amount,paidOn,source,note});if(requestKey.current?.payload!==payload)requestKey.current={payload,id:crypto.randomUUID()};
 try{const r=await fetch('/api/finance/debt',{method:'POST',headers:{'Content-Type':'application/json','Idempotency-Key':requestKey.current.id},body:payload});const data=await r.json();if(!r.ok)throw new Error(data.error);setAmount('');setNote('');requestKey.current=null;setMessage('পরিশোধের রেকর্ড সংরক্ষিত হয়েছে।');await load();}
 catch(e){setError(errors[e instanceof Error?e.message:'']||'সেভ নিশ্চিত হয়নি। একই তথ্য দিয়ে আবার চেষ্টা করলে ডুপ্লিকেট হবে না।');}
 finally{inFlight.current=false;setSaving(false);}}
 return <div>
  <section className={css.section} aria-labelledby="debt-title">
   <div className={css.heading}><div><h2 id="debt-title">সঞ্চয় ও দেনা</h2><p>{workspace?`${workspace.companyName} · সঞ্চয় ও দেনার সংরক্ষিত হিসাব।`:'প্রতি Ready পাসপোর্টে ৳২০,০০০ সঞ্চয়। সঞ্চয় করলেই দেনা কমে না; পরিশোধ রেকর্ড করলে কমবে।'}</p></div><button onClick={()=>void load()} disabled={loading}>রিফ্রেশ</button></div>
   {error&&<p role="alert" className={css.error}>{error}</p>}{message&&<p role="status" className={css.success}>{message}</p>}
   {loading&&!summary&&<p role="status">হিসাব লোড হচ্ছে…</p>}
   {summary&&<>
    <div className={css.stats}>{[['শুরুর বকেয়া',summary.opening],['মোট পরিশোধ',summary.paid],['বাকি দেনা',summary.remaining],['মোট সঞ্চয়',summary.saved],['সঞ্চয়ে অবশিষ্ট',summary.available]].map(([label,value])=><article key={String(label)}><span>{label}</span><strong>{money(Number(value))}</strong></article>)}</div>
    <p className={css.hint}>হিসাব শুরু: {summary.openedOn} · সঞ্চয় সব দেশের জমা মিলিয়ে। Staff commission ও Money return এই দেনার সঙ্গে মেশানো হয় না।</p>
    <div className={css.progress}><label htmlFor="debt-progress">দেনা পরিশোধের অগ্রগতি · {new Intl.NumberFormat('bn-BD',{maximumFractionDigits:1}).format(summary.opening>0?summary.paid/summary.opening*100:0)}%</label><progress id="debt-progress" max={summary.opening} value={summary.paid}/></div>
   </>}
   {workspace&&!loading&&!error&&!configured&&<p role="status" className={css.hint}>{workspace.companyName}: শুরুর বকেয়া ও তারিখ এখনও রেকর্ড করা নেই। তথ্য যাচাইয়ের জন্য Master-এর সঙ্গে মিলিয়ে নিন।</p>}
   {workspace?.readOnly&&<p role="status" className={css.hint}>শুধু দেখা যায় · এই কোম্পানিতে এখান থেকে সঞ্চয় জমা বা দেনা পরিশোধ রেকর্ড করা চালু নেই। শুরুর বকেয়া যোগ হলেও এই অনুমতি নিজে থেকে বদলাবে না।</p>}
   {!workspace?.readOnly&&<form onSubmit={record} className={css.form}><h3>পরিশোধের রেকর্ড যোগ করুন</h3><p className={css.hint}>ইতিমধ্যে দেওয়া টাকার রেকর্ড রাখুন। এখানে সেভ করলে ব্যাংক বা মোবাইল ব্যাংকিং থেকে টাকা পাঠানো হয় না।</p>
    <fieldset disabled={workspace?.readOnly||saving||!summary}><label>পরিশোধের তারিখ<input type="date" required max={today()} value={paidOn} onChange={e=>setPaidOn(e.target.value)}/></label><label>পরিমাণ (৳)<input type="number" min="0.01" step="0.01" max={summary?.remaining} required value={amount} onChange={e=>setAmount(e.target.value)}/></label><label>টাকার উৎস<select value={source} onChange={e=>setSource(e.target.value as 'savings'|'other')}><option value="savings">এই সঞ্চয় থেকে</option><option value="other">অন্য উৎস থেকে</option></select></label><label>বিবরণ / রেফারেন্স<input maxLength={500} value={note} onChange={e=>setNote(e.target.value)} placeholder="কাকে দিয়েছেন, রসিদ নম্বর ইত্যাদি"/></label><button type="submit">{saving?'সেভ হচ্ছে…':'পরিশোধ রেকর্ড করুন'}</button></fieldset>
   </form>}
   <h3>পরিশোধের ইতিহাস</h3>
   {summary&&payments.length===0&&<p className={css.hint}>এখনো কোনো পরিশোধের রেকর্ড নেই।</p>}
   {summary&&payments.length>0&&<div className={css.table}><table><thead><tr><th>তারিখ</th><th>পরিমাণ</th><th>উৎস</th><th>বিবরণ</th></tr></thead><tbody>{payments.map(p=><tr key={p.id}><td>{p.paid_on}</td><td>{money(Number(p.amount))}</td><td>{p.source==='savings'?'সঞ্চয়':'অন্য উৎস'}</td><td>{p.note||'—'}</td></tr>)}</tbody></table></div>}
   {count>50&&<div className={css.heading}><button disabled={page===0||loading} onClick={()=>setPage(p=>p-1)}>আগের</button><span>{page+1} / {Math.ceil(count/50)}</span><button disabled={(page+1)*50>=count||loading} onClick={()=>setPage(p=>p+1)}>পরের</button></div>}
  </section>
  <ReadySavings workspace={workspace?.reader} onDeposit={()=>void load()}/>
 </div>;
}
