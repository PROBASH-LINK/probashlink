import {useState,type FormEvent} from 'react';
import {financeKinds,type FinanceKind,type FinanceView} from '@/lib/medical/finance-types';
import {api,asMinor,financeDate,taka} from './finance-ui';
import {useMedicalPreferences} from '@/components/medical-ui/MedicalPreferences';
import {kindLabel,workLabel,type Command} from './Statements';
import StatusTag from '@/components/medical-ui/StatusTag';
import finance from './finance.module.css';
import styles from '../partners/partners.module.css';

function Proposal({data,busy,command}:{data:FinanceView;busy:boolean;command:Command}) {
  const {t,lang}=useMedicalPreferences();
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
    if(!o||!amountMinor||!reference||!reason){setError(t('Complete the order, amount, supporting reference and reason.','অর্ডার, পরিমাণ, সমর্থনকারী রেফারেন্স ও কারণ পূরণ করুন।'));return;}
    if(!['refund','settlement'].includes(kind)&&!/^DEMO-[A-Za-z0-9_-]{6,90}$/.test(reference)){setError(t('Sample references must start with DEMO- followed by 6 to 90 English letters, digits, hyphens or underscores.','নমুনা রেফারেন্স DEMO- দিয়ে শুরু করে ৬ থেকে ৯০টি ইংরেজি অক্ষর, সংখ্যা, হাইফেন বা আন্ডারস্কোর দিন।'));return;}
    const input={orderId:o.orderId,kind,amountMinor,reference,reason};
    command(async key=>{await api('finance',{action:'propose',input,idempotencyKey:key});setAmount('');setRef('');setReason('');},JSON.stringify(input),t('The proposal has been submitted for independent approval.','প্রস্তাবটি স্বাধীন অনুমোদনের জন্য জমা হয়েছে।'));
  }
  return <form onSubmit={submit} className={styles.card}><h2>{t('New sample proposal','নতুন নমুনা প্রস্তাব')}</h2><fieldset disabled={busy||!o}>
    <label>{t('Order for the proposal','প্রস্তাবের অর্ডার')}<select value={o?.orderId??''} onChange={e=>{setOrder(e.target.value);setRef('');}}>{data.orders.map(r=><option key={r.orderId}>{r.orderId}</option>)}</select></label>
    <label>{t('Action','কার্যক্রম')}<select value={kind} onChange={e=>{setKind(e.target.value as FinanceKind);setRef('');setAmount('');setReason('');}}>{financeKinds.map(k=><option key={k} value={k}>{t(kindLabel[k][0],kindLabel[k][1])}</option>)}</select></label>
    {kind==='settlement'?<label>{t('Eligible payable reference','যোগ্য প্রাপ্যের রেফারেন্স')}<select value={payable?.reference??''} onChange={e=>setRef(e.target.value)}>
      {!payable&&<option>{t('No eligible payable','যোগ্য প্রাপ্য নেই')}</option>}{payables.map(p=><option key={p.reference}>{p.reference}</option>)}</select></label>:
      kind==='refund'?<p>{t('Related receipt ·','সংশ্লিষ্ট রসিদ ·')} <bdi>{reference??t('Not issued yet','এখনও ইস্যু হয়নি')}</bdi></p>:
        <label>{t('Sample evidence reference','নমুনা প্রমাণের রেফারেন্স')}<input autoComplete="off" value={ref} onChange={e=>setRef(e.target.value)} placeholder="DEMO-000001" required maxLength={95}/></label>}
    {kind==='settlement'?<p>{t('Payable amount ·','প্রাপ্যের পরিমাণ ·')} {payable?taka(payable.amountMinor,lang):'—'}</p>:<label>{t('Amount (BDT)','পরিমাণ (টাকা)')}<input inputMode="decimal" required value={amount} onChange={e=>setAmount(e.target.value)}/></label>}
    <label>{t('Reason for proposal','প্রস্তাবের কারণ')}<select required value={reason} onChange={e=>setReason(e.target.value)}><option value="">{t('Choose a reason','কারণ বাছুন')}</option><option value="verified_sandbox_evidence">{t('Sample evidence verified','নমুনা প্রমাণ মিলিয়ে দেখা হয়েছে')}</option></select></label>
    {kind==='adjustment'&&<p>{t('A credit adjustment reduces the outstanding balance. To return cash, choose Refund against receipt.','ক্রেডিট সমন্বয় বকেয়া কমায়। নগদ অর্থ ফেরত দিতে রসিদের বিপরীতে ফেরত নির্বাচন করুন।')}</p>}
    {kind==='refund'&&<p>{t('This sample refund will be linked to the receipt. Once posted, the billed amount will also reduce by the same amount.','এই নমুনা ফেরত রসিদের সঙ্গে যুক্ত থাকবে। পোস্ট হলে একই পরিমাণ বিলও কমবে।')}</p>}
    {error&&<p role="alert" className={styles.error}>{error}</p>}
    <button className={styles.primary} type="submit" disabled={!reference}>{t('Submit proposal','প্রস্তাব জমা দিন')}</button>
  </fieldset></form>;
}
export default function Operations({data,busy,command}:{data:FinanceView;busy:boolean;command:Command}) {
  const {t,lang}=useMedicalPreferences();
  const label=(pair:readonly [string,string])=>t(pair[0],pair[1]);
  return <>{data.role==='maker'&&<Proposal {...{data,busy,command}}/>}
    <section className={styles.card}><h2>{t('Proposals and posting','প্রস্তাব ও পোস্টিং')}</h2>{data.requests.length===0?<p>{t('No proposals in this scope.','এই পরিসরে কোনো প্রস্তাব নেই।')}</p>:
      data.requests.map(r=><article className={styles.group+' '+finance.statement} key={r.id}>
        <h3>{label(kindLabel[r.kind])}</h3>
        <StatusTag tone={r.state==='posted'?'success':r.state==='rejected'?'danger':r.state==='approved'?'info':'warn'}>{label(workLabel[r.state])}</StatusTag>
        <p><strong>{taka(r.amountMinor,lang)}</strong> {t('· order','· অর্ডার')} <bdi>{r.orderId}</bdi></p>
        <p>{t('Proposal','প্রস্তাব')} <bdi>{r.id}</bdi> {t('· source','· উৎস')} <bdi>{r.reference}</bdi></p>
        <p>{t('Reason ·','কারণ ·')} {r.reason==='verified_sandbox_evidence'?t('Sample evidence verified','নমুনা প্রমাণ মিলিয়ে দেখা হয়েছে'):r.reason} {t('· submitted','· জমা')} {financeDate(r.createdAt,lang)}</p>
        {r.reviewedAt&&<p>{t('Reviewed','পর্যালোচনা')} {financeDate(r.reviewedAt,lang)}</p>}{r.postingRef&&<p>{t('Posting','পোস্টিং')} <bdi>{r.postingRef}</bdi> · {r.postedAt&&financeDate(r.postedAt,lang)}</p>}
        <div className={styles.actions}>{(data.role==='checker'&&r.state==='proposed'?['approve','reject'] as const:data.role==='poster'&&r.state==='approved'?['post'] as const:[]).map(decision=>
          <button className={styles.secondary} key={decision} disabled={busy} onClick={()=>command(async key=>{await api('finance',{action:'decide',requestId:r.id,decision,idempotencyKey:key});},
            r.id+'/'+decision,t('Decision recorded.','সিদ্ধান্ত নথিভুক্ত হয়েছে।'))}>{decision==='approve'?t('Approve proposal','প্রস্তাব অনুমোদন করুন'):decision==='reject'?t('Reject proposal','প্রস্তাব প্রত্যাখ্যান করুন'):t('Post approved proposal','অনুমোদিত প্রস্তাব পোস্ট করুন')}</button>)}</div>
      </article>)}</section></>;
}
