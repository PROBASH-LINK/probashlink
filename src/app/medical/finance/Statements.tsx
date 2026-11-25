import {useState} from 'react';
import type {FinanceOrder,FinanceView,PaymentIntent} from '@/lib/medical/finance-types';
import {readableDate} from '../partners/Dashboard';
import StatusTag from '@/components/medical-ui/StatusTag';
import {api,taka} from './finance-ui';
import styles from '../partners/partners.module.css';
import printStyles from './finance.module.css';

export type Command=(action:(key:string)=>Promise<void>,signature:string,message:string)=>void;
export const kindLabel={medical_expense:'মেডিকেল ব্যয়',appointment_expense:'অ্যাপয়েন্টমেন্ট ব্যয়',settlement:'পার্টনারের পাওনা নিষ্পত্তি',refund:'রসিদের বিপরীতে ফেরত',adjustment:'বকেয়ার ক্রেডিট সমন্বয়'};
export const workLabel={proposed:'অনুমোদনের অপেক্ষায়',approved:'অনুমোদিত, পোস্টিং বাকি',rejected:'প্রত্যাখ্যাত',posted:'হিসাবে লিপিবদ্ধ'};
const payableLabel={payable:'নিষ্পত্তির জন্য যোগ্য',on_hold:'পর্যালোচনায় স্থগিত',settled:'নমুনা নিষ্পত্তি লিপিবদ্ধ',no_fee:'প্রযোজ্য ফি শূন্য'};
const auditLabels:Record<string,string>={payment_intent_opened:'পেমেন্ট অনুরোধ খোলা হয়েছে',payment_verified:'পেমেন্ট যাচাই হয়েছে',receipt_issued:'রসিদ ইস্যু হয়েছে',proposed:'প্রস্তাব জমা',approved:'প্রস্তাব অনুমোদন',rejected:'প্রস্তাব প্রত্যাখ্যান',posted:'হিসাবে লিপিবদ্ধ'};
function auditLabel(action:string) {
  const result=Object.entries(kindLabel).find(([kind])=>action.startsWith(kind+'_'));
  return result ? result[1]+' · '+(auditLabels[action.slice(result[0].length+1)]??'সিদ্ধান্ত নথিভুক্ত') : auditLabels[action]??'অর্থ কার্যক্রম নথিভুক্ত';
}
function Payment({order,busy,command}:{order:FinanceOrder;busy:boolean;command:Command}) {
  const [intent,setIntent]=useState<PaymentIntent|null>(null);
  if (order.receipt||!order.outstandingMinor) return null;
  const select=(choice:'pay_later'|'pay_now') => command(async key=>{
    await api('customer',{action:'payment',id:order.orderId,choice,idempotencyKey:key});
    if (choice==='pay_later') {setIntent(null);return;}
    const data=await api<{intent:PaymentIntent}>('finance',{action:'open_payment',orderId:order.orderId,idempotencyKey:key});
    if (data.intent.orderId===order.orderId) setIntent(data.intent);
  },order.orderId+'/choice/'+choice,choice==='pay_later'?'এই অর্ডারে পরে পরিশোধের পছন্দ রাখা হয়েছে।':'নমুনা পেমেন্ট অনুরোধ প্রস্তুত হয়েছে।');
  return <div className={styles.group+' '+printStyles.payment}><fieldset disabled={busy}><legend>এই অর্ডারের পেমেন্ট</legend>
    <p>বর্তমান পছন্দ · {order.paymentChoice==='pay_now'?'এখন পরিশোধ':'পরে পরিশোধ'}</p>
    <div className={styles.actions}><button className={styles.primary} onClick={()=>select('pay_now')}>এখন পরিশোধের নমুনা খুলুন</button>
      <button className={styles.secondary} onClick={()=>select('pay_later')}>পরে পরিশোধ করুন</button></div>
    {intent&&<div className={styles.group}><p>নমুনা যাচাইয়ের পরিমাণ <strong>{taka(intent.amountMinor)}</strong></p>
      <button className={styles.secondary} onClick={()=>command(async()=>{
        await api('finance',{action:'simulate_payment',intentId:intent.id});setIntent(null);
      },intent.id,'নমুনা পেমেন্টের ফল পাওয়া গেছে। রসিদ ও বকেয়া নিচে দেখুন।')}>সফল পেমেন্ট অনুকরণ করুন</button></div>}
  </fieldset></div>;
}
export default function Statements({data,busy,command}:{data:FinanceView;busy:boolean;command:Command}) {
  const [selection,setSelection]=useState('');
  const order=data.orders.find(o=>o.orderId===selection)??data.orders[0];
  const internal=!['partner','customer'].includes(data.role);
  return <>
    {data.role!=='partner' && <section className={styles.card}><h2>অর্ডারের হিসাব</h2>
      {data.orders.length===0?<p>এই পরিসরে কোনো নমুনা অর্ডার নেই।</p>:<>
        <label>অর্ডার নির্বাচন<select value={order.orderId} onChange={e=>setSelection(e.target.value)}>{data.orders.map(o=><option value={o.orderId} key={o.orderId}>{o.orderId}</option>)}</select></label>
        <p>মূল্য সংস্করণ <bdi>{order.priceVersion}</bdi> · বাংলাদেশি টাকা (BDT)</p>
        <dl className={styles.facts+' '+printStyles.balance}>
          {([
            ['প্যাকেজের মূল্য',order.packageMinor,'neutral'],['বর্তমান বিল',order.billedMinor,'info'],
            ['হিসাবে আদায়',order.receivedMinor,'success'],['নমুনা ফেরত',order.refundedMinor,'neutral'],
            ['ক্রেডিট সমন্বয়',order.creditedMinor,'neutral'],['বর্তমান বকেয়া',order.outstandingMinor,order.outstandingMinor?'warn':'success'],
          ] as const).map(([label,amount,tone])=><div key={label} data-medical-tone={tone}><dt>{label}</dt><dd>{taka(amount)}</dd></div>)}
        </dl>
        <details className={styles.details}><summary>প্যাকেজের আনুমানিক বণ্টন</summary>
          <dl className={styles.facts}><div><dt>আনুমানিক মেডিকেল ব্যয়</dt><dd>{taka(order.estimatedMedicalMinor)}</dd></div>
            <div><dt>আনুমানিক অ্যাপয়েন্টমেন্ট ব্যয়</dt><dd>{taka(order.estimatedAppointmentMinor)}</dd></div>
            <div><dt>ব্যয় বাদ দেওয়ার আগের আনুমানিক সেবা আয়</dt><dd>{taka(order.estimatedServiceRevenueMinor)}</dd></div></dl></details>
        {internal&&<details className={styles.details}><summary>লিপিবদ্ধ ব্যয়</summary><dl className={styles.facts}>
          <div><dt>মেডিকেল ব্যয়</dt><dd>{taka(order.medicalExpenseMinor)}</dd></div>
          <div><dt>অ্যাপয়েন্টমেন্ট ব্যয়</dt><dd>{taka(order.appointmentExpenseMinor)}</dd></div></dl></details>}
        {data.role==='customer'&&<Payment key={order.orderId} {...{order,busy,command}}/>}
        {!order.receipt && !order.outstandingMinor && order.creditedMinor > 0 && <p>ক্রেডিট সমন্বয়ের পরে বকেয়া শূন্য।</p>}
        <div className={printStyles.receipt}>
        <p className={printStyles.printBrand}>PROBASH LINK · মেডিকেল সেবা</p><h3>নমুনা মানি রসিদ</h3>{order.receipt?<dl className={styles.facts}>
          <div><dt>রসিদ নম্বর</dt><dd><bdi>{order.receipt.receiptRef}</bdi></dd></div>
          <div><dt>রসিদের অর্ডার</dt><dd><bdi>{order.receipt.orderId}</bdi></dd></div>
          <div><dt>যাচাইকৃত পরিমাণ</dt><dd>{taka(order.receipt.amountMinor)}</dd></div>
          <div><dt>ইস্যুর সময়</dt><dd>{readableDate(order.receipt.issuedAt)}</dd></div>
        </dl>:<p>যাচাইকৃত নমুনা পেমেন্টের রসিদ এখনও ইস্যু হয়নি।</p>}</div>
        {order.receipt && <button className={styles.secondary} onClick={()=>window.print()}>রসিদ প্রিন্ট করুন</button>}
      </>}
    </section>}
    {(data.role==='partner'||internal)&&<section className={styles.card}><h2>পার্টনারের প্রাপ্য ও নিষ্পত্তি</h2>
      {data.payables.length?data.payables.map(p=><article key={p.reference} className={styles.group+' '+printStyles.statement}>
        <h3><StatusTag tone={p.state==='settled'?'success':p.state==='on_hold'?'warn':'info'}>{payableLabel[p.state]}</StatusTag></h3>
        <p><strong>{taka(p.amountMinor)}</strong> · অর্ডার <bdi>{p.orderId}</bdi></p><p>প্রাপ্যের রেফারেন্স <bdi>{p.reference}</bdi></p></article>):
        <p>এই পরিসরে নথিভুক্ত প্রাপ্য নেই।</p>}</section>}
    {internal&&<section className={styles.card}><h2>অর্থ কার্যক্রমের ইতিহাস</h2>{data.audit.length?<ol className={styles.history}>{data.audit.map(a=><li key={a.id}>
      <strong>{auditLabel(a.action)}</strong><span>{readableDate(a.at)}</span><span>অর্ডার <bdi>{a.orderId}</bdi> · <bdi>{a.reference}</bdi></span></li>)}</ol>:
      <p>এখনও কোনো অর্থ কার্যক্রম রেকর্ড হয়নি।</p>}</section>}
  </>;
}
