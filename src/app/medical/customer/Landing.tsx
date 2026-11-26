import Image from 'next/image';
import { ArrowRight, ArrowUpRight, CalendarDays, ClipboardList, CircleHelp, MapPin, Stethoscope } from 'lucide-react';
import type { Offer, View } from './portal-api';
import type { ServiceTier } from '@/lib/medical/customer-order';
import { money, tierNames } from './portal-api';
import { useMedicalPreferences } from '@/components/medical-ui/MedicalPreferences';
import styles from './customer.module.css';

export function PriceBreakdown({ offer, tier }: { offer: Offer; tier: ServiceTier }) {
  const { t, lang } = useMedicalPreferences();
  const chosen = offer.tiers[tier];
  return <dl className={styles.facts} aria-label={t('Price breakdown', 'মূল্যের হিসাব')}>
    <div><dt>{t('Medical centre fee (official)', 'মেডিকেল সেন্টারের ফি (সরকারি/কেন্দ্র)')}</dt><dd>{money(offer.estimatedMedicalMinor, lang)}</dd></div>
    <div><dt>{t('Wafid slip, USD ' + offer.slipUsd + ' at ৳' + offer.usdToBdtMinor / 100, 'Wafid স্লিপ, ' + offer.slipUsd + ' ডলার, প্রতি ডলার ৳' + offer.usdToBdtMinor / 100)}</dt><dd>{money(offer.estimatedAppointmentMinor, lang)}</dd></div>
    <div><dt>{t('PROBASH LINK service fee', 'PROBASH LINK সার্ভিস ফি')} · {t(...tierNames[tier])}</dt><dd>{money(chosen.serviceFeeMinor, lang)}</dd></div>
    <div><dt><strong>{t('Total', 'মোট')}</strong></dt><dd><strong>{money(chosen.totalMinor, lang)}</strong></dd></div>
  </dl>;
}

export function PackageInfo({ offer }: { offer: Offer }) {
  const { t, lang } = useMedicalPreferences();
  return <details className={styles.details}><summary>{t('View the price breakdown', 'মূল্যের হিসাব দেখুন')}</summary>
    <PriceBreakdown offer={offer} tier="normal"/>
    <p>{t('Premium service adds ' , 'প্রিমিয়াম সেবায় সার্ভিস ফি ')}{money(offer.tiers.premium.serviceFeeMinor, lang)}{t(' instead of the normal service fee. Only the service fee can be paid later, and only the service fee is refunded if the result is unfit.', '। শুধু সার্ভিস ফি পরে দেওয়া যায়, আর ফলাফল Unfit হলে শুধু সার্ভিস ফি ফেরত হয়।')}</p>
  </details>;
}

export default function Landing({ offer, open, busy }: { offer: Offer; open: (view: View) => void; busy: boolean }) {
  const { t, lang } = useMedicalPreferences();
  return <>
    <section className={styles.hero} aria-labelledby="customer-title">
      <div className={styles.heroText}>
        <p className={styles.heroKicker}><Stethoscope aria-hidden="true" size={19}/> {t('For passengers going to Saudi Arabia', 'সৌদিগামী যাত্রীদের জন্য')}</p>
        <h1 id="customer-title">{t('Saudi Arabia', 'সৌদি আরবের')} <span>{t('medical service', 'মেডিকেল সেবা')}</span></h1>
        <p className={styles.heroDescription}>{t('Choose your service area and apply online. See your payment and order updates in one place.', 'সেবার এলাকা বেছে অনলাইনে আবেদন করুন। একই জায়গায় পেমেন্ট ও অর্ডারের খবর দেখুন।')}</p>
        <button type="button" className={styles.primary} onClick={() => open('apply')} disabled={busy}>{t('Apply for a medical test', 'মেডিকেলের আবেদন করুন')} <ArrowRight aria-hidden="true" size={20}/></button>
      </div>
      <div className={styles.heroVisual}>
        <picture>
          <source media="(max-width: 42rem)" srcSet="/medical/medical-hero-small.webp 600w, /medical/medical-hero.webp 1200w" sizes="100vw"/>
          <Image src="/medical/medical-hero.webp" alt="" width={1200} height={800} fetchPriority="high" loading="eager" unoptimized/>
        </picture>
      </div>
    </section>
    <nav className={styles.portalActions} aria-label={t('Customer actions', 'গ্রাহকের কাজ')}>
      <button type="button" onClick={() => open('orders')} disabled={busy}>
        <span className={styles.actionIcon}><ClipboardList aria-hidden="true" size={21}/></span>
        {t('View my orders', 'আমার অর্ডার দেখুন')} <ArrowUpRight aria-hidden="true" size={18}/>
      </button>
      <button type="button" onClick={() => open('support')} disabled={busy}>
        <span className={styles.actionIcon}><CircleHelp aria-hidden="true" size={21}/></span>
        {t('Get help', 'সাহায্য নিন')} <ArrowUpRight aria-hidden="true" size={18}/>
      </button>
    </nav>
    <div className={styles.landingDetails}>
      <aside className={styles.package} aria-label={t('Medical package', 'মেডিকেল প্যাকেজ')}>
        <p className={styles.packageLabel}><CalendarDays aria-hidden="true" size={18}/> {t('Total with normal service', 'নরমাল সেবায় মোট')}</p>
        <strong>{money(offer.tiers.normal.totalMinor, lang)}</strong>
        <p>{t('Help with the medical test and appointment at the center. Home service, sample collection and travel costs are not included in this price.', 'সেন্টারে মেডিকেল ও অ্যাপয়েন্টমেন্টের সহায়তা। বাসায় সেবা, নমুনা সংগ্রহ ও যাতায়াতের খরচ এই মূল্যের বাইরে।')}</p>
        <PackageInfo offer={offer} />
      </aside>
      <section className={styles.how} aria-labelledby="customer-guide">
        <h2 id="customer-guide">{t('How to apply', 'যেভাবে আবেদন করবেন')}</h2>
        <ol role="list">
          <li><span className={styles.guideIcon}><MapPin aria-hidden="true" size={21}/></span><div><strong>{t('Enter your details', 'আপনার তথ্য দিন')}</strong><p>{t('Select your name, mobile number and area.', 'নাম, মোবাইল ও এলাকা নির্বাচন করুন।')}</p></div></li>
          <li><span className={styles.guideIcon}><Stethoscope aria-hidden="true" size={21}/></span><div><strong>{t('Choose a service', 'সেবা বেছে নিন')}</strong><p>{t('See whether service is available at the center or at home.', 'কেন্দ্রে বা বাসায় সেবার প্রাপ্যতা দেখুন।')}</p></div></li>
          <li><span className={styles.guideIcon}><ClipboardList aria-hidden="true" size={21}/></span><div><strong>{t('Review and confirm', 'দেখে নিশ্চিত করুন')}</strong><p>{t('Check the cost, apply, and keep your order number.', 'খরচ মিলিয়ে আবেদন করুন ও অর্ডার নম্বর সংরক্ষণ করুন।')}</p></div></li>
        </ol>
      </section>
    </div>
  </>;
}
