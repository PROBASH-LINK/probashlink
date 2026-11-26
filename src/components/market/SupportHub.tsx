'use client';

import { useEffect, useRef, type CSSProperties } from 'react';
import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { usePublicCatalog } from './PublicCatalog';
import { useMarket } from './navigation';
import { useMarketContact } from './MarketContactContext';
import { contactSelection, ContactBanner, PreviewLabel, Questions, SupportCrumb, type Copy, type Question } from './SupportCommon';
import s from './support.module.css';

export type HubSection = 'about' | 'privacy' | 'terms' | 'help';

// label: side nav and breadcrumb; title and lead: page head (spec §6); heading and text: overview.
// Key order is the side-nav order.
const sections: Record<HubSection, { label: Copy; title: Copy; lead: Copy; heading: Copy; text: Copy }> = {
  about: {
    label: ['আমাদের পরিচিতি','About us'],
    title: ['PROBASH LINK সম্পর্কে', 'About PROBASH LINK'],
    lead: ['PROBASH LINK কী, কাদের জন্য আর কীভাবে ব্যবহার করবেন।', 'What PROBASH LINK is, who it is for and how to use it.'],
    heading: ['সঠিক তথ্য দিয়ে পরবর্তী পদক্ষেপ', 'Take the next step with information'],
    text: ['PROBASH LINK বিদেশে কাজে আগ্রহী বাংলাদেশিদের দেশ, সেবার ধরন ও এজেন্সি সম্পর্কে জানতে সাহায্য করে। এজেন্সির প্রোফাইলে অফিস ও লাইসেন্সের প্রকাশিত তথ্য দেখে নিজে সিদ্ধান্ত নিন।','PROBASH LINK helps Bangladeshis interested in overseas work explore countries, services and agencies. Read each agency’s published office and licence details, then decide for yourself.'],
  },
  privacy: {
    label: ['তথ্য ব্যবহার ও গোপনীয়তা','Privacy & information use'],
    title: ['তথ্য ব্যবহার ও গোপনীয়তা', 'Privacy and how information is used'],
    lead: ['আপনার তথ্য কীভাবে ব্যবহার হয়, সংক্ষেপে।', 'How your information is used, in short.'],
    heading: ['আপনার তথ্যের ব্যবহার', 'How your information is used'],
    text: ['দেশ, কাজ ও এজেন্সির তথ্য দেখতে কোনো অ্যাকাউন্ট বা ব্যক্তিগত তথ্য লাগে না। অ্যাকাউন্ট ও এজেন্সির কর্মক্ষেত্রে তথ্য কীভাবে ব্যবহৃত হয়, তা প্রকাশিত গোপনীয়তা নীতিতে দেওয়া আছে।','You do not need an account or personal details to view country, work and agency information. The published policy covers how account and agency workspace information is used.'],
  },
  terms: {
    label: ['দায়িত্ব ও শর্ত','Scope & terms'],
    title: ['দায়িত্ব ও শর্ত', 'Scope and terms'],
    lead: ['এই ওয়েবসাইটের তথ্য কীভাবে বুঝবেন ও ব্যবহার করবেন।', 'How to read and use the information on this website.'],
    heading: ['সেবার তথ্য বুঝে এগিয়ে যান', 'Understand the service information'],
    text: ['এই প্রিভিউতে দেশ, এজেন্সি ও সেবার সম্পর্ক উদাহরণ হিসেবে দেখানো হয়েছে। কোনো নির্দিষ্ট পদ বা সেবায় আগ্রহ থাকলে বর্তমান প্রাপ্যতা ও শর্ত সংশ্লিষ্ট এজেন্সির কাছ থেকে জেনে নিন।','Destination, agency and service combinations in this preview are examples. If a specific position or service interests you, ask the agency concerned about current availability and terms.'],
  },
  help: {
    label: ['সহায়তা','Help'],
    title: ['সহায়তা ও সাধারণ প্রশ্ন', 'Help and common questions'],
    lead: ['কোথা থেকে শুরু করবেন আর কীভাবে যাচাই করবেন, এখানে জানুন।', 'Where to start and how to check the information.'],
    heading: ['প্রশ্ন থাকলে কাকে জানাবেন', 'Who to ask'],
    text: ['কোনো দেশ, কাজ বা এজেন্সি নিয়ে প্রশ্ন থাকলে সংশ্লিষ্ট এজেন্সিকে সরাসরি জানান। যে এজেন্সির সেবা নিতে চান, তার প্রোফাইলে অফিসের ঠিকানা ও লাইসেন্সের তথ্য দেখুন।','If you have a question about a country, type of work or agency, ask the agency concerned directly. Open the profile of the agency you are interested in to see its office address and licence details.'],
  },
};

// contactOnly: following up needs a channel, so the question shows only while a public contact is
// configured (the ContactBanner rule).
type HubQuestion = Question & { contactOnly?: true };

const privacyQuestions: Question[] = [
  {question: ['এজেন্সির তথ্য কারা দেখতে পারেন?', 'Who can access workspace information?'],answer: ['প্রকাশিত অ্যাকাউন্ট নীতি অনুযায়ী, কর্মক্ষেত্রের তথ্য দেখার সুযোগ এজেন্সি সদস্যপদ ও অনুমোদিত ভূমিকার ওপর নির্ভর করে।','Under the published account policy, access to agency workspace records depends on membership and authorised roles.']},
  {question: ['তথ্য সংশোধনের অনুরোধ কীভাবে করব?', 'How can I request a correction?'],answer: ['অ্যাকাউন্ট বা কর্মক্ষেত্রের তথ্যের অনুরোধের জন্য নিচে সংযুক্ত প্রকাশিত নীতির যোগাযোগ ও অনুরোধ অংশ দেখুন।','For account or workspace data requests, see the contact and requests sections of the published policy linked below.']},
];
const termsQuestions: Question[] = [
  {question: ['সেবার উদাহরণ কী বোঝায়?', 'What does a service example mean?'],answer: ['উদাহরণ থেকে কাজের ধরন ও এজেন্সির প্রোফাইল দেখতে পারেন। সক্রিয় নিয়োগ ও নির্দিষ্ট শর্ত সম্পর্কে আলাদা করে জানতে হবে।','Examples let you explore a category of work and an agency profile. Ask separately about active recruitment and specific conditions.']},
  {question: ['লাইসেন্স ও কাজের তথ্য কীভাবে মিলিয়ে নেব?', 'How do I check licence and job details?'],answer: ['প্রোফাইলে নথির ধরন, উৎস ও মেয়াদ সম্পর্কে যা প্রকাশিত আছে তা দেখুন। নির্দিষ্ট পদের তথ্য ও প্রাপ্যতা আলাদা করে যাচাই করুন।','Check the type, source and validity information available on the profile. Verify the details and availability of a particular position separately.']},
  {question: ['নির্দিষ্ট সেবার শর্ত কোথায় পাব?', 'Where can I get service-specific terms?'],answer: ['সংশ্লিষ্ট এজেন্সির কাছ থেকে লিখিত শর্ত ও খরচ জেনে নিন।','Ask the agency concerned for the written terms and costs.']},
];
const helpQuestions: HubQuestion[] = [
  {question: ['কোথা থেকে শুরু করব?', 'Where should I start?'],answer: ['দেশ, কাজ বা এজেন্সি থেকে খোঁজা শুরু করুন। পছন্দ ঠিক না থাকলে সব কাজের তথ্য একসঙ্গে দেখতে পারেন।','Start with a country, type of work or agency. Browse all work if you have yet to decide.']},
  {contactOnly: true, question: ['পুরোনো আলোচনা নিয়ে প্রশ্ন থাকলে?', 'What if I have a question about a previous enquiry?'],answer: ['আগের দেশ, কাজ ও এজেন্সির নাম জানিয়ে প্রশ্ন করুন। আগে কোনো প্রকৃত রেফারেন্স পেয়ে থাকলে সেটি ব্যবহার করুন।','Include the earlier country, work and agency. Use a genuine enquiry reference if you have already received one.']},
  {question: ['তথ্যে ভুল বা অভিযোগ জানাব কীভাবে?', 'How can I report an error or raise a concern?'],answer: ['যে পাতা বা সেবায় সমস্যা দেখেছেন তার নাম ও সমস্যার সংক্ষিপ্ত বিবরণ সংশ্লিষ্ট এজেন্সিকে সরাসরি জানান। এজেন্সির প্রোফাইলে অফিস ও লাইসেন্সের প্রকাশিত তথ্য পাবেন।','Tell the agency concerned directly, with the name of the page or service involved and a brief description of the problem. The agency’s profile shows its published office and licence details.']},
];
const aboutQuestions: Question[] = [
  {question: ['তথ্য ব্যবহার ও গোপনীয়তা', 'Information use and privacy'],answer: ['দেশ, কাজ ও এজেন্সির তথ্য দেখতে কোনো অ্যাকাউন্ট বা ব্যক্তিগত তথ্য লাগে না। তথ্য ব্যবহার অংশে কর্মক্ষেত্রের প্রকাশিত গোপনীয়তা নীতির লিংক পাবেন।','You do not need an account or personal details to view country, work and agency information. The privacy section links to the published workspace policy.']},
  {question: ['সেবার দায়িত্ব ও শর্ত', 'Service scope and terms'],answer: ['উদাহরণ দেখে কাজ, দেশ ও প্রোফাইল সম্পর্কে জানুন। কাজের প্রাপ্যতা, যোগ্যতা ও খরচ সংশ্লিষ্ট এজেন্সির কাছ থেকে লিখিতভাবে জেনে নিন।','Explore types of work, destinations and profiles through examples. Get availability, eligibility and costs from the agency concerned, in writing.']},
  {question: ['অভিযোগ ও সহায়তা', 'Concerns and support'],answer: ['যে তালিকা বা এজেন্সির বিষয়ে প্রশ্ন রয়েছে, তার নাম উল্লেখ করে সহায়তা নিন।','When seeking support, identify the listing or agency your question concerns.']},
];
const questions: Record<HubSection, HubQuestion[]> = { about: aboutQuestions, privacy: privacyQuestions, terms: termsQuestions, help: helpQuestions };

export default function SupportHub({ section }: { section: HubSection }) {
  const { agencies } = usePublicCatalog();
  const { t, href, params } = useMarket();
  const contact = useMarketContact();
  const selection = contactSelection(params);
  const content = sections[section];
  const tabs = useRef<HTMLElement>(null);
  useEffect(() => {
    // Below 900 px the four section links scroll sideways; keep the current one in view.
    const nav = tabs.current;
    const current = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!nav || !current || nav.scrollWidth <= nav.clientWidth) return;
    const navBox = nav.getBoundingClientRect();
    const box = current.getBoundingClientRect();
    nav.scrollLeft += box.left - navBox.left - (navBox.width - box.width) / 2;
  }, [section]);
  const navLabel = t('তথ্য ও সহায়তা', 'Information and support');
  const links = (Object.keys(sections) as HubSection[]).map(id => <Link key={id} aria-current={id === section ? 'page' : undefined} href={href('/' + id, selection)}>{t(...sections[id].label)}</Link>);

  return <>
    <section className="pl-pagehead" data-variant="info"><div className="mk-wrap"><div className="pl-pagehead__inner">
      <SupportCrumb label={t(...content.label)}/>
      <PreviewLabel/>
      <h1>{t(...content.title)}</h1>
      <p className="pl-lead">{t(...content.lead)}</p>
    </div></div></section>
    <div className={`mk-wrap ${s.hub}`}>
      <nav ref={tabs} className="pl-tabs pl-hub-tabs" aria-label={navLabel}>{links}</nav>
      <div className="pl-hub">
        <nav className="pl-sidenav" aria-label={navLabel}>{links}</nav>
        <div className={s.hubContent}>
          <section className={s.block} aria-labelledby="hub-overview-title">
            <h2 id="hub-overview-title" className="pl-h2">{t(...content.heading)}</h2>
            <p>{t(...content.text)}</p>
          </section>
          {section === 'about' && agencies.length > 0 && <section className={s.block} aria-labelledby="hub-agencies-title">
            <h2 id="hub-agencies-title" className="pl-h2">{t('সহযোগী এজেন্সিগুলো', 'Our agency network')}</h2>
            <ul className="pl-ledger">{agencies.map(a => <li key={a.id} className="pl-ledger-row" style={{ '--agency': a.color } as CSSProperties}>
              <span className="pl-monogram" aria-hidden="true">{a.initial}</span>
              <div className="pl-ledger-row__main">
                <Link className="pl-ledger-row__name" href={href('/agencies/' + a.id, { ...selection, agency: a.id })}>{a.name}</Link>
                <span className="pl-ledger-row__type">{a.type === 'travel' ? t('ট্রাভেল প্রতিষ্ঠান', 'Travel organisation') : t('রিক্রুটিং প্রতিষ্ঠান', 'Recruiting organisation')}</span>
              </div>
              <ChevronRight size={20} aria-hidden="true"/>
            </li>)}</ul>
          </section>}
          <section className={s.block} aria-labelledby="hub-faq-title">
            <h2 id="hub-faq-title" className="pl-h2">{t('গুরুত্বপূর্ণ তথ্য','Important information')}</h2>
            <Questions rows={questions[section].filter(row => contact || !row.contactOnly)} firstOpen={section !== 'about'} />
          </section>
          {section === 'privacy' && <aside className={`pl-card ${s.policy}`} aria-labelledby="hub-policy-title">
            <h2 id="hub-policy-title" className="pl-h3">{t('প্রকাশিত অ্যাকাউন্ট ও কর্মক্ষেত্রের নীতি','Published account and workspace policy')}</h2>
            <Link className="pl-link" href="/privacy-policy">{t('সম্পূর্ণ নীতি পড়ুন (ইংরেজি)','Read the full policy (English)')}</Link>
          </aside>}
          {section === 'terms' && <aside className={`pl-card ${s.policy}`} aria-labelledby="hub-policy-title">
            <h2 id="hub-policy-title" className="pl-h3">{t('মার্কেটপ্লেসের পূর্ণ শর্তাবলি','Full marketplace terms')}</h2>
            <p>{t('এই প্রিভিউতে অনুমোদিত পূর্ণ শর্তাবলি যোগ করা বাকি।','Approved full marketplace terms are pending for this preview.')}</p>
          </aside>}
          <ContactBanner title={['আমাদের সঙ্গে কথা বলুন','Talk with us']} text={['আপনার প্রশ্নের প্রসঙ্গ জানিয়ে যোগাযোগ করুন।','Include the context of your question when you get in touch.']}/>
        </div>
      </div>
    </div>
  </>;
}
