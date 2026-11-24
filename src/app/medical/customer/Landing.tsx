import type { Offer, View } from './portal-api';
import { money } from './portal-api';
import styles from './customer.module.css';

export function PackageInfo({ offer }: { offer: Offer }) {
  return <details className={styles.details}><summary>প্যাকেজের খরচ দেখুন</summary>
    <dl className={styles.facts}>
      <div><dt>আনুমানিক মেডিকেল ফি</dt><dd>{money(offer.estimatedMedicalMinor)}</dd></div>
      <div><dt>আনুমানিক অ্যাপয়েন্টমেন্ট ফি</dt><dd>{money(offer.estimatedAppointmentMinor)}</dd></div>
      <div><dt>পরিচালন ব্যয়ের আগে সেবা খাতের অংশ</dt><dd>{money(offer.grossServiceRevenueMinor)}</dd></div>
    </dl>
    <p>এটি প্রস্তাবিত প্যাকেজ। পার্টনারের নথি সংগ্রহের ফি গ্রাহকের বিলে আলাদা করে যোগ হয় না।</p>
  </details>;
}

export default function Landing({ offer, open, busy }: { offer: Offer; open: (view: View) => void; busy: boolean }) {
  return <>
    <section className={styles.hero} aria-labelledby="customer-title">
      <div className={styles.heroText}><h1 id="customer-title">সৌদি আরবের<br/>মেডিকেল সেবা</h1>
        <p>অনলাইনে বুকিংয়ের আবেদন করুন। কোথায় সেবা চান বেছে নিন, তারপর একই জায়গায় অর্ডারের খবর দেখুন।</p>
        <button type="button" className={styles.primary} onClick={() => open('apply')} disabled={busy}>মেডিকেলের আবেদন করুন <span aria-hidden="true">→</span></button>
        <div className={styles.links}><button type="button" onClick={() => open('orders')} disabled={busy}>আমার অর্ডার দেখুন</button>
          <button type="button" onClick={() => open('support')} disabled={busy}>সাহায্য নিন</button></div>
      </div>
      <aside className={styles.package} aria-label="মেডিকেল প্যাকেজ">
        <p>প্রস্তাবিত প্যাকেজ মূল্য</p><strong>{money(offer.packageMinor)}</strong>
        <p>সেন্টারে মেডিকেল ও অ্যাপয়েন্টমেন্টের সহায়তা। বাসায় সেবা, নমুনা সংগ্রহ ও যাতায়াতের খরচ এই মূল্যের বাইরে।</p>
        <PackageInfo offer={offer} />
      </aside>
    </section>
    <section className={styles.how}><h2>যেভাবে আবেদন করবেন</h2>
      <ol><li><strong>আপনার তথ্য দিন</strong><span>নাম, মোবাইল ও এলাকার তথ্য নির্বাচন করুন।</span></li>
        <li><strong>সেবা বেছে নিন</strong><span>কেন্দ্রে সেবা অথবা বাসায় সেবার প্রাপ্যতা দেখুন।</span></li>
        <li><strong>দেখে নিশ্চিত করুন</strong><span>খরচ দেখে অর্ডার করুন। অর্ডার নম্বর সংরক্ষণ করুন।</span></li></ol>
    </section>
  </>;
}
