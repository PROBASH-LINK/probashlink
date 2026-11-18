'use client';

import Link from 'next/link';
import Image from 'next/image';
import { ArrowRight, BriefcaseBusiness, Building2, ClipboardList, FileText, GraduationCap, ListChecks, MessageCircle, Network, Search, UserRound, Users } from 'lucide-react';
import { useMarket } from './navigation';
import { WhatsAppMark } from './MarketIcons';
import { contactSelection, ContactBanner, PreviewLabel, Questions, SupportCrumb, type Question } from './SupportCommon';
import s from './support.module.css';

const customerQuestions: Question[] = [
  { question: ['যোগাযোগ কোন নম্বরে হবে?', 'Which number do I contact?'], answer: ['আলোচনা হবে PROBASH LINK-এর কেন্দ্রীয় WhatsApp নম্বরে। বার্তা খোলার আগে আপনার নির্বাচিত দেশ, কাজ ও এজেন্সি দেখে নিতে পারবেন।', 'Discussions use the central PROBASH LINK WhatsApp number. Review your country, work and agency before opening the message.'] },
  { question: ['খরচ কোথায় জানব?', 'Where can I ask about costs?'], answer: ['নির্বাচিত সেবার বিবরণ উল্লেখ করে কেন্দ্রীয় WhatsApp-এ খরচ ও পরবর্তী ধাপ জানতে চান।', 'Ask about costs and next steps on central WhatsApp, including the service you are asking about.'] },
  { question: ['একাধিক কাজে আগ্রহ থাকলে?', 'What if several jobs interest me?'], answer: ['প্রতিটি নতুন কাজের জন্য দেশ, কাজ ও পছন্দের এজেন্সি আলাদা করে উল্লেখ করুন। পুরোনো আলোচনার বিষয়ে হলে কোন কাজের কথা বলছেন তা জানান।', 'For each new enquiry, specify the country, work and preferred agency. For a follow-up, identify the earlier work you mean.'] },
  { question: ['এজেন্সির পরিচয় কীভাবে জানব?', 'How do I check an agency’s identity?'], answer: ['এজেন্সি ডিরেক্টরিতে প্রোফাইল খুলুন। পরিচিতি, অফিস ও লাইসেন্সের তথ্য দেখুন। তথ্য অসম্পূর্ণ হলে আলোচনায় তার উৎস ও মেয়াদ জানতে চান।', 'Open a profile in the directory to see its identity, office and licence details. Where information is incomplete, ask for its source and validity.'] },
  { question: ['সহায়তা কীভাবে পাব?', 'How can I get help?'], answer: ['সহায়তা পাতা খুলুন বা কেন্দ্রীয় WhatsApp-এ আপনার প্রশ্নটি লিখুন। দেশ, কাজ বা এজেন্সির নাম জানা থাকলে উল্লেখ করুন।', 'Visit Help or ask a question on central WhatsApp. Include the country, work or agency if you know it.'] },
];

const agencyQuestions: Question[] = [
  { question: ['প্রতিষ্ঠানের তথ্য কীভাবে দেব?', 'How do I provide agency details?'], answer: ['এজেন্সি হিসেবে যুক্ত হোন পাতায় প্রতিষ্ঠান ও সেবার তথ্য লিখে পর্যালোচনার ধাপে দেখুন। লোকাল ডেমোতে সংরক্ষণ সফল হলে পর্যালোচনাধীন আবেদনের রসিদ দেখবেন।', 'Open Join as an agency, enter your organisation and service details, then review them. After a successful local save, the demo shows a pending-review application receipt.'] },
  { question: ['আবেদন করলেই কি প্রোফাইল প্রকাশিত হবে?', 'Will an application publish a profile?'], answer: ['প্রোফাইল প্রকাশের আগে প্রতিষ্ঠান ও সেবার তথ্য পর্যালোচনা প্রয়োজন।', 'The organisation and service information needs review before a profile can be published.'] },
  { question: ['গ্রাহক কোন WhatsApp-এ কথা বলবেন?', 'Where will customers start a conversation?'], answer: ['গ্রাহক PROBASH LINK-এর কেন্দ্রীয় WhatsApp-এ কথা বলবেন। নির্বাচিত এজেন্সির নাম বার্তায় থাকবে।', 'Customers use central PROBASH LINK WhatsApp. The selected agency appears in the message.'] },
];

export default function SupportGuide() {
  const { t, href, params } = useMarket();
  const selection = contactSelection(params);
  const agency = params.get('tab') === 'agency';
  const steps = agency ? [
    { icon: Building2, title: t('প্রতিষ্ঠানের পরিচয় দিন', 'Introduce your agency'), text: t('প্রতিষ্ঠানের নাম, ধরন ও অফিসের তথ্য প্রস্তুত করুন।', 'Prepare your organisation name, type and office information.'), url: '/agency-join' },
    { icon: ClipboardList, title: t('সেবার তথ্য দিন', 'Describe your services'), text: t('আপনার সেবার সঙ্গে সম্পর্কিত দেশ ও কাজ বেছে নিন।', 'Choose the destinations and work relevant to your services.'), url: '/agency-join' },
    { icon: ListChecks, title: t('তথ্য পর্যালোচনা করুন', 'Review your details'), text: t('আবেদনের সারাংশ মিলিয়ে দেখুন ও পরবর্তী ধাপ জানুন।', 'Review the application summary and learn about the next step.'), url: '/agency-join' },
  ] : [
    { icon: Search, title: t('দেশ ও কাজ খুঁজুন', 'Find a country and work'), text: t('আপনার দক্ষতা ও আগ্রহ অনুযায়ী পছন্দের দেশ ও কাজ দেখুন।', 'Explore countries and types of work that fit your skills and interests.'), url: '/jobs' },
    { icon: Building2, title: t('এজেন্সির তথ্য দেখুন', 'Get to know an agency'), text: t('সংশ্লিষ্ট কাজের সঙ্গে যুক্ত এজেন্সির প্রোফাইল ও সেবার তথ্য দেখুন।', 'Review the profile and services of an agency linked to the work.'), url: '/agencies' },
    { icon: WhatsAppMark, title: t('WhatsApp-এ আলোচনা করুন', 'Talk on WhatsApp'), text: t('নির্বাচিত এজেন্সির প্রসঙ্গ নিয়ে কেন্দ্রীয় WhatsApp-এ কথা বলুন।', 'Discuss your preferred agency through central PROBASH LINK WhatsApp.'), url: '/contact' },
  ];
  const checklist = agency ? [
    { icon: Building2, title: t('পরিচয়', 'Identity'), line: t('প্রতিষ্ঠানের পূর্ণ নাম ও ধরন মিলিয়ে নিন।', 'Check the full organisation name and type.') },
    { icon: BriefcaseBusiness, title: t('সেবা', 'Services'), line: t('দেশ ও কাজের কোন ধরনের সেবা দিতে পারবেন ঠিক করুন।', 'Identify the destinations and services you can support.') },
    { icon: UserRound, title: t('যোগাযোগ', 'Contact'), line: t('যোগাযোগের দায়িত্বে থাকা ব্যক্তির অফিসের তথ্য প্রস্তুত রাখুন।', 'Have office contact details for your designated person ready.') },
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
        <section><h2>{t('কথোপকথনের উদাহরণ', 'An example conversation')}</h2>
          <div className={`mk-card ${s.conversation}`}><div className={s.chatHead}><MessageCircle size={21}/><strong>PROBASH LINK</strong><span>{t('নমুনা চ্যাট','Demo chat')}</span></div>
            <div className={s.chatBody}><div><small>{agency ? t('এজেন্সি', 'Agency') : t('গ্রাহক','Customer')}</small><p>{agency ? t('আমাদের প্রতিষ্ঠানের সেবাগুলো কীভাবে যুক্ত করব?', 'How can we list the services our agency offers?') : t('আমি সৌদি আরবে ড্রাইভিং কাজের প্রস্তুতি নিয়ে AL ISLAH INTERNATIONAL-এর তথ্য জানতে চাই।', 'I would like information about AL ISLAH INTERNATIONAL and preparing for driving work in Saudi Arabia.')}</p></div>
              <div><small>PROBASH LINK</small><p>{agency ? t('প্রতিষ্ঠানের পরিচিতি ও সেবার দেশ দিয়ে শুরু করুন। পর্যালোচনার আগে সব তথ্য একবার দেখে নিতে পারবেন।', 'Start with your agency identity and the countries you serve. You can check all the details before review.') : t('ড্রাইভিংয়ের কোন বিষয়টি জানতে চান—দক্ষতা, প্রয়োজনীয় তথ্য, নাকি পরবর্তী ধাপ?', 'Which part of driving work would you like to discuss: skills, information to prepare, or next steps?')}</p></div></div>
          </div>
        </section>
      </div>
      <section className={s.faqSection}><h2>{t('আপনার প্রশ্নের উত্তর', 'Your questions answered')}</h2><Questions rows={agency ? agencyQuestions : customerQuestions} firstOpen /></section>
      <ContactBanner title={['আরও কিছু জানতে চান?', 'Have another question?']} text={['নির্বাচিত দেশ, কাজ বা এজেন্সির প্রসঙ্গ নিয়ে কথা বলুন।', 'Start a discussion about a destination, type of work or agency.']} />
      {agency && <Link href={href('/agency-join')} className={s.textLink}>{t('এজেন্সি হিসেবে যুক্ত হোন', 'Join as an agency')}<ArrowRight size={16}/></Link>}
    </div>
  </>;
}
