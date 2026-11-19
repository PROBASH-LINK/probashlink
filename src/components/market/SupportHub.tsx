'use client';

import Link from 'next/link';
import Image from 'next/image';
import { ArrowRight, Building2, CheckCircle2, ClipboardList, ExternalLink, FileText, Headphones, Layers, LockKeyhole, MessageCircle, ShieldCheck, Users } from 'lucide-react';
import { usePublicCatalog } from './PublicCatalog';
import { useMarket } from './navigation';
import { contactSelection, ContactBanner, PreviewLabel, Questions, SupportCrumb, type Copy, type Question } from './SupportCommon';
import s from './support.module.css';

const sections = {
  about: { label: ['আমাদের পরিচিতি','About us'], heading: ['সঠিক তথ্য দিয়ে পরবর্তী পদক্ষেপ', 'Take the next step with information'], text: ['PROBASH LINK বিদেশে কাজে আগ্রহী বাংলাদেশিদের দেশ, সেবার ধরন ও এজেন্সি সম্পর্কে জানতে সাহায্য করে। পছন্দের তথ্য নিয়ে কেন্দ্রীয় WhatsApp-এ আলোচনা করতে পারেন।','PROBASH LINK helps Bangladeshis interested in overseas work explore countries, services and agencies. Discuss your choices through central WhatsApp.'], icon: Building2 },
  privacy: { label: ['তথ্য ব্যবহার ও গোপনীয়তা','Privacy & information use'], heading: ['আপনার তথ্যের ব্যবহার', 'How your information is used'], text: ['দেশ, কাজ ও এজেন্সি বাছাই করে আপনি নিজেই বার্তা পর্যালোচনা করতে পারেন। অ্যাকাউন্ট ও এজেন্সির কর্মক্ষেত্রে তথ্য কীভাবে ব্যবহৃত হয়, তা প্রকাশিত গোপনীয়তা নীতিতে দেওয়া আছে।','Review the country, work and agency details that go into your message. The published policy covers how account and agency workspace information is used.'], icon: LockKeyhole },
  terms: { label: ['দায়িত্ব ও শর্ত','Scope & terms'], heading: ['সেবার তথ্য বুঝে এগিয়ে যান', 'Understand the service information'], text: ['এই প্রিভিউতে দেশ, এজেন্সি ও সেবার সম্পর্ক উদাহরণ হিসেবে দেখানো হয়েছে। কোনো নির্দিষ্ট পদ বা সেবায় আগ্রহ থাকলে বর্তমান প্রাপ্যতা ও শর্ত সংশ্লিষ্ট এজেন্সির প্রসঙ্গ উল্লেখ করে জেনে নিন।','Destination, agency and service combinations in this preview are examples. Ask about current availability and terms for a specific service with the relevant agency named in your message.'], icon: ShieldCheck },
  help: { label: ['সহায়তা','Help'], heading: ['আপনার প্রশ্ন জানান', 'Tell us what you need'], text: ['আপনার প্রশ্নটি কোন দেশ, কাজ বা এজেন্সি নিয়ে তা উল্লেখ করুন। আগের আলোচনার বিষয়ে জানতে চাইলে সেই আলোচনার প্রসঙ্গ জানান।','Tell us which country, work or agency your question concerns. If you are following up, identify the earlier conversation you mean.'], icon: Headphones },
} as const;

export type HubSection = keyof typeof sections;

function translate(copy: Copy, lang: 'bn' | 'en') {
  return copy[lang === 'bn' ? 0 : 1];
}
const privacyQuestions: Question[] = [
  {question: ['বার্তার কোন তথ্য দেখতে পাব?', 'What can I review in my message?'],answer: ['দেশ, কাজ ও পছন্দের এজেন্সি নির্বাচন করা থাকলে যোগাযোগের পাতায় দেখবেন। বার্তা কপি করা যায় এবং সংযোগ প্রস্তুত থাকলে WhatsApp-এ খোলা যায়।','The review shows your selected country, work and preferred agency. You can copy the message, or open it in WhatsApp when the connection is configured.']},
  {question: ['এজেন্সির তথ্য কারা দেখতে পারেন?', 'Who can access workspace information?'],answer: ['প্রকাশিত অ্যাকাউন্ট নীতি অনুযায়ী, কর্মক্ষেত্রের তথ্য দেখার সুযোগ এজেন্সি সদস্যপদ ও অনুমোদিত ভূমিকার ওপর নির্ভর করে।','Under the published account policy, access to agency workspace records depends on membership and authorised roles.']},
  {question: ['তথ্য সংশোধনের অনুরোধ কীভাবে করব?', 'How can I request a correction?'],answer: ['অ্যাকাউন্ট বা কর্মক্ষেত্রের তথ্যের অনুরোধের জন্য নিচে সংযুক্ত প্রকাশিত নীতির যোগাযোগ ও অনুরোধ অংশ দেখুন।','For account or workspace data requests, see the contact and requests sections of the published policy linked below.']},
];
const termsQuestions: Question[] = [
  {question: ['সেবার উদাহরণ কী বোঝায়?', 'What does a service example mean?'],answer: ['উদাহরণ থেকে কাজের ধরন ও এজেন্সির প্রোফাইল দেখতে পারেন। সক্রিয় নিয়োগ ও নির্দিষ্ট শর্ত সম্পর্কে আলাদা করে জানতে হবে।','Examples let you explore a category of work and an agency profile. Ask separately about active recruitment and specific conditions.']},
  {question: ['লাইসেন্স ও কাজের তথ্য কীভাবে মিলিয়ে নেব?', 'How do I check licence and job details?'],answer: ['প্রোফাইলে নথির ধরন, উৎস ও মেয়াদ সম্পর্কে যা প্রকাশিত আছে তা দেখুন। নির্দিষ্ট পদের তথ্য ও প্রাপ্যতা আলাদা করে যাচাই করুন।','Check the type, source and validity information available on the profile. Verify the details and availability of a particular position separately.']},
  {question: ['নির্দিষ্ট সেবার শর্ত কোথায় পাব?', 'Where can I get service-specific terms?'],answer: ['দেশ, কাজ ও এজেন্সির নাম উল্লেখ করে কেন্দ্রীয় WhatsApp-এ বর্তমান শর্ত ও খরচ জানতে চান।','Ask central WhatsApp about the current terms and costs, including the country, work and agency.']},
];
const helpQuestions: Question[] = [
  {question: ['কোথা থেকে শুরু করব?', 'Where should I start?'],answer: ['দেশ, কাজ বা এজেন্সি থেকে খোঁজা শুরু করুন। পছন্দ ঠিক না থাকলে সব কাজের তথ্য একসঙ্গে দেখতে পারেন।','Start with a country, type of work or agency. Browse all work if you have yet to decide.']},
  {question: ['পুরোনো আলোচনা নিয়ে প্রশ্ন থাকলে?', 'What if I have a question about a previous enquiry?'],answer: ['আগের দেশ, কাজ ও এজেন্সির নাম জানিয়ে প্রশ্ন করুন। আগে কোনো প্রকৃত রেফারেন্স পেয়ে থাকলে সেটি ব্যবহার করুন।','Include the earlier country, work and agency. Use a genuine enquiry reference if you have already received one.']},
  {question: ['তথ্যে ভুল বা অভিযোগ জানাব কীভাবে?', 'How can I report an error or raise a concern?'],answer: ['যে পাতা বা সেবায় সমস্যা দেখেছেন তার নাম ও সমস্যার সংক্ষিপ্ত বিবরণ নিয়ে কেন্দ্রীয় যোগাযোগের পাতায় যান।','Visit the central contact page with the name of the page or service involved and a brief description of the problem.']},
];
const aboutQuestions: Question[] = [
  {question: ['তথ্য ব্যবহার ও গোপনীয়তা', 'Information use and privacy'],answer: ['যোগাযোগের আগে বার্তায় আপনার নির্বাচিত তথ্য দেখতে পাবেন। তথ্য ব্যবহার অংশে কর্মক্ষেত্রের প্রকাশিত গোপনীয়তা নীতির লিংক পাবেন।','Review your selected information before contacting us. The privacy section links to the published workspace policy.']},
  {question: ['সেবার দায়িত্ব ও শর্ত', 'Service scope and terms'],answer: ['উদাহরণ দেখে কাজ, দেশ ও প্রোফাইল সম্পর্কে জানুন। কাজের প্রাপ্যতা, যোগ্যতা ও খরচ কেন্দ্রীয় WhatsApp-এ জেনে নিন।','Explore types of work, destinations and profiles through examples. Ask central WhatsApp about availability, eligibility and costs.']},
  {question: ['অভিযোগ ও সহায়তা', 'Concerns and support'],answer: ['যে তালিকা বা এজেন্সির বিষয়ে প্রশ্ন রয়েছে, তার নাম উল্লেখ করে সহায়তা নিন।','When seeking support, identify the listing or agency your question concerns.']},
];
const questions = { about: aboutQuestions, privacy: privacyQuestions, terms: termsQuestions, help: helpQuestions };

export default function SupportHub({ section }: { section: HubSection }) {
  const { agencies } = usePublicCatalog();
  const { t, href, lang, params } = useMarket();
  const selection = contactSelection(params);
  const content = sections[section];
  const links: {path:string; label:Copy; icon:typeof Building2}[] = [
    {path:'/how-it-works', label:['যেভাবে কাজ করে','How it works'],icon:Layers},
    {path:'/privacy', label:['তথ্য ব্যবহার','Information use'],icon:FileText},
    {path:'/help', label:['সাধারণ প্রশ্ন ও সহায়তা','Questions & help'],icon:Headphones},
  ];
  return <div className={s.hubPage}><div className="mk-wrap">
    <header className={s.hubIntro}><PreviewLabel/><SupportCrumb label={translate(content.label, lang)}/>
      <h1>{t('তথ্য, আস্থা ও ', 'Information, trust & ')}<em>{t('সহায়তা','support')}</em></h1>
      <p>{t('PROBASH LINK সম্পর্কে জানুন এবং প্রয়োজনীয় সহায়তা নিন।','Learn about PROBASH LINK and find the support you need.')}</p>
    </header>
    <div className={s.hubLayout}>
      <nav className={`mk-card ${s.sideNav}`} aria-label={t('তথ্য ও সহায়তা', 'Information and support')}>
        {(Object.keys(sections) as HubSection[]).map(id => { const item = sections[id]; return <Link key={id} aria-current={id === section ? 'page' : undefined} href={href('/'+id, selection)}><item.icon size={20}/>{translate(item.label, lang)}</Link>; })}
      </nav>
      <section className={s.hubContent} aria-label={translate(content.label, lang)}>
        <div className={`mk-card ${s.feature}`}><div><span aria-hidden="true" className={s.tealRule}/><h2>{translate(content.heading, lang)}</h2><p>{translate(content.text, lang)}</p></div><Image src="/market/support.webp" alt={t('কর্মজীবীর প্রতীকী ছবি', 'Illustrative portrait of a professional')} width={580} height={380} sizes="(max-width: 660px) 100vw, 33vw"/></div>
        {section === 'about' && <>
          <h2>{t('আমাদের সহযোগী এজেন্সিগুলো','Our agency network')}</h2>
          <div className={s.miniAgencies}>{agencies.map(a => <Link key={a.id} className="mk-card" href={href('/agencies/'+a.id, { ...selection, agency: a.id })} aria-label={a.name}>
            <span aria-hidden="true" style={{color:a.color,background:`color-mix(in srgb, ${a.color} 12%, white)`}}>{a.initial}</span><b>{a.name.replace(/ INTERNATIONAL$| RECRUITING AGENCY$/, '')}</b>
          </Link>)}</div>
          <div className={s.infoPair}><div className="mk-card"><span className={s.iconWell}><Users/></span><div><h3>{t('আপনার প্রশ্নের তথ্য','Your enquiry details')}</h3><p>{t('বার্তা খোলার আগে নির্বাচিত দেশ, কাজ ও এজেন্সি মিলিয়ে নিন।','Check the destination, work and agency in your message before opening it.')}</p></div></div>
            <div className="mk-card"><span className={s.iconWell}><Building2/></span><div><h3>{t('এজেন্সির পরিচয়','Agency identity')}</h3><Link href={href('/agencies', selection)} className={s.textLink}>{t('এজেন্সির প্রোফাইল দেখুন','Explore agency profiles')}<ArrowRight size={15}/></Link></div></div></div>
        </>}
        <section><h2>{t('গুরুত্বপূর্ণ তথ্য','Important information')}</h2><Questions rows={questions[section]} firstOpen={section !== 'about'} /></section>
        {section === 'privacy' && <aside className={s.policyLink}><CheckCircle2/><div><h3>{t('প্রকাশিত অ্যাকাউন্ট ও কর্মক্ষেত্রের নীতি','Published account and workspace policy')}</h3><Link href="/privacy-policy" className={s.textLink}>{t('সম্পূর্ণ নীতি পড়ুন (ইংরেজি)','Read the full policy (English)')}<ExternalLink size={16}/></Link></div></aside>}
        {section === 'terms' && <aside className={s.policyLink}><ClipboardList/><div><h3>{t('মার্কেটপ্লেসের পূর্ণ শর্তাবলি','Full marketplace terms')}</h3><p>{t('এই প্রিভিউতে অনুমোদিত পূর্ণ শর্তাবলি যোগ করা বাকি।','Approved full marketplace terms are pending for this preview.')}</p></div></aside>}
      </section>
    </div>
    <ContactBanner title={['আমাদের সঙ্গে কথা বলুন','Talk with us']} text={['আপনার প্রশ্নের প্রসঙ্গ জানিয়ে যোগাযোগ করুন।','Include the context of your question when you get in touch.']}/>
    <nav className={`mk-card ${s.moreLinks}`} aria-label={t('আরও জানতে পারেন','More information')}><strong>{t('আরও জানতে পারেন','Explore more')}</strong>{links.filter(l => l.path !== '/'+section).map(l => <Link key={l.path} href={href(l.path, selection)}><l.icon size={20}/>{t(...l.label)}<ArrowRight size={15}/></Link>)}{section === 'help' && <Link href={href('/contact', selection)}><MessageCircle size={20}/>{t('যোগাযোগ','Contact')}<ArrowRight size={15}/></Link>}</nav>
  </div></div>;
}
