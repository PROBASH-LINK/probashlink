import type { CustomerOrderView, PaymentChoice, SupportCategory } from '@/lib/medical/customer-order';
import { ClipboardList } from 'lucide-react';
import type { SupportView } from './portal-api';
import { money, serviceNames, supportNames } from './portal-api';
import type { CustomerAssignmentStatus } from '@/lib/medical/assignment-types';
import type { CustomerDocumentProgress } from '@/lib/medical/document-types';
import { companies } from '@/lib/companies/catalog';
import type {CustomerResultPreview} from '@/lib/medical/result-preview';
import MedicalProgress from './MedicalProgress';
import styles from './customer.module.css';

const assignmentLabel: Record<CustomerAssignmentStatus, string> = {
  awaiting_partner: 'উপযুক্ত পার্টনার খোঁজা হচ্ছে',
  awaiting_confirmation: 'পার্টনার নিশ্চিতকরণের অপেক্ষায়',
  partner_confirmed: 'পার্টনার নির্ধারিত হয়েছে',
  collecting_documents: 'প্রয়োজনীয় নথি সংগ্রহ চলছে',
  assistance_required: 'ম্যানেজারের পর্যালোচনার অপেক্ষায়',
  assignment_closed: 'পার্টনারের কাজ শেষ হয়েছে',
  cancelled: 'বরাদ্দ বাতিল হয়েছে',
};

const collectionLabel: Record<CustomerDocumentProgress, string> = {
  not_started: 'শুরু হয়নি',
  collecting: 'প্রয়োজনীয় নথি সংগ্রহ চলছে',
  review_pending: 'নথি যাচাই করা হচ্ছে',
  correction_required: 'একটি নথি সংশোধন প্রয়োজন',
  complete: 'প্রয়োজনীয় সব নথি যাচাই হয়েছে। পরবর্তী মেডিকেল ধাপের অপেক্ষায়।',
  adjustment_review: 'নথি পুনরায় পর্যালোচনার অপেক্ষায়',
};

export function Orders({ orders, chosen, choose, pay, help, apply, busy, readResult }: {
  orders: CustomerOrderView[]; chosen: string; choose: (id: string) => void;
  pay: (order: CustomerOrderView, choice: PaymentChoice) => void; help: (id: string) => void; apply: () => void; busy: boolean;
  readResult: (id: string) => Promise<CustomerResultPreview>;
}) {
  const order = orders.find(item => item.id === chosen) ?? orders[0];
  return <section className={styles.section} aria-labelledby="tracking-heading">
    <h1 id="tracking-heading" tabIndex={-1}>আমার অর্ডার</h1>
    {!order ? <div className={styles.emptyState}><ClipboardList aria-hidden="true" size={28}/><p>এই নমুনা সেশনে এখনও কোনো আবেদন নেই।</p><button className={styles.primary} onClick={apply}>মেডিকেলের আবেদন করুন</button></div> :
      <>
        {orders.length > 1 && <label className={styles.field}>অর্ডার নির্বাচন করুন
          <select value={order.id} onChange={event => choose(event.target.value)}>
            {orders.map(item => <option key={item.id} value={item.id}>{item.id}</option>)}
          </select>
        </label>}
        <div className={styles.tracking}>
          <div className={styles.trackingHeader}>
            <h2>{serviceNames[order.service]}</h2>
            <p>অর্ডার নম্বর <bdi className={styles.reference}>{order.id}</bdi></p>
          </div>
          <dl className={styles.facts}><div><dt>আবেদনের তারিখ</dt><dd>{new Intl.DateTimeFormat('bn-BD', { dateStyle: 'medium', timeZone: 'Asia/Dhaka' }).format(new Date(order.createdAt))}</dd></div>
            <div><dt>মোট প্যাকেজ মূল্য</dt><dd>{money(order.price.totalMinor)}</dd></div>
            <div><dt>এলাকা</dt><dd>{order.locality}, {order.district}</dd></div>
            <div><dt>পেমেন্ট</dt><dd><span className={styles.status} data-verified={order.paymentStatus === 'verified'}>{order.paymentStatus === 'verified' ? 'পেমেন্ট যাচাই হয়েছে' : 'পেমেন্ট অপেক্ষমাণ'}</span></dd></div>
            <div><dt>পার্টনার</dt><dd>{order.assignmentProgress ? assignmentLabel[order.assignmentProgress] : 'এখনও নির্ধারিত হয়নি'}</dd></div>
            <div><dt>নথি সংগ্রহ</dt><dd>{order.collectionProgress && order.collectionProgress !== 'not_started' ? collectionLabel[order.collectionProgress] :
              order.assignmentProgress === 'assignment_closed' ? 'নমুনা নথি সংগ্রহ সম্পন্ন' : collectionLabel.not_started}</dd></div>
            <div><dt>অ্যাপয়েন্টমেন্ট</dt><dd>{order.appointmentStatus === 'not_booked' && 'সময় নিশ্চিত হয়নি'}</dd></div>
          </dl>
        </div>
        <MedicalProgress key={order.id} orderId={order.id} readResult={readResult}/>
        {order.paymentStatus === 'pending' && <section className={styles.subsection}><h2>পেমেন্টের পছন্দ</h2>
          <p>নমুনা অর্ডারে আপনার পছন্দ: {order.paymentChoice === 'pay_now' ? 'এখন পেমেন্ট' : 'পরে পেমেন্ট'}। এই প্রিভিউতে টাকা নেওয়া হবে না।</p>
          <div className={styles.formActions}>
            <button className={styles.secondary} disabled={busy || order.paymentChoice === 'pay_now'} onClick={() => pay(order, 'pay_now')}>এখন পেমেন্ট করুন</button>
            <button className={styles.secondary} disabled={busy || order.paymentChoice === 'pay_later'} onClick={() => pay(order, 'pay_later')}>পরে পেমেন্ট করুন</button>
          </div></section>}
        <details className={styles.details}><summary>কোন নথিগুলো লাগবে?</summary><p>নির্ধারিত পার্টনার পাসপোর্টের স্ক্যান কপি, পাসপোর্ট সাইজের ছবি ও নির্দেশিত ছবি (সরাসরি ক্যামেরা বা গ্যালারি থেকে) সংগ্রহ করবেন। আবেদন করার সময় নথি আপলোড করতে হয় না।</p></details>
        <section className={styles.subsection}><h2>অর্ডারের সহায়তা</h2>
          {order.support.length > 0 && <ul>{order.support.map(item => <li key={item.id}>{supportNames[item.category]} · সমাধানের অপেক্ষায়</li>)}</ul>}
          <div className={styles.formActions}>
            <a className={styles.contactLink} href={'https://wa.me/' + companies.alislah.whatsapp.slice(1)}
              target="_blank" rel="noopener noreferrer">অফিসিয়াল WhatsApp সহায়তা</a>
            <button className={styles.secondary} disabled={busy} onClick={() => help(order.id)}>সাহায্য নিন</button>
          </div>
        </section>
      </>}
  </section>;
}

export function Support({ orders, orderId, category, ticket, setOrder, setCategory, submit, busy }: {
  orders: CustomerOrderView[]; orderId: string; category: SupportCategory; ticket: SupportView | null; busy: boolean;
  setOrder: (id: string) => void; setCategory: (category: SupportCategory) => void; submit: () => void;
}) {
  return <section className={styles.section}><h1 tabIndex={-1}>সাহায্য নিন</h1>
    {ticket ? <div className={styles.tracking} role="status"><h2>সাহায্যের অনুরোধ গ্রহণ করা হয়েছে</h2>
      <p>{supportNames[ticket.category]} · সমাধানের অপেক্ষায়</p><p>অনুরোধ নম্বর <bdi className={styles.reference}>{ticket.id}</bdi></p>
      <p>এটি স্থানীয় অনুশীলন। কোনো হোয়াটসঅ্যাপ বার্তা পাঠানো হয়নি।</p>
    </div> : <form className={styles.form} onSubmit={event => { event.preventDefault(); submit(); }}>
      <fieldset disabled={busy}><legend>কী বিষয়ে সাহায্য প্রয়োজন?</legend>
        <label className={styles.field}>কোন অর্ডার নিয়ে?
          <select value={orderId} onChange={event => setOrder(event.target.value)}><option value="">সাধারণ সহায়তা</option>
            {orders.map(item => <option key={item.id} value={item.id}>{item.id}</option>)}</select></label>
        <label className={styles.field}>বিষয় নির্বাচন করুন
          <select value={category} onChange={event => setCategory(event.target.value as SupportCategory)}>
            {Object.entries(supportNames).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select></label>
        <p>অর্ডার নির্বাচিত থাকলে আগের তথ্যই ব্যবহার হবে। মোবাইল নম্বর, পাসপোর্ট বা চিকিৎসার তথ্য আবার দেওয়ার প্রয়োজন নেই।</p>
        <button className={styles.primary} disabled={busy} type="submit">সাহায্যের অনুরোধ জানান</button>
      </fieldset></form>}
  </section>;
}
