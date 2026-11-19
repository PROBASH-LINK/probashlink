'use client';

import Link from 'next/link';
import { ArrowRight, BookOpen, BriefcaseBusiness, Building2, CircleHelp, ClipboardList, Globe2, Info, LayoutGrid, ListChecks } from 'lucide-react';
import { Flag, WhatsAppMark } from './MarketIcons';
import { usePublicCatalog } from './PublicCatalog';
import { useMarket } from './navigation';
import { matchesOffering, type Bilingual, type Country } from './catalog';
import { Breadcrumbs, ExampleBadge, Faq, Photo, PreviewBadge, readFilters, Tile, workIcons } from './DiscoveryShared';
import s from './discovery.module.css';

export function CountryDirectory() {
  const { offerings, countries } = usePublicCatalog();
  const { t, href, params } = useMarket();
  const filters = readFilters(params);
  const { work, agency } = filters;
  const destinations = countries.filter(c => (!filters.country || c.id === filters.country) && offerings.some(row => matchesOffering(row, { country: c.id, work, agency })));
  return <div className={s.directory}>
    <div className={'mk-wrap ' + s.directoryIntro}><PreviewBadge /><Breadcrumbs items={[{ label: t('দেশ', 'Countries') }]} />
      <h1>{t('কোন দেশে যেতে চান?', 'Where would you like to work?')}</h1>
      <p>{t('দেশ অনুযায়ী কাজের ধরন, এজেন্সির পরিচয় ও প্রস্তুতির তথ্য দেখুন।', 'Explore work types, agency profiles and preparation by destination.')}</p>
    </div>
    <div className={'mk-wrap ' + s.directoryBody}><div className={s.countryTiles}>
      {destinations.map(c => <Tile key={c.id} image={c.image} country={c.id} title={t(c.bn,c.en)} href={href('/countries/' + c.id, { work, agency })} />)}
    </div>
    {!destinations.length && <section className={s.empty}><Globe2 /><h2>{t('এই নির্বাচনে কোনো দেশ পাওয়া যায়নি', 'No countries match this selection')}</h2>
      <Link href={href('/countries')} className={s.outlineLink}>{t('সব দেশ দেখুন', 'View all countries')}</Link></section>}
    </div>
  </div>;
}

const preparations = [
  { icon: BriefcaseBusiness, bn: 'দক্ষতা', en: 'Skills', detailBn: 'কাজের ধরন অনুযায়ী নিজের দক্ষতা ও অভিজ্ঞতার তালিকা তৈরি করুন।', detailEn: 'List your skills and experience for the type of work you are exploring.' },
  { icon: ClipboardList, bn: 'প্রয়োজনীয় তথ্য', en: 'Information to prepare', detailBn: 'আলোচনার আগে আপনার প্রশ্নগুলো লিখে রাখুন।', detailEn: 'Write down the questions you would like to discuss.' },
  { icon: ListChecks, bn: 'প্রক্রিয়া সম্পর্কে জানুন', en: 'Understand the process', detailBn: 'এজেন্সির পরিচিতি দেখে পরবর্তী ধাপ সম্পর্কে জেনে নিন।', detailEn: 'Review the agency profile and ask about the next steps.' },
];

function Preparation() {
  const { t } = useMarket();
  return <div className={s.preparation}>{preparations.map(p => <div key={p.en}><span className={s.prepIcon}><p.icon size={22} /></span><section>
    <h3>{t(p.bn,p.en)}</h3><p>{t(p.detailBn,p.detailEn)}</p></section></div>)}</div>;
}

function questions(country: Country): { question:Bilingual; answer:Bilingual }[] {
  return [
    {question:{bn: country.bn + ' সম্পর্কে কী ধরনের সেবা দেখতে পাব?',en:'Which services can I explore for ' + country.en + '?'}, answer:{bn:'উপরের তালিকায় দেশটির জন্য কাজ ও সংশ্লিষ্ট এজেন্সি দেওয়া আছে। বর্তমানে কোনো পদ খালি আছে কি না আলোচনায় জেনে নিন।',en:'The listings show work categories and associated agencies. Ask about current availability during your discussion.'}},
    {question:{bn:'এজেন্সি সম্পর্কে কীভাবে জানব?',en:'How can I find out about an agency?'}, answer:{bn:'এজেন্সি ট্যাবে গিয়ে প্রতিষ্ঠানের প্রোফাইল খুলুন। সেখানে উপলভ্য অফিস ও লাইসেন্সের তথ্য পাবেন।',en:'Open a profile from the Agencies tab for available office and licence information.'}},
    {question:{bn:'যোগাযোগের জন্য কীভাবে এগোব?',en:'How do I start a discussion?'}, answer:{bn:'দেশ, কাজ ও এজেন্সির তথ্য দেখে যোগাযোগের বাটন চাপুন। বার্তাটি পর্যালোচনা করে PROBASH LINK-এর কেন্দ্রীয় WhatsApp-এ এগিয়ে যাবেন।',en:'Choose your country, service and agency, then review your message before continuing to the central PROBASH LINK WhatsApp.'}},
  ];
}

export function CountryDetail({ country }: { country: Country }) {
  const { offerings, mode, agencies, works } = usePublicCatalog();
  const { t, href, params } = useMarket();
  const tab = params.get('tab') || 'work';
  const { work, agency } = readFilters(params);
  const ctx = { country: country.id, work, agency };
  const rows = offerings.filter(row => matchesOffering(row, ctx));
  const types = works.filter(w => rows.some(row => row.work === w.id));
  const companies = agencies.filter(a => rows.some(row => row.agency === a.id));
  const path = '/countries/' + country.id;
  const tabs = [
    { id:'work', icon:LayoutGrid, bn:'কাজের ধরন', en:'Work types' },
    { id:'agencies', icon:Building2, bn:'এজেন্সি', en:'Agencies' },
    { id:'preparation', icon:ClipboardList, bn:'প্রস্তুতি', en:'Preparation' },
    { id:'faq', icon:CircleHelp, bn:'সাধারণ প্রশ্ন', en:'Questions' },
  ];
  const active = tabs.some(item => item.id === tab) ? tab : 'work';
  const countryName = t(country.bn,country.en);
  const localNames: Record<string, string> = { 'saudi-arabia':'সৌদি আরবে', qatar:'কাতারে', uae:'সংযুক্ত আরব আমিরাতে', malaysia:'মালয়েশিয়ায়' };
  const contact = <section className={s.contactBanner}><span className={s.watermark} aria-hidden><WhatsAppMark size={83} /></span>
    <h2>{t('আপনার প্রয়োজন জানান', 'Tell us what you need')}</h2>
    <p>{t(country.bn + ' সম্পর্কে আপনার প্রশ্ন জানান। নির্বাচিত কাজ ও এজেন্সির প্রসঙ্গ নিয়ে কেন্দ্রীয় WhatsApp-এ আলোচনা করুন।', 'Discuss your questions about ' + country.en + ' through the central PROBASH LINK WhatsApp with your chosen context.')}</p>
    <Link className={s.blueLink} href={href('/contact',ctx)}><WhatsAppMark size={19}/>{t('WhatsApp-এ যোগাযোগ করুন', 'Discuss on WhatsApp')}<ArrowRight size={17}/></Link>
  </section>;
  const agencySection = <section className={s.detailSection}><h2>{mode === 'demo' ? t('এই দেশের সেবার উদাহরণ', 'Agency service examples') : t('এই দেশে প্রকাশিত সেবা', 'Published services in this country')}</h2>
    <div className={s.agencyGrid}>{companies.map(a => {
      const agencyRows = rows.filter(row => row.agency === a.id);
      const workNames = [...new Set(agencyRows.map(row => works.find(w => w.id === row.work)!))].map(w => t(w.bn,w.en)).join(', ');
      return <article className={s.agencyRow} key={a.id}><span className={s.initial} style={{color:a.color}}>{a.initial}</span>
        <div><h3>{a.name}</h3><p>{workNames}</p></div>
        <div className={s.agencyActions}><Link className={s.outlineLink} href={href('/agencies/' + a.id, { ...ctx, agency:a.id })}><Info size={16}/>{t('এজেন্সির তথ্য','Agency profile')}</Link>
          <Link className={s.blueLink} href={href('/jobs', { ...ctx, agency:a.id })}>{t('সেবা দেখুন','View services')}<ArrowRight size={16}/></Link></div>
      </article>;
    })}</div></section>;
  const faq = <section className={s.detailSection}><h2>{t('সাধারণ প্রশ্ন', 'Common questions')}</h2><Faq entries={questions(country)} /></section>;
  const requestedCountry = params.get('country');
  if (requestedCountry && requestedCountry !== country.id) {
    return <section className={'mk-wrap ' + s.detailSection}><div className={s.empty}><Info size={30} />
      <h1>{t('নির্বাচিত দেশ ও এই পৃষ্ঠার দেশ আলাদা', 'This page shows a different country')}</h1>
      <p>{t('আগের দেশটি রেখে ফলাফল দেখুন, অথবা এই দেশের তথ্য বেছে নিন।', 'Keep the country you selected, or explicitly choose the destination on this page.')}</p>
      <div className={s.conflictButtons}><Link className={s.outlineLink} href={href('/jobs',{ country:requestedCountry,work,agency })}>{t('আগের নির্বাচন দেখুন','Keep my selection')}</Link>
      <Link className={s.blueLink} href={href(path,ctx)}>{t(country.bn + ' বেছে নিন','Choose ' + country.en)}</Link></div>
    </div></section>;
  }
  return <div>
    <div className={s.detailHero}>
      <div className={s.heroPicture}><Photo src={country.id === 'saudi-arabia' ? '/market/saudi-hero.webp' : country.image} alt={countryName} priority sizes="(max-width: 660px) 100vw, 60vw" /></div>
      <div className={'mk-wrap ' + s.heroInner}><div className={s.heroCopy}><PreviewBadge />
        <Breadcrumbs items={[{ label:t('দেশ','Countries'), url:href('/countries',{work,agency}) },{ label:countryName }]} />
        <ExampleBadge />
        <h1>{t(localNames[country.id] || country.bn, 'Work information')}<em>{t('কাজের তথ্য', 'in ' + country.en)}</em></h1>
        <p><Flag country={country.id} />{t('কাজ ও এজেন্সির তথ্য দেখে এগিয়ে যান।', 'Explore services and agency information.')}</p>
      </div></div>
    </div>
    <div className={'mk-wrap ' + s.detailBody}>
      <nav aria-label={t('দেশের তথ্য','Country information')} className={s.navTabs}>{tabs.map(item => <Link key={item.id} href={href(path,{ work,agency,tab:item.id })} scroll={false} aria-current={active === item.id ? 'page' : undefined}><item.icon size={21}/>{t(item.bn,item.en)}</Link>)}</nav>
      {active === 'work' && <section className={s.detailSection}><h2>{t('এই দেশে কাজের ধরন', 'Work types in this country')}</h2>
        <div className={s.tileGrid}>{types.map(w => <Tile key={w.id} title={t(w.bn,w.en)} image={w.image} icon={workIcons[w.id]} href={href('/jobs',{ ...ctx,work:w.id })}/>)}</div>
      </section>}
      {!rows.length && (active === 'work' || active === 'agencies') && <section className={s.empty}><Globe2 /><h2>{t('নির্বাচিত কাজ বা এজেন্সির সেবা নেই', 'No service matches this work or agency')}</h2>
        <Link href={href(path)} className={s.outlineLink}>{t('এই দেশের সব সেবা দেখুন','View all services in this country')}</Link></section>}
      {(active === 'agencies' || active === 'work') && rows.length > 0 && agencySection}
      {(active === 'preparation' || active === 'work') && <div className={s.split}><section className={s.detailSection}><h2>{t('শুরু করার আগে', 'Before you start')}</h2><Preparation /></section>{contact}</div>}
      {(active === 'faq' || active === 'work') && faq}
      <div className={s.detailSection}><h2>{t('যেভাবে কাজ করে', 'How it works')}</h2><div className={s.steps}>
        <Link href={href('/jobs',ctx)}><span><Globe2 /></span><strong>{t('কাজ খুঁজুন','Browse services')}</strong></Link>
        <Link href={href('/agencies',ctx)}><span><BookOpen /></span><strong>{t('এজেন্সি দেখুন','Explore agencies')}</strong></Link>
        <Link href={href('/contact',ctx)}><span><WhatsAppMark size={24} /></span><strong>{t('আলোচনা করুন','Start a conversation')}</strong></Link>
      </div></div>
    </div>
  </div>;
}
