import {useState,type FormEvent} from 'react';
import {financeKinds,type FinanceKind,type FinanceView} from '@/lib/medical/finance-types';
import {api,asMinor,taka} from './finance-ui';
import {kindLabel,workLabel,type Command} from './Statements';
import {readableDate} from '../partners/Dashboard';
import StatusTag from '@/components/medical-ui/StatusTag';
import finance from './finance.module.css';
import styles from '../partners/partners.module.css';

function Proposal({data,busy,command}:{data:FinanceView;busy:boolean;command:Command}) {
  const [kind,setKind]=useState<FinanceKind>('medical_expense');
  const [orderId,setOrder]=useState('');
  const [ref,setRef]=useState('');
  const [amount,setAmount]=useState('');
  const [reason,setReason]=useState('');
  const [error,setError]=useState('');
  const o=data.orders.find(row=>row.orderId===orderId)??data.orders[0];
  const payables=data.payables.filter(p=>p.orderId===o?.orderId&&p.state==='payable'&&p.amountMinor>0);
  const payable=payables.find(p=>p.reference===ref)??payables[0];
  const reference=kind==='refund'?o?.receipt?.receiptRef:kind==='settlement'?payable?.reference:ref.trim();
  function submit(e:FormEvent) {
    e.preventDefault();setError('');
    const amountMinor=kind==='settlement'?payable?.amountMinor:asMinor(amount);
    if(!o||!amountMinor||!reference||!reason){setError('অর্ডার, পরিমাণ, সমর্থনকারী রেফারেন্স ও কারণ পূরণ করুন।');return;}
    if(!['refund','settlement'].includes(kind)&&!/^DEMO-[A-Za-z0-9_-]{6,90}$/.test(reference)){setError('নমুনা রেফারেন্স DEMO- দিয়ে শুরু করে ৬ থেকে ৯০টি ইংরেজি অক্ষর, সংখ্যা, হাইফেন বা আন্ডারস্কোর দিন।');return;}
    const input={orderId:o.orderId,kind,amountMinor,reference,reason};
    command(async key=>{await api('finance',{action:'propose',input,idempotencyKey:key});setAmount('');setRef('');setReason('');},JSON.stringify(input),'প্রস্তাবটি স্বাধীন অনুমোদনের জন্য জমা হয়েছে।');
  }
  return <form onSubmit={submit} className={styles.card}><h2>নতুন নমুনা প্রস্তাব</h2><fieldset disabled={busy||!o}>
    <label>প্রস্তাবের অর্ডার<select value={o?.orderId??''} onChange={e=>{setOrder(e.target.value);setRef('');}}>{data.orders.map(r=><option key={r.orderId}>{r.orderId}</option>)}</select></label>
    <label>কার্যক্রম<select value={kind} onChange={e=>{setKind(e.target.value as FinanceKind);setRef('');setAmount('');setReason('');}}>{financeKinds.map(k=><option key={k} value={k}>{kindLabel[k]}</option>)}</select></label>
    {kind==='settlement'?<label>যোগ্য প্রাপ্যের রেফারেন্স<select value={payable?.reference??''} onChange={e=>setRef(e.target.value)}>
      {!payable&&<option>যোগ্য প্রাপ্য নেই</option>}{payables.map(p=><option key={p.reference}>{p.reference}</option>)}</select></label>:
      kind==='refund'?<p>সংশ্লিষ্ট রসিদ · <bdi>{reference??'এখনও ইস্যু হয়নি'}</bdi></p>:
        <label>নমুনা প্রমাণের রেফারেন্স<input autoComplete="off" value={ref} onChange={e=>setRef(e.target.value)} placeholder="DEMO-000001" required maxLength={95}/></label>}
    {kind==='settlement'?<p>প্রাপ্যের পরিমাণ · {payable?taka(payable.amountMinor):'—'}</p>:<label>পরিমাণ (টাকা)<input inputMode="decimal" required value={amount} onChange={e=>setAmount(e.target.value)}/></label>}
    <label>প্রস্তাবের কারণ<select required value={reason} onChange={e=>setReason(e.target.value)}><option value="">কারণ বাছুন</option><option value="verified_sandbox_evidence">নমুনা প্রমাণ মিলিয়ে দেখা হয়েছে</option></select></label>
    {kind==='adjustment'&&<p>ক্রেডিট সমন্বয় বকেয়া কমায়। নগদ অর্থ ফেরত দিতে রসিদের বিপরীতে ফেরত নির্বাচন করুন।</p>}
    {kind==='refund'&&<p>এই নমুনা ফেরত রসিদের সঙ্গে যুক্ত থাকবে। পোস্ট হলে একই পরিমাণ বিলও কমবে।</p>}
    {error&&<p role="alert" className={styles.error}>{error}</p>}
    <button className={styles.primary} type="submit" disabled={!reference}>প্রস্তাব জমা দিন</button>
  </fieldset></form>;
}
export default function Operations({data,busy,command}:{data:FinanceView;busy:boolean;command:Command}) {
  return <>{data.role==='maker'&&<Proposal {...{data,busy,command}}/>}
    <section className={styles.card}><h2>প্রস্তাব ও পোস্টিং</h2>{data.requests.length===0?<p>এই পরিসরে কোনো প্রস্তাব নেই।</p>:
      data.requests.map(r=><article className={styles.group+' '+finance.statement} key={r.id}>
        <h3>{kindLabel[r.kind]}</h3>
        <StatusTag tone={r.state==='posted'?'success':r.state==='rejected'?'danger':r.state==='approved'?'info':'warn'}>{workLabel[r.state]}</StatusTag>
        <p><strong>{taka(r.amountMinor)}</strong> · অর্ডার <bdi>{r.orderId}</bdi></p>
        <p>প্রস্তাব <bdi>{r.id}</bdi> · উৎস <bdi>{r.reference}</bdi></p>
        <p>কারণ · {r.reason==='verified_sandbox_evidence'?'নমুনা প্রমাণ মিলিয়ে দেখা হয়েছে':r.reason} · জমা {readableDate(r.createdAt)}</p>
        {r.reviewedAt&&<p>পর্যালোচনা {readableDate(r.reviewedAt)}</p>}{r.postingRef&&<p>পোস্টিং <bdi>{r.postingRef}</bdi> · {r.postedAt&&readableDate(r.postedAt)}</p>}
        <div className={styles.actions}>{(data.role==='checker'&&r.state==='proposed'?['approve','reject'] as const:data.role==='poster'&&r.state==='approved'?['post'] as const:[]).map(decision=>
          <button className={styles.secondary} key={decision} disabled={busy} onClick={()=>command(async key=>{await api('finance',{action:'decide',requestId:r.id,decision,idempotencyKey:key});},
            r.id+'/'+decision,'সিদ্ধান্ত নথিভুক্ত হয়েছে।')}>{decision==='approve'?'প্রস্তাব অনুমোদন করুন':decision==='reject'?'প্রস্তাব প্রত্যাখ্যান করুন':'অনুমোদিত প্রস্তাব পোস্ট করুন'}</button>)}</div>
      </article>)}</section></>;
}
