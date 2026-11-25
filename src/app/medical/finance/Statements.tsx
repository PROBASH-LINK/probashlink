import {useState} from 'react';
import type {FinanceOrder,FinanceView,PaymentIntent} from '@/lib/medical/finance-types';
import StatusTag from '@/components/medical-ui/StatusTag';
import {api,financeDate,taka,type Pair} from './finance-ui';
import {useMedicalPreferences} from '@/components/medical-ui/MedicalPreferences';
import styles from '../partners/partners.module.css';
import printStyles from './finance.module.css';

export type Command=(action:(key:string)=>Promise<void>,signature:string,message:string)=>void;
export const kindLabel:Record<'medical_expense'|'appointment_expense'|'settlement'|'refund'|'adjustment',Pair>={medical_expense:['Medical expense','মেডিকেল ব্যয়'],appointment_expense:['Appointment expense','অ্যাপয়েন্টমেন্ট ব্যয়'],settlement:['Partner payable settlement','পার্টনারের পাওনা নিষ্পত্তি'],refund:['Refund against receipt','রসিদের বিপরীতে ফেরত'],adjustment:['Credit adjustment against balance','বকেয়ার ক্রেডিট সমন্বয়']};
export const workLabel:Record<'proposed'|'approved'|'rejected'|'posted',Pair>={proposed:['Awaiting approval','অনুমোদনের অপেক্ষায়'],approved:['Approved, posting pending','অনুমোদিত, পোস্টিং বাকি'],rejected:['Rejected','প্রত্যাখ্যাত'],posted:['Recorded in ledger','হিসাবে লিপিবদ্ধ']};
const payableLabel:Record<'payable'|'on_hold'|'settled'|'no_fee',Pair>={payable:['Eligible for settlement','নিষ্পত্তির জন্য যোগ্য'],on_hold:['On hold for review','পর্যালোচনায় স্থগিত'],settled:['Sample settlement recorded','নমুনা নিষ্পত্তি লিপিবদ্ধ'],no_fee:['No fee applicable','প্রযোজ্য ফি শূন্য']};
const auditLabels:Record<string,Pair>={payment_intent_opened:['Payment request opened','পেমেন্ট অনুরোধ খোলা হয়েছে'],payment_verified:['Payment verified','পেমেন্ট যাচাই হয়েছে'],receipt_issued:['Receipt issued','রসিদ ইস্যু হয়েছে'],proposed:['Proposal submitted','প্রস্তাব জমা'],approved:['Proposal approved','প্রস্তাব অনুমোদন'],rejected:['Proposal rejected','প্রস্তাব প্রত্যাখ্যান'],posted:['Recorded in ledger','হিসাবে লিপিবদ্ধ']};
function auditLabel(action:string):Pair {
  const result=Object.entries(kindLabel).find(([kind])=>action.startsWith(kind+'_'));
  if (result) {const [kind,[kindEn,kindBn]]=result;const [en,bn]=auditLabels[action.slice(kind.length+1)]??['Decision recorded','সিদ্ধান্ত নথিভুক্ত'];return [kindEn+' · '+en,kindBn+' · '+bn];}
  return auditLabels[action]??['Finance activity recorded','অর্থ কার্যক্রম নথিভুক্ত'];
}
function Payment({order,busy,command}:{order:FinanceOrder;busy:boolean;command:Command}) {
  const {t,lang}=useMedicalPreferences();
  const [intent,setIntent]=useState<PaymentIntent|null>(null);
  if (order.receipt||!order.outstandingMinor) return null;
  const select=(choice:'pay_later'|'pay_now') => command(async key=>{
    await api('customer',{action:'payment',id:order.orderId,choice,idempotencyKey:key});
    if (choice==='pay_later') {setIntent(null);return;}
    const data=await api<{intent:PaymentIntent}>('finance',{action:'open_payment',orderId:order.orderId,idempotencyKey:key});
    if (data.intent.orderId===order.orderId) setIntent(data.intent);
  },order.orderId+'/choice/'+choice,choice==='pay_later'?t('Your choice to pay this order later has been saved.','এই অর্ডারে পরে পরিশোধের পছন্দ রাখা হয়েছে।'):t('The sample payment request is ready.','নমুনা পেমেন্ট অনুরোধ প্রস্তুত হয়েছে।'));
  return <div className={styles.group+' '+printStyles.payment}><fieldset disabled={busy}><legend>{t('Payment for this order','এই অর্ডারের পেমেন্ট')}</legend>
    <p>{t('Current choice ·','বর্তমান পছন্দ ·')} {order.paymentChoice==='pay_now'?t('Pay now','এখন পরিশোধ'):t('Pay later','পরে পরিশোধ')}</p>
    <div className={styles.actions}><button className={styles.primary} onClick={()=>select('pay_now')}>{t('Open sample payment now','এখন পরিশোধের নমুনা খুলুন')}</button>
      <button className={styles.secondary} onClick={()=>select('pay_later')}>{t('Pay later','পরে পরিশোধ করুন')}</button></div>
    {intent&&<div className={styles.group}><p>{t('Sample verification amount','নমুনা যাচাইয়ের পরিমাণ')} <strong>{taka(intent.amountMinor,lang)}</strong></p>
      <button className={styles.secondary} onClick={()=>command(async()=>{
        await api('finance',{action:'simulate_payment',intentId:intent.id});setIntent(null);
      },intent.id,t('Sample payment result received. See the receipt and outstanding balance below.','নমুনা পেমেন্টের ফল পাওয়া গেছে। রসিদ ও বকেয়া নিচে দেখুন।'))}>{t('Simulate successful payment','সফল পেমেন্ট অনুকরণ করুন')}</button></div>}
  </fieldset></div>;
}
export default function Statements({data,busy,command}:{data:FinanceView;busy:boolean;command:Command}) {
  const {t,lang}=useMedicalPreferences();
  const label=(pair:Pair)=>t(pair[0],pair[1]);
  const [selection,setSelection]=useState('');
  const order=data.orders.find(o=>o.orderId===selection)??data.orders[0];
  const internal=!['partner','customer'].includes(data.role);
  return <>
    {data.role!=='partner' && <section className={styles.card}><h2>{t('Order statement','অর্ডারের হিসাব')}</h2>
      {data.orders.length===0?<p>{t('No sample orders in this scope.','এই পরিসরে কোনো নমুনা অর্ডার নেই।')}</p>:<>
        <label>{t('Select order','অর্ডার নির্বাচন')}<select value={order.orderId} onChange={e=>setSelection(e.target.value)}>{data.orders.map(o=><option value={o.orderId} key={o.orderId}>{o.orderId}</option>)}</select></label>
        <p>{t('Price version','মূল্য সংস্করণ')} <bdi>{order.priceVersion}</bdi> {t('· Bangladeshi taka (BDT)','· বাংলাদেশি টাকা (BDT)')}</p>
        <dl className={styles.facts+' '+printStyles.balance}>
          {([
            [t('Package price','প্যাকেজের মূল্য'),order.packageMinor,'neutral'],[t('Current bill','বর্তমান বিল'),order.billedMinor,'info'],
            [t('Collected in ledger','হিসাবে আদায়'),order.receivedMinor,'success'],[t('Sample refund','নমুনা ফেরত'),order.refundedMinor,'neutral'],
            [t('Credit adjustment','ক্রেডিট সমন্বয়'),order.creditedMinor,'neutral'],[t('Current outstanding','বর্তমান বকেয়া'),order.outstandingMinor,order.outstandingMinor?'warn':'success'],
          ] as const).map(([label,amount,tone])=><div key={label} data-medical-tone={tone}><dt>{label}</dt><dd>{taka(amount,lang)}</dd></div>)}
        </dl>
        <details className={styles.details}><summary>{t('Estimated package breakdown','প্যাকেজের আনুমানিক বণ্টন')}</summary>
          <dl className={styles.facts}><div><dt>{t('Estimated medical expense','আনুমানিক মেডিকেল ব্যয়')}</dt><dd>{taka(order.estimatedMedicalMinor,lang)}</dd></div>
            <div><dt>{t('Estimated appointment expense','আনুমানিক অ্যাপয়েন্টমেন্ট ব্যয়')}</dt><dd>{taka(order.estimatedAppointmentMinor,lang)}</dd></div>
            <div><dt>{t('Estimated service revenue before expenses','ব্যয় বাদ দেওয়ার আগের আনুমানিক সেবা আয়')}</dt><dd>{taka(order.estimatedServiceRevenueMinor,lang)}</dd></div></dl></details>
        {internal&&<details className={styles.details}><summary>{t('Recorded expenses','লিপিবদ্ধ ব্যয়')}</summary><dl className={styles.facts}>
          <div><dt>{t('Medical expense','মেডিকেল ব্যয়')}</dt><dd>{taka(order.medicalExpenseMinor,lang)}</dd></div>
          <div><dt>{t('Appointment expense','অ্যাপয়েন্টমেন্ট ব্যয়')}</dt><dd>{taka(order.appointmentExpenseMinor,lang)}</dd></div></dl></details>}
        {data.role==='customer'&&<Payment key={order.orderId} {...{order,busy,command}}/>}
        {!order.receipt && !order.outstandingMinor && order.creditedMinor > 0 && <p>{t('Outstanding balance is zero after the credit adjustment.','ক্রেডিট সমন্বয়ের পরে বকেয়া শূন্য।')}</p>}
        <div className={printStyles.receipt}>
        <p className={printStyles.printBrand}>{t('PROBASH LINK · Medical service','PROBASH LINK · মেডিকেল সেবা')}</p><h3>{t('Sample money receipt','নমুনা মানি রসিদ')}</h3>{order.receipt?<dl className={styles.facts}>
          <div><dt>{t('Receipt number','রসিদ নম্বর')}</dt><dd><bdi>{order.receipt.receiptRef}</bdi></dd></div>
          <div><dt>{t('Receipt order','রসিদের অর্ডার')}</dt><dd><bdi>{order.receipt.orderId}</bdi></dd></div>
          <div><dt>{t('Verified amount','যাচাইকৃত পরিমাণ')}</dt><dd>{taka(order.receipt.amountMinor,lang)}</dd></div>
          <div><dt>{t('Issued at','ইস্যুর সময়')}</dt><dd>{financeDate(order.receipt.issuedAt,lang)}</dd></div>
        </dl>:<p>{t('No receipt has been issued yet for a verified sample payment.','যাচাইকৃত নমুনা পেমেন্টের রসিদ এখনও ইস্যু হয়নি।')}</p>}</div>
        {order.receipt && <button className={styles.secondary} onClick={()=>window.print()}>{t('Print receipt','রসিদ প্রিন্ট করুন')}</button>}
      </>}
    </section>}
    {(data.role==='partner'||internal)&&<section className={styles.card}><h2>{t('Partner payables and settlement','পার্টনারের প্রাপ্য ও নিষ্পত্তি')}</h2>
      {data.payables.length?data.payables.map(p=><article key={p.reference} className={styles.group+' '+printStyles.statement}>
        <h3><StatusTag tone={p.state==='settled'?'success':p.state==='on_hold'?'warn':'info'}>{label(payableLabel[p.state])}</StatusTag></h3>
        <p><strong>{taka(p.amountMinor,lang)}</strong> {t('· order','· অর্ডার')} <bdi>{p.orderId}</bdi></p><p>{t('Payable reference','প্রাপ্যের রেফারেন্স')} <bdi>{p.reference}</bdi></p></article>):
        <p>{t('No payables are recorded in this scope.','এই পরিসরে নথিভুক্ত প্রাপ্য নেই।')}</p>}</section>}
    {internal&&<section className={styles.card}><h2>{t('Finance activity history','অর্থ কার্যক্রমের ইতিহাস')}</h2>{data.audit.length?<ol className={styles.history}>{data.audit.map(a=><li key={a.id}>
      <strong>{label(auditLabel(a.action))}</strong><span>{financeDate(a.at,lang)}</span><span>{t('Order','অর্ডার')} <bdi>{a.orderId}</bdi> · <bdi>{a.reference}</bdi></span></li>)}</ol>:
      <p>{t('No finance activity has been recorded yet.','এখনও কোনো অর্থ কার্যক্রম রেকর্ড হয়নি।')}</p>}</section>}
  </>;
}
