'use client';

import Link from 'next/link';
import { BriefcaseBusiness, Building2, FileText, GraduationCap, Network, UserRound } from 'lucide-react';
import { useMarket } from './navigation';
import { contactSelection, ContactBanner, PreviewLabel, Questions, SupportCrumb, type Question } from './SupportCommon';
import s from './support.module.css';

const customerQuestions: Question[] = [
  { question: ['কার সঙ্গে যোগাযোগ করব?', 'Who should I contact?'], answer: ['যে এজেন্সির সেবা নিতে চান, তার প্রোফাইলে অফিসের ঠিকানা ও লাইসেন্সের তথ্য দেখুন। PROBASH LINK-এর অনলাইন চ্যাট সেবা এখন বন্ধ।', 'Open the profile of the agency you are interested in to see its office address and licence details. The PROBASH LINK online chat service is currently closed.'] },
  { question: ['খরচ কোথায় জানব?', 'Where can I ask about costs?'], answer: ['খরচ ও শর্ত সংশ্লিষ্ট এজেন্সির কাছ থেকে লিখিতভাবে জেনে নিন। টাকা দেওয়ার আগে রসিদ ও লিখিত শর্ত চেয়ে নিন।', 'Get the costs and terms from the agency concerned, in writing. Ask for a receipt and written terms before paying anything.'] },
  { question: ['একাধিক কাজে আগ্রহ থাকলে?', 'What if several jobs interest me?'], answer: ['প্রতিটি কাজের তথ্য আলাদাভাবে দেখুন এবং প্রতিটির জন্য এজেন্সির শর্ত আলাদা করে জেনে নিন।', 'Look at each type of work separately and get the agency’s terms for each one.'] },
  { question: ['এজেন্সির পরিচয় কীভাবে জানব?', 'How do I check an agency’s identity?'], answer: ['এজেন্সি ডিরেক্টরিতে প্রোফাইল খুলুন। পরিচিতি, অফিস ও লাইসেন্সের তথ্য দেখুন। তথ্য অসম্পূর্ণ হলে এজেন্সির কাছে তার উৎস ও মেয়াদ জানতে চান।', 'Open a profile in the directory to see its identity, office and licence details. Where information is incomplete, ask the agency for its source and validity.'] },
  { question: ['সহায়তা কীভাবে পাব?', 'How can I get help?'], answer: ['সহায়তা পাতায় সাধারণ প্রশ্নের উত্তর দেখুন। নির্দিষ্ট কাজ বা খরচের প্রশ্ন সংশ্লিষ্ট এজেন্সিকে করুন।', 'See the answers to common questions on the Help page. Ask the agency concerned about a specific job or cost.'] },
];

const agencyQuestions: Question[] = [
  { question: ['প্রতিষ্ঠানের তথ্য কীভাবে দেব?', 'How do I provide agency details?'], answer: ['এজেন্সি হিসেবে যুক্ত হোন পাতায় প্রতিষ্ঠান ও সেবার তথ্য লিখে পর্যালোচনার ধাপে দেখুন। লোকাল ডেমোতে সংরক্ষণ সফল হলে পর্যালোচনাধীন আবেদনের রসিদ দেখবেন।', 'Open Join as an agency, enter your organisation and service details, then review them. After a successful local save, the demo shows a pending-review application receipt.'] },
  { question: ['আবেদন করলেই কি প্রোফাইল প্রকাশিত হবে?', 'Will an application publish a profile?'], answer: ['প্রোফাইল প্রকাশের আগে প্রতিষ্ঠান ও সেবার তথ্য পর্যালোচনা প্রয়োজন।', 'The organisation and service information needs review before a profile can be published.'] },
  { question: ['গ্রাহকেরা আপনার প্রোফাইল কীভাবে দেখবেন?', 'How will people see our profile?'], answer: ['অনুমোদনের পর প্রোফাইলে আপনার প্রতিষ্ঠান, অফিস ও লাইসেন্সের প্রকাশিত তথ্য দেখা যাবে।', 'Once approved, your profile shows your organisation, office and licence details as published.'] },
];

export default function SupportGuide() {
  const { t, href, params } = useMarket();
  const selection = contactSelection(params);
  const agency = params.get('tab') === 'agency';
  const steps = agency ? [
    { title: t('প্রতিষ্ঠানের পরিচয় দিন', 'Introduce your agency'), text: t('প্রতিষ্ঠানের নাম, ধরন ও অফিসের তথ্য প্রস্তুত করুন।', 'Prepare your organisation name, type and office information.'), url: '/agency-join' },
    { title: t('সেবার তথ্য দিন', 'Describe your services'), text: t('আপনার সেবার সঙ্গে সম্পর্কিত দেশ ও কাজ বেছে নিন।', 'Choose the destinations and work relevant to your services.'), url: '/agency-join' },
    { title: t('তথ্য পর্যালোচনা করুন', 'Review your details'), text: t('আবেদনের সারাংশ মিলিয়ে দেখুন ও পরবর্তী ধাপ জানুন।', 'Review the application summary and learn about the next step.'), url: '/agency-join' },
  ] : [
    { title: t('দেশ ও কাজ খুঁজুন', 'Find a country and work'), text: t('আপনার দক্ষতা ও আগ্রহ অনুযায়ী পছন্দের দেশ ও কাজ দেখুন।', 'Explore countries and types of work that fit your skills and interests.'), url: '/jobs' },
    { title: t('এজেন্সির তথ্য দেখুন', 'Get to know an agency'), text: t('সংশ্লিষ্ট কাজের সঙ্গে যুক্ত এজেন্সির প্রোফাইল ও সেবার তথ্য দেখুন।', 'Review the profile and services of an agency linked to the work.'), url: '/agencies' },
    { title: t('যাচাই করে এগিয়ে যান', 'Check before you commit'), text: t('আবেদন বা টাকা দেওয়ার আগে লাইসেন্স, লিখিত শর্ত ও খরচ নিজে যাচাই করুন।', 'Before you apply or pay, check the licence, written terms and costs yourself.'), url: '/help' },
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
    <section className="pl-pagehead" data-variant="info"><div className="mk-wrap"><div className="pl-pagehead__inner">
      <SupportCrumb label={t('যেভাবে কাজ করে', 'How it works')}/>
      <PreviewLabel />
      <h1>{t('আপনার পরবর্তী পদক্ষেপ,', 'Your next step,')} {t('সহজ করে জানুন।', 'made clear.')}</h1>
      <p className="pl-lead">{t('PROBASH LINK কীভাবে কাজ করে, কোথা থেকে শুরু করবেন এবং সাধারণ প্রশ্নের উত্তর জানুন।', 'Learn how PROBASH LINK works, where to start and how to find answers.')}</p>
    </div></div></section>
    <div className={`mk-wrap ${s.guide}`}>
      <nav className="pl-tabs" aria-label={t('নির্দেশিকার ধরন','Guidance for')}>
        <Link aria-current={agency ? undefined : 'page'} href={href('/how-it-works', selection)}>{t('গ্রাহকদের জন্য', 'For customers')}</Link>
        <Link aria-current={agency ? 'page' : undefined} href={href('/how-it-works',{ ...selection, tab: 'agency' })}>{t('এজেন্সির জন্য', 'For agencies')}</Link>
      </nav>
      <div className={s.guideFlow}>
        <section className={s.block} aria-labelledby="guide-steps-title">
          <h2 id="guide-steps-title" className="pl-h2">{t('৩ ধাপে এগিয়ে যান', 'Continue in three steps')}</h2>
          <ol role="list" className="pl-steps pl-steps--row">{steps.map((step, i) => <li key={step.title}>
            <span className="pl-steps__n" aria-hidden="true">{t(['১', '২', '৩'][i], String(i + 1))}</span>
            <h3><Link className={s.stepLink} href={href(step.url, selection)}>{step.title}</Link></h3>
            <p>{step.text}</p>
          </li>)}</ol>
        </section>
        <div className={s.guideGrid}>
          <section className={s.block} aria-labelledby="guide-prep-title">
            <h2 id="guide-prep-title" className="pl-h2">{t('শুরু করার আগে', 'Before you begin')}</h2>
            <ul className="pl-inforows">{checklist.map(row => <li key={row.title} className="pl-inforow">
              <span aria-hidden="true"><row.icon size={22}/></span><h3>{row.title}</h3><p>{row.line}</p>
            </li>)}</ul>
          </section>
          <section className={s.block} aria-labelledby="guide-faq-title">
            <h2 id="guide-faq-title" className="pl-h2">{t('আপনার প্রশ্নের উত্তর', 'Your questions answered')}</h2>
            <Questions rows={agency ? agencyQuestions : customerQuestions} firstOpen />
          </section>
        </div>
        <ContactBanner title={['আরও কিছু জানতে চান?', 'Have another question?']} text={['নির্বাচিত দেশ, কাজ বা এজেন্সির প্রসঙ্গ নিয়ে কথা বলুন।', 'Start a discussion about a destination, type of work or agency.']} />
        {agency && <p><Link className="pl-link" href={href('/agency-join')}>{t('এজেন্সি হিসেবে যুক্ত হোন', 'Join as an agency')}</Link></p>}
      </div>
    </div>
  </>;
}
