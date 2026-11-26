'use client';

import Image from 'next/image';
import Link from 'next/link';
import { Camera, ChevronRight, CircleHelp, ClipboardList, IdCard, ReceiptText, SquareUser, Stethoscope, type LucideIcon } from 'lucide-react';
import { money } from '@/app/medical/customer/portal-api';
import { documentLabels } from '@/app/medical/document-labels';
import type { DocumentKind } from '@/lib/medical/task';
import { useMarket } from './navigation';
import { SupportCrumb } from './SupportCommon';
import s from './medical-booking.module.css';

// Public page for the Saudi medical service (owner, 26 Nov 2026). It explains the service and every action opens the
// Medical customer portal (/medical/customer), the one booking flow. The copy is the portal's own, byte for byte.

// The three documents the assigned partner collects, in the Medical order (requiredDocumentKinds in src/lib/medical/task.ts).
const documents: { kind: DocumentKind; Icon: LucideIcon }[] = [
  { kind: 'passport_scan', Icon: IdCard },
  { kind: 'passport_size_photo', Icon: SquareUser },
  { kind: 'guided_camera_photo', Icon: Camera },
];

export default function MedicalBooking({ offer, payments }: { offer: { packageMinor: number }; payments: boolean }) {
  const { t, href, lang } = useMarket();
  // The portal reads ?lang= (src/app/medical/customer/page.tsx), so both languages are passed explicitly.
  const portal = (view?: 'orders' | 'support') => href('/medical/customer', { lang, view });
  const numerals = [t('১', '1'), t('২', '2'), t('৩', '3'), t('৪', '4')];
  const steps = [
    { title: t('আপনার তথ্য দিন', 'Enter your details'), text: t('নাম, মোবাইল ও এলাকা নির্বাচন করুন।', 'Select your name, mobile number and area.') },
    { title: t('সেবা বেছে নিন', 'Choose a service'), text: t('কেন্দ্রে বা বাসায় সেবার প্রাপ্যতা দেখুন।', 'See whether service is available at the center or at home.') },
    { title: t('দেখে নিশ্চিত করুন', 'Review and confirm'), text: t('খরচ মিলিয়ে আবেদন করুন ও অর্ডার নম্বর সংরক্ষণ করুন।', 'Check the cost, apply, and keep your order number.') },
  ];
  // The customer-facing order stages (src/app/medical/customer/MedicalProgress.tsx).
  const stages = [
    t('আবেদন সম্পন্ন', 'Application completed'), t('মেডিকেল প্রক্রিয়াধীন', 'Medical processing'),
    t('ফলাফলের অপেক্ষায়', 'Awaiting result'), t('ফলাফল প্রকাশিত', 'Result published'),
  ];

  return <div className={s.page}>
    <section className={'pl-pagehead ' + s.head} data-variant="medical"><div className="mk-wrap"><div className={'pl-pagehead__inner ' + s.headInner}>
      <SupportCrumb label={t('মেডিকেল', 'Medical')}/>
      <p className={s.kicker}><span className={s.kickerIcon} aria-hidden="true"><Stethoscope size={18}/></span>{t('সৌদিগামী যাত্রীদের জন্য', 'For passengers going to Saudi Arabia')}</p>
      <h1>{t('সৌদি আরবের মেডিকেল সেবা', 'Saudi Arabia medical service')}</h1>
      <p className="pl-lead">{t('সেবার এলাকা বেছে অনলাইনে আবেদন করুন। একই জায়গায় পেমেন্ট ও অর্ডারের খবর দেখুন।', 'Choose your service area and apply online. See your payment and order updates in one place.')}</p>
      <div className={s.actions}>
        <Link className="pl-btn pl-btn--primary" href={portal()}>{t('মেডিকেলের আবেদন করুন', 'Apply for a medical test')}</Link>
        <Link className="pl-btn pl-btn--secondary" href={portal('orders')}><ClipboardList aria-hidden="true"/>{t('আমার অর্ডার দেখুন', 'View my orders')}</Link>
      </div>
      <figure className={'pl-pagehead__art ' + s.art}><span className={s.photo}>
        <Image src="/medical/medical-hero.webp" alt="" fill unoptimized loading="eager" fetchPriority="high" sizes="(min-width:1200px) 450px, (min-width:900px) 40vw, 100vw"/>
      </span></figure>
    </div></div></section>

    <div className={'mk-wrap ' + s.body}>
      <div className={s.overview}>
        <section className={'pl-card ' + s.price} aria-labelledby="medical-price-title">
          <h2 id="medical-price-title" className={s.priceLabel}>{t('প্রস্তাবিত প্যাকেজ মূল্য', 'Proposed package price')}</h2>
          <p className={s.amount}>{money(offer.packageMinor, lang)}</p>
          <p className={s.priceNote}>{t('সেন্টারে মেডিকেল ও অ্যাপয়েন্টমেন্টের সহায়তা। বাসায় সেবা, নমুনা সংগ্রহ ও যাতায়াতের খরচ এই মূল্যের বাইরে।', 'Help with the medical test and appointment at the center. Home service, sample collection and travel costs are not included in this price.')}</p>
        </section>
        <section className={s.block} aria-labelledby="medical-steps-title">
          <h2 id="medical-steps-title" className="pl-h2">{t('যেভাবে আবেদন করবেন', 'How to apply')}</h2>
          <ol role="list" className={s.steps}>{steps.map((step, index) => <li key={step.title}>
            <span className={s.stepMark} aria-hidden="true">{numerals[index]}</span><h3>{step.title}</h3><p>{step.text}</p>
          </li>)}</ol>
        </section>
      </div>

      <section className={s.block} aria-labelledby="medical-needs-title">
        <div className={s.blockHead}>
          <h2 id="medical-needs-title" className="pl-h2">{t('যা লাগবে', 'What you need')}</h2>
          <p>{t('নির্ধারিত পার্টনার পাসপোর্টের স্ক্যান কপি, পাসপোর্ট সাইজের ছবি ও নির্দেশিত ছবি (সরাসরি ক্যামেরা বা গ্যালারি থেকে) সংগ্রহ করবেন। আবেদন করার সময় নথি আপলোড করতে হয় না।', 'The assigned partner will collect a scanned copy of your passport, a passport-size photo and the photos they ask for (taken live with the camera or from the gallery). You do not need to upload documents when you apply.')}</p>
        </div>
        <ul role="list" className={s.documents}>{documents.map(({ kind, Icon }) => <li key={kind}>
          <span className={s.icon} aria-hidden="true"><Icon size={22}/></span><span>{t(documentLabels[kind].bn, documentLabels[kind].en)}</span>
        </li>)}</ul>
      </section>

      <section className={s.block} aria-labelledby="medical-after-title">
        <h2 id="medical-after-title" className="pl-h2">{t('আবেদনের পর', 'After you apply')}</h2>
        <ol role="list" className={s.track}>{stages.map((stage, index) => <li key={stage}>
          <span className={s.trackMark} aria-hidden="true">{numerals[index]}</span><span>{stage}</span>
        </li>)}</ol>
      </section>

      <nav className={s.help} aria-label={t('গ্রাহকের কাজ', 'Customer actions')}>
        {payments && <Link className={s.helpCard} href="/medical/finance/customer">
          <span className={s.icon} aria-hidden="true"><ReceiptText size={22}/></span><span>{t('আমার পেমেন্ট ও রসিদ', 'My payments and receipts')}</span><ChevronRight size={20} aria-hidden="true"/>
        </Link>}
        <Link className={s.helpCard} href={portal('support')}>
          <span className={s.icon} aria-hidden="true"><CircleHelp size={22}/></span><span>{t('সাহায্য নিন', 'Get help')}</span><ChevronRight size={20} aria-hidden="true"/>
        </Link>
      </nav>
    </div>
  </div>;
}
