import type { CustomerOrderView, PaymentChoice, SupportCategory } from '@/lib/medical/customer-order';
import { ClipboardList } from 'lucide-react';
import type { SupportView } from './portal-api';
import { money, serviceNames, supportNames } from './portal-api';
import type { CustomerAssignmentStatus } from '@/lib/medical/assignment-types';
import type { CustomerDocumentProgress } from '@/lib/medical/document-types';
import { companies } from '@/lib/companies/catalog';
import type {CustomerResultPreview} from '@/lib/medical/result-preview';
import MedicalProgress from './MedicalProgress';
import { useMedicalPreferences, useMedicalText } from '@/components/medical-ui/MedicalPreferences';
import styles from './customer.module.css';

const assignmentLabel: Record<CustomerAssignmentStatus, readonly [string, string]> = {
  awaiting_partner: ['Looking for a suitable partner', 'উপযুক্ত পার্টনার খোঁজা হচ্ছে'],
  awaiting_confirmation: ['Waiting for the partner to confirm', 'পার্টনার নিশ্চিতকরণের অপেক্ষায়'],
  partner_confirmed: ['Partner has been assigned', 'পার্টনার নির্ধারিত হয়েছে'],
  collecting_documents: ['Collecting the required documents', 'প্রয়োজনীয় নথি সংগ্রহ চলছে'],
  assistance_required: ['Waiting for manager review', 'ম্যানেজারের পর্যালোচনার অপেক্ষায়'],
  assignment_closed: ['The partner\'s work is finished', 'পার্টনারের কাজ শেষ হয়েছে'],
  cancelled: ['Assignment was cancelled', 'বরাদ্দ বাতিল হয়েছে'],
};

const collectionLabel: Record<CustomerDocumentProgress, readonly [string, string]> = {
  not_started: ['Not started', 'শুরু হয়নি'],
  collecting: ['Collecting the required documents', 'প্রয়োজনীয় নথি সংগ্রহ চলছে'],
  review_pending: ['Documents are being checked', 'নথি যাচাই করা হচ্ছে'],
  correction_required: ['One document needs to be corrected', 'একটি নথি সংশোধন প্রয়োজন'],
  complete: ['All required documents are verified. Waiting for the next medical step.', 'প্রয়োজনীয় সব নথি যাচাই হয়েছে। পরবর্তী মেডিকেল ধাপের অপেক্ষায়।'],
  adjustment_review: ['Documents are waiting to be reviewed again', 'নথি পুনরায় পর্যালোচনার অপেক্ষায়'],
};

export function Orders({ orders, chosen, choose, pay, help, apply, busy, readResult }: {
  orders: CustomerOrderView[]; chosen: string; choose: (id: string) => void;
  pay: (order: CustomerOrderView, choice: PaymentChoice) => void; help: (id: string) => void; apply: () => void; busy: boolean;
  readResult: (id: string) => Promise<CustomerResultPreview>;
}) {
  const { t, lang } = useMedicalPreferences();
  const order = orders.find(item => item.id === chosen) ?? orders[0];
  return <section className={styles.section} aria-labelledby="tracking-heading">
    <h1 id="tracking-heading" tabIndex={-1}>{t('My orders', 'আমার অর্ডার')}</h1>
    {!order ? <div className={styles.emptyState}><ClipboardList aria-hidden="true" size={28}/><p>{t('There is no application in this sample session yet.', 'এই নমুনা সেশনে এখনও কোনো আবেদন নেই।')}</p><button className={styles.primary} onClick={apply}>{t('Apply for a medical test', 'মেডিকেলের আবেদন করুন')}</button></div> :
      <>
        {orders.length > 1 && <label className={styles.field}>{t('Choose an order', 'অর্ডার নির্বাচন করুন')}
          <select value={order.id} onChange={event => choose(event.target.value)}>
            {orders.map(item => <option key={item.id} value={item.id}>{item.id}</option>)}
          </select>
        </label>}
        <div className={styles.tracking}>
          <div className={styles.trackingHeader}>
            <h2>{t(...serviceNames[order.service])}</h2>
            <p>{t('Order number', 'অর্ডার নম্বর')} <bdi className={styles.reference}>{order.id}</bdi></p>
          </div>
          <dl className={styles.facts}><div><dt>{t('Application date', 'আবেদনের তারিখ')}</dt><dd>{new Intl.DateTimeFormat(lang === 'bn' ? 'bn-BD' : 'en-GB', { dateStyle: 'medium', timeZone: 'Asia/Dhaka' }).format(new Date(order.createdAt))}</dd></div>
            <div><dt>{t('Total package price', 'মোট প্যাকেজ মূল্য')}</dt><dd>{money(order.price.totalMinor, lang)}</dd></div>
            <div><dt>{t('Area', 'এলাকা')}</dt><dd>{order.locality}, {order.district}</dd></div>
            <div><dt>{t('Payment', 'পেমেন্ট')}</dt><dd><span className={styles.status} data-verified={order.paymentStatus === 'verified'}>{order.paymentStatus === 'verified' ? t('Payment verified', 'পেমেন্ট যাচাই হয়েছে') : t('Payment pending', 'পেমেন্ট অপেক্ষমাণ')}</span></dd></div>
            <div><dt>{t('Partner', 'পার্টনার')}</dt><dd>{order.assignmentProgress ? t(...assignmentLabel[order.assignmentProgress]) : t('Not assigned yet', 'এখনও নির্ধারিত হয়নি')}</dd></div>
            <div><dt>{t('Document collection', 'নথি সংগ্রহ')}</dt><dd>{order.collectionProgress && order.collectionProgress !== 'not_started' ? t(...collectionLabel[order.collectionProgress]) :
              order.assignmentProgress === 'assignment_closed' ? t('Sample document collection complete', 'নমুনা নথি সংগ্রহ সম্পন্ন') : t(...collectionLabel.not_started)}</dd></div>
            <div><dt>{t('Appointment', 'অ্যাপয়েন্টমেন্ট')}</dt><dd>{order.appointmentStatus === 'not_booked' && t('Time not confirmed', 'সময় নিশ্চিত হয়নি')}</dd></div>
          </dl>
        </div>
        <MedicalProgress key={order.id} orderId={order.id} readResult={readResult}/>
        {order.paymentStatus === 'pending' && <section className={styles.subsection}><h2>{t('Payment choice', 'পেমেন্টের পছন্দ')}</h2>
          <p>{t('Your choice for this sample order:', 'নমুনা অর্ডারে আপনার পছন্দ:')} {order.paymentChoice === 'pay_now' ? t('Pay now', 'এখন পেমেন্ট') : t('Pay later', 'পরে পেমেন্ট')}{t('. No money will be taken in this preview.', '। এই প্রিভিউতে টাকা নেওয়া হবে না।')}</p>
          <div className={styles.formActions}>
            <button className={styles.secondary} disabled={busy || order.paymentChoice === 'pay_now'} onClick={() => pay(order, 'pay_now')}>{t('Pay now', 'এখন পেমেন্ট করুন')}</button>
            <button className={styles.secondary} disabled={busy || order.paymentChoice === 'pay_later'} onClick={() => pay(order, 'pay_later')}>{t('Pay later', 'পরে পেমেন্ট করুন')}</button>
          </div></section>}
        <details className={styles.details}><summary>{t('Which documents are needed?', 'কোন নথিগুলো লাগবে?')}</summary><p>{t('The assigned partner will collect a scanned copy of your passport, a passport-size photo and the photos they ask for (taken live with the camera or from the gallery). You do not need to upload documents when you apply.', 'নির্ধারিত পার্টনার পাসপোর্টের স্ক্যান কপি, পাসপোর্ট সাইজের ছবি ও নির্দেশিত ছবি (সরাসরি ক্যামেরা বা গ্যালারি থেকে) সংগ্রহ করবেন। আবেদন করার সময় নথি আপলোড করতে হয় না।')}</p></details>
        <section className={styles.subsection}><h2>{t('Order support', 'অর্ডারের সহায়তা')}</h2>
          {order.support.length > 0 && <ul>{order.support.map(item => <li key={item.id}>{t(...supportNames[item.category])} {t('· Awaiting resolution', '· সমাধানের অপেক্ষায়')}</li>)}</ul>}
          <div className={styles.formActions}>
            <a className={styles.contactLink} href={'https://wa.me/' + companies.alislah.whatsapp.slice(1)}
              target="_blank" rel="noopener noreferrer">{t('Official WhatsApp support', 'অফিসিয়াল WhatsApp সহায়তা')}</a>
            <button className={styles.secondary} disabled={busy} onClick={() => help(order.id)}>{t('Get help', 'সাহায্য নিন')}</button>
          </div>
        </section>
      </>}
  </section>;
}

export function Support({ orders, orderId, category, ticket, setOrder, setCategory, submit, busy }: {
  orders: CustomerOrderView[]; orderId: string; category: SupportCategory; ticket: SupportView | null; busy: boolean;
  setOrder: (id: string) => void; setCategory: (category: SupportCategory) => void; submit: () => void;
}) {
  const t = useMedicalText();
  return <section className={styles.section}><h1 tabIndex={-1}>{t('Get help', 'সাহায্য নিন')}</h1>
    {ticket ? <div className={styles.tracking} role="status"><h2>{t('Help request received', 'সাহায্যের অনুরোধ গ্রহণ করা হয়েছে')}</h2>
      <p>{t(...supportNames[ticket.category])} {t('· Awaiting resolution', '· সমাধানের অপেক্ষায়')}</p><p>{t('Request number', 'অনুরোধ নম্বর')} <bdi className={styles.reference}>{ticket.id}</bdi></p>
      <p>{t('This is local practice. No WhatsApp message was sent.', 'এটি স্থানীয় অনুশীলন। কোনো হোয়াটসঅ্যাপ বার্তা পাঠানো হয়নি।')}</p>
    </div> : <form className={styles.form} onSubmit={event => { event.preventDefault(); submit(); }}>
      <fieldset disabled={busy}><legend>{t('What do you need help with?', 'কী বিষয়ে সাহায্য প্রয়োজন?')}</legend>
        <label className={styles.field}>{t('Which order is it about?', 'কোন অর্ডার নিয়ে?')}
          <select value={orderId} onChange={event => setOrder(event.target.value)}><option value="">{t('General support', 'সাধারণ সহায়তা')}</option>
            {orders.map(item => <option key={item.id} value={item.id}>{item.id}</option>)}</select></label>
        <label className={styles.field}>{t('Choose a topic', 'বিষয় নির্বাচন করুন')}
          <select value={category} onChange={event => setCategory(event.target.value as SupportCategory)}>
            {Object.entries(supportNames).map(([value, label]) => <option key={value} value={value}>{t(...label)}</option>)}
          </select></label>
        <p>{t('If you select an order, we use the details we already have. You do not need to enter your mobile number, passport or medical information again.', 'অর্ডার নির্বাচিত থাকলে আগের তথ্যই ব্যবহার হবে। মোবাইল নম্বর, পাসপোর্ট বা চিকিৎসার তথ্য আবার দেওয়ার প্রয়োজন নেই।')}</p>
        <button className={styles.primary} disabled={busy} type="submit">{t('Send help request', 'সাহায্যের অনুরোধ জানান')}</button>
      </fieldset></form>}
  </section>;
}
