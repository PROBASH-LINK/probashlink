'use client';

import Link from 'next/link';
import { ArrowRight, ChevronRight, CircleHelp, ClipboardList, ReceiptText } from 'lucide-react';
import { useMarket } from './navigation';
import { useMarketContact } from './MarketContactContext';
import { SupportCrumb } from './SupportCommon';
import { WhatsAppMark } from './MarketIcons';
import { saudiServices } from './saudi-hub';
import s from './saudi-hub.module.css';

// The Saudi Hub page (owner, 27 Nov 2026): the five pre-departure services in journey order. The Medical card opens
// the existing public Medical page; the others are announced with their public price and, where a customer contact is
// configured, a WhatsApp entry, until each has its own flow. Nothing here takes an order or a payment.
export default function SaudiHub({ medicalFromMinor, payments }: { medicalFromMinor: number; payments: boolean }) {
  const { t, lang, href } = useMarket();
  const contact = useMarketContact();
  const services = saudiServices({ t, lang, href, medicalFromMinor });
  const numerals = [t('১', '1'), t('২', '2'), t('৩', '3'), t('৪', '4'), t('৫', '5')];
  const portal = (view?: 'orders' | 'support') => href('/medical/customer', { lang, view });
  return <div className={s.page}>
    <section className={'pl-pagehead ' + s.head} data-variant="hub"><div className="mk-wrap"><div className={'pl-pagehead__inner ' + s.headInner}>
      <SupportCrumb label={t('সৌদি হাব', 'Saudi Hub')}/>
      <p className={s.kicker}>{t('সৌদিগামী যাত্রীদের জন্য', 'For passengers going to Saudi Arabia')}</p>
      <h1>{t('সৌদি হাব', 'Saudi Hub')}</h1>
      <p className="pl-lead">{t('সৌদি যাওয়ার আগের পাঁচটি কাজ এক জায়গায়: মেডিকেল থেকে যাত্রার প্রস্তুতি পর্যন্ত। সরকারি খরচ আলাদা দেখানো হয়, আমাদের সার্ভিস ফি দুই স্তরে।', 'The five things to do before you leave for Saudi Arabia, in one place: from the medical test to your departure. Official costs are shown separately; our service fee comes in two levels.')}</p>
      <div className={s.actions}>
        <Link className="pl-btn pl-btn--primary" href={href('/medical-booking')}>{t('মেডিকেল দিয়ে শুরু করুন', 'Start with the medical test')}<ArrowRight aria-hidden="true"/></Link>
        <Link className="pl-btn pl-btn--secondary" href={portal('orders')}><ClipboardList aria-hidden="true"/>{t('আমার অর্ডার দেখুন', 'View my orders')}</Link>
      </div>
    </div></div></section>

    <div className={'mk-wrap ' + s.body}>
      <section className={s.block} aria-labelledby="hub-services-title">
        <div className={s.blockHead}>
          <h2 id="hub-services-title" className="pl-h2">{t('যাত্রার ধাপ অনুযায়ী সেবা', 'Services in journey order')}</h2>
          <p>{t('যে ধাপে আছেন সেখান থেকে শুরু করুন। প্রতিটি সেবার দাম আলাদা, একসাথে নেওয়ার বাধ্যবাধকতা নেই।', 'Start from the step you are at. Each service is priced on its own; nothing has to be taken together.')}</p>
        </div>
        <ol role="list" className={s.services}>{services.map((service, index) => <li key={service.id} id={service.id} className={s.service} data-open={service.open}>
          <span className={s.mark} aria-hidden="true">{numerals[index]}</span>
          <span className={s.icon} aria-hidden="true"><service.Icon size={24}/></span>
          <div className={s.serviceBody}>
            <h3>{service.name}{!service.open && <span className={s.soon}>{t('শীঘ্রই', 'Soon')}</span>}</h3>
            <p className={s.detail}>{service.detail}</p>
            <p className={s.price}>{service.price}</p>
            {service.open
              ? <Link className={'pl-btn pl-btn--primary ' + s.cta} href={service.href}>{t('বিস্তারিত ও আবেদন', 'Details and apply')}<ArrowRight aria-hidden="true"/></Link>
              : contact
                ? <Link className={'pl-btn pl-btn--secondary ' + s.cta} href={href('/contact', { topic: service.id })}><WhatsAppMark size={20}/>{t('WhatsApp-এ জানুন', 'Ask on WhatsApp')}</Link>
                : <p className={s.soonNote}>{t('এই সেবা চালু হলে এখানেই আবেদন করা যাবে।', 'You will be able to apply here once this service opens.')}</p>}
          </div>
        </li>)}</ol>
      </section>

      <section className={s.block} aria-labelledby="hub-how-title">
        <h2 id="hub-how-title" className="pl-h2">{t('যেভাবে কাজ করে', 'How it works')}</h2>
        <ol role="list" className={s.how}>
          {[
            [t('অনলাইনে আবেদন', 'Apply online'), t('নাম, মোবাইল ও এলাকা দিন; কাগজ আপলোড করতে হয় না।', 'Give your name, mobile number and area; no documents to upload.')],
            [t('সরকারি খরচ আলাদা', 'Official costs separate'), t('সরকারি ও কেন্দ্রের ফি রসিদে আলাদা লাইনে; আমাদের সার্ভিস ফি নরমাল বা প্রিমিয়াম।', 'Official and centre fees are separate lines on the receipt; our service fee is normal or premium.')],
            [t('অগ্রগতি দেখুন', 'Follow the progress'), t('অর্ডার নম্বর দিয়ে প্রতিটি ধাপ দেখুন, WhatsApp-এ খবর পান।', 'See every stage with your order number and get updates on WhatsApp.')],
          ].map(([title, text], index) => <li key={title}><span className={s.howMark} aria-hidden="true">{numerals[index]}</span><h3>{title}</h3><p>{text}</p></li>)}
        </ol>
      </section>

      <nav className={s.help} aria-label={t('গ্রাহকের কাজ', 'Customer actions')}>
        <Link className={s.helpCard} href={portal('orders')}>
          <span className={s.helpIcon} aria-hidden="true"><ClipboardList size={22}/></span><span>{t('আমার অর্ডার দেখুন', 'View my orders')}</span><ChevronRight size={20} aria-hidden="true"/>
        </Link>
        {payments && <Link className={s.helpCard} href="/medical/finance/customer">
          <span className={s.helpIcon} aria-hidden="true"><ReceiptText size={22}/></span><span>{t('আমার পেমেন্ট ও রসিদ', 'My payments and receipts')}</span><ChevronRight size={20} aria-hidden="true"/>
        </Link>}
        <Link className={s.helpCard} href={portal('support')}>
          <span className={s.helpIcon} aria-hidden="true"><CircleHelp size={22}/></span><span>{t('সাহায্য নিন', 'Get help')}</span><ChevronRight size={20} aria-hidden="true"/>
        </Link>
      </nav>
    </div>
  </div>;
}
