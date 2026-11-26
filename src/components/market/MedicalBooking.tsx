'use client';

import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, Camera, Check, ChevronDown, ChevronRight, CircleHelp, ClipboardList, IdCard, ReceiptText, SquareUser, Stethoscope, type LucideIcon } from 'lucide-react';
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

type BookingOffer = { packageMinor: number; estimatedMedicalMinor: number; estimatedAppointmentMinor: number; tiers: Record<'normal' | 'premium', { serviceFeeMinor: number; totalMinor: number }> };
export default function MedicalBooking({ offer, payments }: { offer: BookingOffer; payments: boolean }) {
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
  // Conversion copy (owner, 26 Nov 2026: "আরও সুন্দর ও অর্ডার পাওয়ার জন্য অপ্তিমাইজ"). Every promise is a fact of the
  // portal flow: pay now or later (OrderForm), no upload at application (OrderActivity), order tracking (?view=orders).
  const assurances = [
    t('সার্ভিস ফি এখন বা পরে, আপনার সুবিধামতো', 'Service fee now or later, as you prefer'),
    t('ফলাফল Unfit হলে সার্ভিস ফি পুরোটা ফেরত', 'Unfit result: service fee refunded in full'),
    t('আবেদনের সময় কোনো কাগজ আপলোড করতে হয় না', 'No documents to upload when you apply'),
    t('অর্ডার নম্বর দিয়ে অগ্রগতি দেখুন', 'Track progress with your order number'),
  ];
  const price = money(offer.packageMinor, lang);
  const normalFee = money(offer.tiers.normal.serviceFeeMinor, lang), premiumFee = money(offer.tiers.premium.serviceFeeMinor, lang);
  const centreFee = money(offer.estimatedMedicalMinor, lang), slipFee = money(offer.estimatedAppointmentMinor, lang);
  const faq = [
    { q: t('টাকা কি এখনই দিতে হবে?', 'Do I have to pay right away?'), a: t('আগে শুধু Wafid স্লিপের টাকা (১০ ডলার, ৳১,২৫০) দিতে হয়। মেডিকেল সেন্টারের ফি পরীক্ষার দিন কেন্দ্রে দেবেন। PROBASH LINK-এর সার্ভিস ফি এখন বা পরে, আপনার পছন্দমতো।', 'Only the Wafid slip (USD 10, ৳1,250) is paid upfront. The centre fee is paid at the centre on the day of the test. The PROBASH LINK service fee can be paid now or later, as you prefer.') },
    { q: t('কাগজপত্র কীভাবে জমা দেব?', 'How do I hand in my documents?'), a: t('আবেদনের সময় কিছু আপলোড করতে হয় না। নির্ধারিত পার্টনার পাসপোর্টের স্ক্যান কপি ও প্রয়োজনীয় ছবি সংগ্রহ করবেন।', 'Nothing is uploaded when you apply. The assigned partner collects the passport scan copy and the photos needed.') },
    { q: t('অ্যাপয়েন্টমেন্ট কবে হবে?', 'When is my appointment?'), a: t('কেন্দ্র সময় নিশ্চিত করার পর অ্যাপয়েন্টমেন্ট জানা যাবে। এখন নির্দিষ্ট দিনের নিশ্চয়তা নেই। পরিবর্তন বা বাতিলের জন্য অর্ডার থেকে সহায়তা নিন।', 'You will learn the appointment time after the center confirms it. A specific day is not guaranteed yet. To change or cancel, get help from your order.') },
    { q: t('আবেদনের পর অগ্রগতি কোথায় দেখব?', 'Where do I follow my order?'), a: t('“আমার অর্ডার দেখুন” থেকে আপনার অর্ডারের প্রতিটি ধাপ দেখতে পারবেন।', 'Open “View my orders” to see every stage of your order.') },
    { q: t('ফলাফল Unfit হলে কী হবে?', 'What if the result is unfit?'), a: t('PROBASH LINK-এর সার্ভিস ফি পুরোটা ফেরত দেওয়া হয়। সেন্টার ও Wafid-এর ফি তাদের নিয়মে, সেগুলো ফেরতযোগ্য নয়। পরের ধাপের পরামর্শ বিনামূল্যে।', 'The PROBASH LINK service fee is refunded in full. The centre and Wafid fees follow their own rules and are not refundable. Advice on the next step is free.') },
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
      <p className={s.priceChip}><span>{t('নরমাল সেবায় মোট', 'Total with normal service')}</span><strong>{price}</strong></p>
      <ul role="list" className={s.assure}>{assurances.map(text => <li key={text}><Check size={18} aria-hidden="true"/>{text}</li>)}</ul>
      <figure className={'pl-pagehead__art ' + s.art}><span className={s.photo}>
        <Image src="/medical/medical-hero.webp" alt="" fill unoptimized loading="eager" fetchPriority="high" sizes="(min-width:1200px) 450px, (min-width:900px) 40vw, 100vw"/>
      </span></figure>
    </div></div></section>

    <div className={'mk-wrap ' + s.body}>
      <div className={s.overview}>
        <section className={'pl-card ' + s.price} aria-labelledby="medical-price-title">
          <h2 id="medical-price-title" className={s.priceLabel}>{t('নরমাল সেবায় মোট', 'Total with normal service')}</h2>
          <p className={s.amount}>{price}</p>
          <p className={s.priceNote}>{t('মেডিকেল সেন্টারের ফি ', 'Medical centre fee ')}{centreFee}{t(' + Wafid স্লিপ (১০ ডলার, প্রতি ডলার ৳১২৫) ', ' + Wafid slip (USD 10 at ৳125) ')}{slipFee}{t(' + PROBASH LINK সার্ভিস ফি ', ' + PROBASH LINK service fee ')}{normalFee}{t('। প্রিমিয়াম সেবায় সার্ভিস ফি ', '. Premium service fee ')}{premiumFee}{t('।', '.')}</p>
          <p className={s.payLine}><Check size={18} aria-hidden="true"/>{t('আগে শুধু Wafid স্লিপ ফি; সেন্টারের ফি কেন্দ্রে, সার্ভিস ফি চাইলে পরে।', 'Only the Wafid slip fee upfront; the centre fee at the centre, the service fee can wait.')}</p>
          <Link className={'pl-btn pl-btn--primary ' + s.priceCta} href={portal()}>{t('এখনই আবেদন করুন', 'Apply now')}<ArrowRight aria-hidden="true"/></Link>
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

      <section className={s.block} aria-labelledby="medical-faq-title">
        <h2 id="medical-faq-title" className="pl-h2">{t('সাধারণ প্রশ্ন', 'Common questions')}</h2>
        <div className="pl-faq">{faq.map(item => <details key={item.q}>
          <summary><CircleHelp aria-hidden="true"/><span>{item.q}</span><ChevronDown aria-hidden="true"/></summary><p>{item.a}</p>
        </details>)}</div>
      </section>

      <section className={s.final} aria-labelledby="medical-final-title">
        <h2 id="medical-final-title">{t('সৌদি যাওয়ার মেডিকেল আজই শুরু করুন', 'Start your Saudi medical today')}</h2>
        <p>{t('অনলাইনে আবেদন করুন, পেমেন্ট এখন বা পরে।', 'Apply online and pay now or later.')}</p>
        <div className={s.finalActions}>
          <Link className="pl-btn pl-btn--primary" href={portal()}>{t('এখনই আবেদন করুন', 'Apply now')}<ArrowRight aria-hidden="true"/></Link>
          <Link className={s.finalLink} href={portal('orders')}>{t('আমার অর্ডার দেখুন', 'View my orders')}</Link>
        </div>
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

    {/* Phones: the next action stays in reach while reading; it stops at the end of the page content. */}
    <div className={s.stickyBar}>
      <span><small>{t('নরমাল সেবায় মোট', 'Total with normal service')}</small><strong>{price}</strong></span>
      <Link className="pl-btn pl-btn--primary" href={portal()}>{t('আবেদন করুন', 'Apply')}</Link>
    </div>
  </div>;
}
