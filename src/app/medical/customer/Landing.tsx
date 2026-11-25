import Image from 'next/image';
import { ArrowRight, ArrowUpRight, CalendarDays, ClipboardList, CircleHelp, MapPin, Stethoscope } from 'lucide-react';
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
      <div className={styles.heroText}>
        <p className={styles.heroKicker}><Stethoscope aria-hidden="true" size={19}/> সৌদিগামী যাত্রীদের জন্য</p>
        <h1 id="customer-title">সৌদি আরবের <span>মেডিকেল সেবা</span></h1>
        <p className={styles.heroDescription}>সেবার এলাকা বেছে অনলাইনে আবেদন করুন। একই জায়গায় পেমেন্ট ও অর্ডারের খবর দেখুন।</p>
        <button type="button" className={styles.primary} onClick={() => open('apply')} disabled={busy}>মেডিকেলের আবেদন করুন <ArrowRight aria-hidden="true" size={20}/></button>
      </div>
      <div className={styles.heroVisual}>
        <picture>
          <source media="(max-width: 42rem)" srcSet="/medical/medical-hero-small.webp 600w, /medical/medical-hero.webp 1200w" sizes="100vw"/>
          <Image src="/medical/medical-hero.webp" alt="" width={1200} height={800} fetchPriority="high" loading="eager" unoptimized/>
        </picture>
      </div>
    </section>
    <nav className={styles.portalActions} aria-label="গ্রাহকের কাজ">
      <button type="button" onClick={() => open('orders')} disabled={busy}>
        <span className={styles.actionIcon}><ClipboardList aria-hidden="true" size={21}/></span>
        আমার অর্ডার দেখুন <ArrowUpRight aria-hidden="true" size={18}/>
      </button>
      <button type="button" onClick={() => open('support')} disabled={busy}>
        <span className={styles.actionIcon}><CircleHelp aria-hidden="true" size={21}/></span>
        সাহায্য নিন <ArrowUpRight aria-hidden="true" size={18}/>
      </button>
    </nav>
    <div className={styles.landingDetails}>
      <aside className={styles.package} aria-label="মেডিকেল প্যাকেজ">
        <p className={styles.packageLabel}><CalendarDays aria-hidden="true" size={18}/> প্রস্তাবিত প্যাকেজ মূল্য</p>
        <strong>{money(offer.packageMinor)}</strong>
        <p>সেন্টারে মেডিকেল ও অ্যাপয়েন্টমেন্টের সহায়তা। বাসায় সেবা, নমুনা সংগ্রহ ও যাতায়াতের খরচ এই মূল্যের বাইরে।</p>
        <PackageInfo offer={offer} />
      </aside>
      <section className={styles.how} aria-labelledby="customer-guide">
        <h2 id="customer-guide">যেভাবে আবেদন করবেন</h2>
        <ol role="list">
          <li><span className={styles.guideIcon}><MapPin aria-hidden="true" size={21}/></span><div><strong>আপনার তথ্য দিন</strong><p>নাম, মোবাইল ও এলাকা নির্বাচন করুন।</p></div></li>
          <li><span className={styles.guideIcon}><Stethoscope aria-hidden="true" size={21}/></span><div><strong>সেবা বেছে নিন</strong><p>কেন্দ্রে বা বাসায় সেবার প্রাপ্যতা দেখুন।</p></div></li>
          <li><span className={styles.guideIcon}><ClipboardList aria-hidden="true" size={21}/></span><div><strong>দেখে নিশ্চিত করুন</strong><p>খরচ মিলিয়ে আবেদন করুন ও অর্ডার নম্বর সংরক্ষণ করুন।</p></div></li>
        </ol>
      </section>
    </div>
  </>;
}
