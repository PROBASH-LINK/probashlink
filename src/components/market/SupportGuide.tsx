'use client';

import Link from 'next/link';
import Image from 'next/image';
import { ArrowRight, BriefcaseBusiness, Building2, ClipboardList, FileText, GraduationCap, ListChecks, MessageCircle, Network, Search, UserRound, Users } from 'lucide-react';
import { useMarket } from './navigation';
import { contactSelection, ContactBanner, PreviewLabel, Questions, SupportCrumb, type Question } from './SupportCommon';
import s from './support.module.css';

const customerQuestions: Question[] = [
  { question: ['আবেদন কীভাবে করব?', 'How do I apply?'], answer: ['এজেন্সির প্রোফাইলে অফিস ও নিবন্ধনের তথ্য দেখুন। আবেদন পাঠানোর আগে তাদের প্রকাশিত উৎস থেকে আবেদন পদ্ধতি ও কাজের প্রাপ্যতা নিশ্চিত করুন। এই ওয়েবসাইটে গ্রাহকের আবেদন জমা হয় না।', 'Check the agency’s office and registration details. Confirm its current application process and availability through its published sources. This website does not accept customer applications.'] },
  { question: ['খরচ কোথায় জানব?', 'Where can I ask about costs?'], answer: ['নির্বাচিত সেবার খরচ ও শর্ত সংশ্লিষ্ট এজেন্সির প্রকাশিত উৎস থেকে যাচাই করুন।', 'Verify costs and terms for the selected service through the agency’s published sources.'] },
  { question: ['একাধিক কাজে আগ্রহ থাকলে?', 'What if several jobs interest me?'], answer: ['প্রতিটি কাজের দেশ, প্রয়োজনীয় প্রস্তুতি ও সংশ্লিষ্ট এজেন্সির তথ্য আলাদাভাবে দেখুন।', 'Compare the destination, preparation and agencies for each type of work.'] },
  { question: ['এজেন্সির পরিচয় কীভাবে জানব?', 'How do I check an agency’s identity?'], answer: ['এজেন্সি ডিরেক্টরিতে প্রোফাইল খুলুন। পরিচিতি, অফিস ও লাইসেন্সের তথ্য দেখুন। তথ্য অসম্পূর্ণ হলে আলোচনায় তার উৎস ও মেয়াদ জানতে চান।', 'Open a profile in the directory to see its identity, office and licence details. Where information is incomplete, ask for its source and validity.'] },
  { question: ['সহায়তা কোথায় পাব?', 'Where can I find help?'], answer: ['সাধারণ প্রশ্নের উত্তর সহায়তা পাতায় দেখুন। নির্দিষ্ট কাজের জন্য সংশ্লিষ্ট এজেন্সির তথ্য দেখুন।', 'Read the Help page for common questions. Check the relevant agency’s details for a specific service.'] },
];

const agencyQuestions: Question[] = [
  { question: ['প্রতিষ্ঠানের তথ্য কীভাবে দেব?', 'How do I provide agency details?'], answer: ['এজেন্সি হিসেবে যুক্ত হোন পাতায় প্রতিষ্ঠান ও সেবার তথ্য লিখে পর্যালোচনার ধাপে দেখুন। লোকাল ডেমোতে সংরক্ষণ সফল হলে পর্যালোচনাধীন আবেদনের রসিদ দেখবেন।', 'Open Join as an agency, enter your organisation and service details, then review them. After a successful local save, the demo shows a pending-review application receipt.'] },
  { question: ['আবেদন করলেই কি প্রোফাইল প্রকাশিত হবে?', 'Will an application publish a profile?'], answer: ['প্রোফাইল প্রকাশের আগে প্রতিষ্ঠান ও সেবার তথ্য পর্যালোচনা প্রয়োজন।', 'The organisation and service information needs review before a profile can be published.'] },
  { question: ['গ্রাহক এজেন্সির তথ্য কোথায় পাবেন?', 'Where can customers find agency information?'], answer: ['প্রোফাইল প্রকাশিত হলে গ্রাহক এজেন্সি ডিরেক্টরিতে অফিস, নিবন্ধন ও সেবার তথ্য দেখতে পারবেন।', 'Once a profile is published, customers can find its office, registration and service information in the directory.'] },
];

export default function SupportGuide() {
  const { t, href, params } = useMarket();
  const selection = contactSelection(params);
  const agency = params.get('tab') === 'agency';
  const travel = selection.type === 'travel';
  const steps = agency ? [
    { icon: Building2, title: t('প্রতিষ্ঠানের পরিচয় দিন', 'Introduce your agency'), text: t('প্রতিষ্ঠানের নাম, ধরন ও অফিসের তথ্য প্রস্তুত করুন।', 'Prepare your organisation name, type and office information.'), url: '/agency-join' },
    { icon: ClipboardList, title: t('সেবার তথ্য দিন', 'Describe your services'), text: t('আপনার সেবার সঙ্গে সম্পর্কিত দেশ ও কাজ বেছে নিন।', 'Choose the destinations and work relevant to your services.'), url: '/agency-join' },
    { icon: ListChecks, title: t('তথ্য পর্যালোচনা করুন', 'Review your details'), text: t('আবেদনের সারাংশ মিলিয়ে দেখুন ও পরবর্তী ধাপ জানুন।', 'Review the application summary and learn about the next step.'), url: '/agency-join' },
  ] : travel ? [
    { icon: Search, title: t('ভ্রমণসেবার তালিকা দেখুন', 'Browse travel services'), text: t('গন্তব্য ও সেবার তথ্য মিলিয়ে দেখুন।', 'Check the destination and service details.'), url: '/jobs' },
    { icon: Building2, title: t('ট্রাভেল এজেন্সির তথ্য দেখুন', 'Check travel agency details'), text: t('এজেন্সির অফিস ও নিবন্ধনের তথ্য দেখুন।', 'Review the agency’s office and registration details.'), url: '/agencies' },
    { icon: ListChecks, title: t('সেবার শর্ত যাচাই করুন', 'Confirm service terms'), text: t('প্রাপ্যতা, খরচ ও বুকিংয়ের শর্ত এজেন্সির প্রকাশিত উৎস থেকে যাচাই করুন।', 'Confirm availability, cost and booking terms through the agency’s published sources.'), url: '/contact' },
  ] : [
    { icon: Search, title: t('দেশ ও কাজ খুঁজুন', 'Find a country and work'), text: t('আপনার দক্ষতা ও আগ্রহ অনুযায়ী পছন্দের দেশ ও কাজ দেখুন।', 'Explore countries and types of work that fit your skills and interests.'), url: '/jobs' },
    { icon: Building2, title: t('এজেন্সির তথ্য দেখুন', 'Get to know an agency'), text: t('সংশ্লিষ্ট কাজের সঙ্গে যুক্ত এজেন্সির প্রোফাইল ও সেবার তথ্য দেখুন।', 'Review the profile and services of an agency linked to the work.'), url: '/agencies' },
    { icon: ListChecks, title: t('আবেদনের আগে যাচাই করুন', 'Check before applying'), text: t('নির্দিষ্ট কাজের বর্তমান প্রাপ্যতা, শর্ত ও আবেদন পদ্ধতি আলাদাভাবে যাচাই করুন।', 'Confirm current availability, terms and application steps for the specific work.'), url: '/terms' },
  ];
  const checklist = agency ? [
    { icon: Building2, title: t('পরিচয়', 'Identity'), line: t('প্রতিষ্ঠানের পূর্ণ নাম ও ধরন মিলিয়ে নিন।', 'Check the full organisation name and type.') },
    { icon: BriefcaseBusiness, title: t('সেবা', 'Services'), line: t('দেশ ও কাজের কোন ধরনের সেবা দিতে পারবেন ঠিক করুন।', 'Identify the destinations and services you can support.') },
    { icon: UserRound, title: t('যোগাযোগ', 'Contact'), line: t('যোগাযোগের দায়িত্বে থাকা ব্যক্তির অফিসের তথ্য প্রস্তুত রাখুন।', 'Have office contact details for your designated person ready.') },
  ] : travel ? [
    { icon: BriefcaseBusiness, title: t('গন্তব্য ও সেবা', 'Destination and service'), line: t('গন্তব্য, পছন্দের সময় ও প্রয়োজনীয় সেবার তথ্য গুছিয়ে রাখুন।', 'Have your destination, preferred dates and required service ready.') },
    { icon: FileText, title: t('সেবার শর্ত', 'Service terms'), line: t('কাগজপত্র, খরচ ও বাতিলের শর্ত এজেন্সির মাধ্যমে নিশ্চিত করুন।', 'Confirm documents, cost and cancellation terms with the agency.') },
    { icon: Building2, title: t('এজেন্সি', 'Agency'), line: t('সেবা নেওয়ার আগে এজেন্সির অফিস ও নিবন্ধন যাচাই করুন।', 'Check the agency’s office and registration before arranging the service.') },
  ] : [
    { icon: GraduationCap, title: t('দক্ষতা', 'Skills'), line: t('আপনার কাজের অভিজ্ঞতা, দক্ষতা ও যোগ্যতা গুছিয়ে নিন।', 'Think about your work experience, skills and qualifications.') },
    { icon: FileText, title: t('প্রয়োজনীয় তথ্য', 'Information to prepare'), line: t('পছন্দের দেশ ও কাজ নিয়ে কী জানতে চান, লিখে রাখুন।', 'List what you want to know about the country and work.') },
    { icon: Network, title: t('প্রক্রিয়া', 'Process'), line: t('দেশ, কাজ ও এজেন্সির তথ্য দেখে পরবর্তী ধাপ নিয়ে কথা বলুন।', 'Review the country, work and agency before discussing next steps.') },
  ];

  return <>
    <section className={s.guideHero}>
      <Image src="/market/guidance.webp" alt={t('পরামর্শদাতার সঙ্গে কাজের বিষয়ে আলোচনার প্রতীকী ছবি', 'Illustration of a work consultation')} fill sizes="(max-width: 660px) 100vw, 55vw" priority />
      <div className={s.heroVeil} />
      <div className={`mk-wrap ${s.guideIntro}`}><PreviewLabel /><SupportCrumb label={t('যেভাবে কাজ করে', 'How it works')}/>
        <h1>{t('আপনার পরবর্তী পদক্ষেপ,', 'Your next step,')}<br/><em>{t('সহজ করে জানুন।', 'made clear.')}</em></h1>
        <p>{t('PROBASH LINK কীভাবে কাজ করে, কোথা থেকে শুরু করবেন এবং সাধারণ প্রশ্নের উত্তর জানুন।', 'Learn how PROBASH LINK works, where to start and how to find answers.')}</p>
      </div>
    </section>
    <div className={`mk-wrap ${s.guideBody}`}>
      <nav className={s.audiences} aria-label={t('নির্দেশিকার ধরন','Guidance for')}>
        <Link aria-current={!agency ? 'page' : undefined} href={href('/how-it-works', selection)}><UserRound size={21}/>{t('গ্রাহকদের জন্য', 'For customers')}</Link>
        <Link aria-current={agency ? 'page' : undefined} href={href('/how-it-works',{ ...selection, tab: 'agency' })}><Users size={21}/>{t('এজেন্সির জন্য', 'For agencies')}</Link>
      </nav>
      <ol className={s.steps}>{steps.map((step, i) => <li key={step.title} className="mk-card">
        <span className={s.stepNo} aria-hidden="true">{t(['০১','০২','০৩'][i], `0${i+1}`)}</span><span className={s.stepIcon} aria-hidden="true"><step.icon size={38}/></span>
        <h2><Link href={href(step.url, selection)}>{step.title}</Link></h2><p>{step.text}</p>
      </li>)}</ol>
      <div className={s.guideColumns}>
        <section><h2>{t('শুরু করার আগে', 'Before you begin')}</h2><ul className={`mk-card ${s.prep}`}>{checklist.map(row => <li key={row.title}><span className={s.iconWell}><row.icon size={25}/></span><div><h3>{row.title}</h3><p>{row.line}</p></div></li>)}</ul></section>
        <section><h2>{t('পরবর্তী পদক্ষেপ', 'Your next step')}</h2>
          <ul className={`mk-card ${s.prep}`}><li><span className={s.iconWell}><MessageCircle size={25}/></span><div>
            <h3>{agency ? t('প্রতিষ্ঠানের আবেদন দেখুন', 'Review the partner application') : t('এজেন্সির তথ্য যাচাই করুন', 'Verify the agency details')}</h3>
            <p>{agency ? t('আবেদনের ধাপ এবং প্রয়োজনীয় তথ্য দেখুন।', 'See the application steps and the information you’ll need.') : t('দেশ ও কাজের তথ্য মিলিয়ে নিবন্ধন এবং অফিসের তথ্য দেখুন। ব্যক্তিগত নথি পাঠানো বা অর্থ দেওয়ার আগে আবেদন পদ্ধতি নিশ্চিত করুন।', 'Check registration and office details for your selection. Confirm the application process before sharing documents or paying.')}</p>
            <Link className={s.textLink} href={href(agency ? '/agency-join' : '/agencies', agency ? {} : selection)}>{agency ? t('এজেন্সি আবেদন', 'Partner application') : t('এজেন্সিগুলো দেখুন', 'View agencies')}<ArrowRight size={16}/></Link>
          </div></li></ul>
        </section>
      </div>
      <section className={s.faqSection}><h2>{t('আপনার প্রশ্নের উত্তর', 'Your questions answered')}</h2><Questions rows={agency ? agencyQuestions : customerQuestions} firstOpen /></section>
      <ContactBanner title={['যোগাযোগের তথ্য','Contact information']} text={['নির্বাচিত দেশ, কাজ বা এজেন্সির প্রসঙ্গ রেখে যোগাযোগ পাতা দেখুন।', 'View the contact page with your destination, work or agency selection.']} />
      {agency && <Link href={href('/agency-join')} className={s.textLink}>{t('এজেন্সি হিসেবে যুক্ত হোন', 'Join as an agency')}<ArrowRight size={16}/></Link>}
    </div>
  </>;
}
