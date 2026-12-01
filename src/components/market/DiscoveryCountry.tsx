'use client';

import Link from 'next/link';
import Image from 'next/image';
import type { CSSProperties } from 'react';
import { BriefcaseBusiness, ChevronRight, ClipboardList, Globe2, Info, ListChecks } from 'lucide-react';
import { Flag, WhatsAppMark } from './MarketIcons';
import { useMarketContact } from './MarketContactContext';
import { usePublicCatalog } from './PublicCatalog';
import { useMarket } from './navigation';
import { destinationArtwork, jobArtwork } from './visual-assets';
import { matchesOffering, type Bilingual, type Country } from './catalog';
import { Breadcrumbs, cx, ExampleBadge, Faq, PreviewBadge, readFilters, Tile } from './DiscoveryShared';
import s from './discovery.module.css';

export function CountryDirectory() {
  const { offerings, countries, works, agencies } = usePublicCatalog();
  const { t, href, params } = useMarket();
  const filters = readFilters(params);
  const { work, agency } = filters;
  // Every approved destination is listed by name; a work or agency filter narrows to matching published information.
  const query = (params.get('q') || '').trim();
  const destinations = countries.filter(c => [c.bn,c.en,c.id].some(name => name.toLocaleLowerCase().includes(query.toLocaleLowerCase())) && (!filters.country || c.id === filters.country) && ((!work && !agency) || offerings.some(row => matchesOffering(row, { country: c.id, work, agency }))));
  // Up to three distinct published work names, never counts (spec §5.5).
  const status = (id: string) => {
    const names = [...new Set(offerings.filter(row => matchesOffering(row, { country: id, work, agency })).map(row => row.work))]
      .flatMap(workId => { const item = works.find(w => w.id === workId); return item ? [t(item.bn, item.en)] : []; }).slice(0, 3);
    // Owner (26 Nov 2026): destinations without published information show their name only.
    return names.join(', ');
  };
  const to = (id: string) => href('/countries/' + id, { work, agency });
  return <>
    <section className="pl-pagehead" data-variant="directory"><div className="mk-wrap"><div className="pl-pagehead__inner">
      <PreviewBadge />
      <h1>{t('কোন দেশে যেতে চান?', 'Where would you like to work?')}</h1>
      <p className="pl-lead">{t('দেশ অনুযায়ী কাজের ধরন, এজেন্সির পরিচয় ও প্রস্তুতির তথ্য দেখুন।', 'Explore work types, agency profiles and preparation by destination.')}</p>
    </div></div></section>
    <div className={cx('mk-wrap', s.list)}>
      <form key={params.toString()} className={s.countryFilters} action="/countries" method="get" role="search">
        {params.get('lang') === 'en' && <input type="hidden" name="lang" value="en"/>}
        <label>{t('দেশের নাম','Country name')}<input type="search" name="q" defaultValue={query} placeholder={t('দেশ খুঁজুন','Search destinations')}/></label>
        <label>{t('দেশ','Country')}<select name="country" defaultValue={filters.country || ''}><option value="">{t('সব দেশ','All countries')}</option>{countries.map(c=><option key={c.id} value={c.id}>{t(c.bn,c.en)}</option>)}</select></label>
        <label>{t('কাজের ধরন','Work type')}<select name="work" defaultValue={work || ''}><option value="">{t('সব কাজ','All work types')}</option>{works.map(w=><option key={w.id} value={w.id}>{t(w.bn,w.en)}</option>)}</select></label>
        <label>{t('এজেন্সি','Agency')}<select name="agency" defaultValue={agency || ''}><option value="">{t('সব এজেন্সি','All agencies')}</option>{agencies.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
        <button type="submit" className="pl-btn pl-btn--primary">{t('খুঁজুন','Search')}</button>
        {(query || filters.country || work || agency) && <Link className="pl-link" href={href('/countries',{q:undefined,country:undefined,work:undefined,agency:undefined})}>{t('ফিল্টার মুছুন','Clear filters')}</Link>}
      </form>
      {destinations.length > 0 && <ul className={s.countryResults}>{destinations.map(c => {
        const art=destinationArtwork(c.id,'');
        const detail=status(c.id);
        return <li key={c.id}><Link className="pl-dest" href={to(c.id)}>
          {art && <Image src={art} alt="" fill unoptimized sizes="(max-width:600px) 46vw, (max-width:900px) 31vw, 240px" />}
          <span className="pl-dest__body"><span className="pl-dest__name"><Flag country={c.id} width={24} />{t(c.bn,c.en)}</span>{detail && <span className="pl-dest__meta">{detail}</span>}</span>
        </Link></li>;
      })}</ul>}
      {!destinations.length && <section className="pl-empty"><Globe2 aria-hidden="true" /><h2>{t('এই নির্বাচনে কোনো দেশ পাওয়া যায়নি', 'No countries match this selection')}</h2>
        <Link href={href('/countries',{q:undefined,country:undefined,work:undefined,agency:undefined})} className="pl-btn pl-btn--secondary">{t('সব দেশ দেখুন', 'View all countries')}</Link></section>}
    </div>
  </>;
}

const preparations = [
  { icon: BriefcaseBusiness, bn: 'দক্ষতা', en: 'Skills', detailBn: 'কাজের ধরন অনুযায়ী নিজের দক্ষতা ও অভিজ্ঞতার তালিকা তৈরি করুন।', detailEn: 'List your skills and experience for the type of work you are exploring.' },
  { icon: ClipboardList, bn: 'প্রয়োজনীয় তথ্য', en: 'Information to prepare', detailBn: 'আলোচনার আগে আপনার প্রশ্নগুলো লিখে রাখুন।', detailEn: 'Write down the questions you would like to discuss.' },
  { icon: ListChecks, bn: 'প্রক্রিয়া সম্পর্কে জানুন', en: 'Understand the process', detailBn: 'এজেন্সির পরিচিতি দেখে পরবর্তী ধাপ সম্পর্কে জেনে নিন।', detailEn: 'Review the agency profile and ask about the next steps.' },
];

function questions(country: Country): { question:Bilingual; answer:Bilingual }[] {
  return [
    {question:{bn: country.bn + ' সম্পর্কে কী ধরনের সেবা দেখতে পাব?',en:'Which services can I explore for ' + country.en + '?'}, answer:{bn:'উপরের তালিকায় দেশটির জন্য কাজ ও সংশ্লিষ্ট এজেন্সি দেওয়া আছে। বর্তমানে কোনো পদ খালি আছে কি না এজেন্সির কাছে জেনে নিন।',en:'The listings show work categories and associated agencies. Ask the agency about current availability.'}},
    {question:{bn:'এজেন্সি সম্পর্কে কীভাবে জানব?',en:'How can I find out about an agency?'}, answer:{bn:'এজেন্সি ট্যাবে গিয়ে প্রতিষ্ঠানের প্রোফাইল খুলুন। সেখানে উপলভ্য অফিস ও লাইসেন্সের তথ্য পাবেন।',en:'Open a profile from the Agencies tab for available office and licence information.'}},
    {question:{bn:'পরের ধাপে কী করব?',en:'What do I do next?'}, answer:{bn:'এজেন্সি ট্যাবে প্রতিষ্ঠানের প্রোফাইল খুলুন। অফিস ও লাইসেন্সের তথ্য দেখে সেই এজেন্সির সঙ্গে যোগাযোগ করুন।',en:'Open an agency profile from the Agencies tab. Check its office and licence details, then contact that agency.'}},
  ];
}

export function CountryDetail({ country }: { country: Country }) {
  const { offerings, mode, agencies, works } = usePublicCatalog();
  const contact = useMarketContact();
  const { t, href, params } = useMarket();
  const tab = params.get('tab') || 'work';
  const { work, agency } = readFilters(params);
  const ctx = { country: country.id, work, agency };
  const rows = offerings.filter(row => matchesOffering(row, ctx));
  // The status note describes this destination's catalogue rows, so a destination without any shows none.
  // It reads the unfiltered offerings so that a work or agency filter does not hide it.
  const listed = offerings.some(row => row.country === country.id);
  const types = works.filter(w => rows.some(row => row.work === w.id));
  const companies = agencies.filter(a => rows.some(row => row.agency === a.id));
  const path = '/countries/' + country.id;
  const tabs = [
    { id:'work', bn:'কাজের ধরন', en:'Work types' },
    { id:'agencies', bn:'এজেন্সি', en:'Agencies' },
    { id:'preparation', bn:'প্রস্তুতি', en:'Preparation' },
    { id:'faq', bn:'সাধারণ প্রশ্ন', en:'Questions' },
  ];
  const active = tabs.some(item => item.id === tab) ? tab : 'work';
  const countryName = t(country.bn,country.en);
  const localNames: Record<string, string> = { 'saudi-arabia':'সৌদি আরবে', singapore:'সিঙ্গাপুরে', maldives:'মালদ্বীপে', kuwait:'কুয়েতে', qatar:'কাতারে', italy:'ইতালিতে', portugal:'পর্তুগালে', brunei:'ব্রুনাইয়ে', cyprus:'সাইপ্রাসে' };
  // A photo only where provenance-tracked artwork exists; otherwise a 48 px flag beside the title.
  const art = destinationArtwork(country.id, '');
  const requestedCountry = params.get('country');
  if (requestedCountry && requestedCountry !== country.id) {
    return <section className="mk-wrap pl-section"><div className="pl-empty"><Info aria-hidden="true" />
      <h1>{t('নির্বাচিত দেশ ও এই পৃষ্ঠার দেশ আলাদা', 'This page shows a different country')}</h1>
      <p>{t('আগের দেশটি রেখে ফলাফল দেখুন, অথবা এই দেশের তথ্য বেছে নিন।', 'Keep the country you selected, or explicitly choose the destination on this page.')}</p>
      <div className={s.actions}><Link className="pl-btn pl-btn--secondary" href={href('/jobs',{ country:requestedCountry,work,agency })}>{t('আগের নির্বাচন দেখুন','Keep my selection')}</Link>
        <Link className="pl-btn pl-btn--primary" href={href(path,ctx)}>{t(country.bn + ' বেছে নিন','Choose ' + country.en)}</Link></div>
    </div></section>;
  }
  const empty = work || agency
    ? <section className="pl-empty"><Globe2 aria-hidden="true" /><h2>{t('নির্বাচিত কাজ বা এজেন্সির সেবা নেই', 'No service matches this work or agency')}</h2>
      <Link href={href(path)} className="pl-btn pl-btn--secondary">{t('এই দেশের সব সেবা দেখুন','View all services in this country')}</Link></section>
    : <section className="pl-empty"><Globe2 aria-hidden="true" /><h2>{t('এই দেশের কাজের তথ্য এখনো প্রকাশিত হয়নি', 'No work information has been published for this country yet')}</h2>
      <Link href={href('/countries')} className="pl-btn pl-btn--secondary">{t('সব দেশ দেখুন','View all countries')}</Link></section>;
  return <>
    <section className="pl-pagehead" data-variant="detail"><div className="mk-wrap"><div className="pl-pagehead__inner">
      <Breadcrumbs home={false} items={[{ label:t('দেশ','Countries'), url:href('/countries',{work,agency}) },{ label:countryName }]} />
      <PreviewBadge />
      <h1 className={art ? undefined : s.flagTitle}>{!art && <Flag country={country.id} width={48} />}{t((localNames[country.id] ?? country.bn) + ' কাজের তথ্য', 'Work information in ' + country.en)}</h1>
      <p className="pl-lead">{t('কাজ ও এজেন্সির তথ্য দেখে এগিয়ে যান।', 'Explore services and agency information.')}</p>
      {listed && <ExampleBadge />}
      {art && <figure className="pl-pagehead__art"><Image src={art} alt="" fill unoptimized loading="eager" fetchPriority="high" sizes="(min-width:900px) 520px, 100vw" /></figure>}
    </div></div></section>
    <div className="mk-wrap">
      <nav aria-label={t('দেশের তথ্য','Country information')} className="pl-tabs">{tabs.map(item => <Link key={item.id} href={href(path,{ work,agency,tab:item.id })} scroll={false} aria-current={active === item.id ? 'page' : undefined}>{t(item.bn,item.en)}</Link>)}</nav>
      <div className={s.sections}>
        {active === 'work' && rows.length > 0 && <section aria-labelledby="country-work-title">
          <div className="pl-section-head"><h2 id="country-work-title" className="pl-h2">{t('এই দেশে কাজের ধরন', 'Work types in this country')}</h2></div>
          <ul className={cx('pl-tile-grid', s.tiles)}>{types.map(w => <li key={w.id}><Tile title={t(w.bn,w.en)} image={jobArtwork(w.id, w.image)} href={href('/jobs',{ ...ctx,work:w.id })} /></li>)}</ul>
        </section>}
        {!rows.length && (active === 'work' || active === 'agencies') && empty}
        {(active === 'agencies' || active === 'work') && rows.length > 0 && <section aria-labelledby="country-agencies-title">
          <div className="pl-section-head"><h2 id="country-agencies-title" className="pl-h2">{mode === 'demo' ? t('এই দেশের সেবার উদাহরণ', 'Agency service examples') : t('এই দেশে প্রকাশিত সেবা', 'Published services in this country')}</h2></div>
          <ul className="pl-ledger">{companies.map(a => {
            const workNames = [...new Set(rows.filter(row => row.agency === a.id).map(row => row.work))]
              .flatMap(workId => { const item = works.find(w => w.id === workId); return item ? [t(item.bn, item.en)] : []; }).join(', ');
            return <li key={a.id} className="pl-ledger-row" style={{ '--agency': a.color } as CSSProperties}>
              <span className="pl-monogram" aria-hidden="true">{a.initial}</span>
              <span className="pl-ledger-row__main">
                <Link className="pl-ledger-row__name" href={href('/agencies/' + a.id, { ...ctx, agency:a.id })}>{a.name}</Link>
                {workNames && <span className="pl-ledger-row__type">{workNames}</span>}
              </span>
              <span className="pl-ledger-row__extra"><Link className="pl-link" href={href('/jobs', { ...ctx, agency:a.id })}>{t('সেবা দেখুন','View services')}</Link></span>
              <ChevronRight aria-hidden="true" />
            </li>;
          })}</ul>
        </section>}
        {(active === 'preparation' || active === 'work') && <section aria-labelledby="country-prep-title">
          <div className="pl-section-head"><h2 id="country-prep-title" className="pl-h2">{t('শুরু করার আগে', 'Before you start')}</h2></div>
          <ul className="pl-inforows">{preparations.map(p => <li key={p.en} className="pl-inforow"><span><p.icon aria-hidden="true" /></span>
            <h3>{t(p.bn,p.en)}</h3><p>{t(p.detailBn,p.detailEn)}</p></li>)}</ul>
        </section>}
        {(active === 'preparation' || active === 'work') && contact && <section className={cx('pl-card', s.banner)} aria-labelledby="country-contact-title">
          <h2 id="country-contact-title" className="pl-h3">{t('আপনার প্রয়োজন জানান', 'Tell us what you need')}</h2>
          <p>{t(country.bn + ' সম্পর্কে আপনার প্রশ্ন জানান। নির্বাচিত কাজ ও এজেন্সির প্রসঙ্গ নিয়ে কেন্দ্রীয় WhatsApp-এ আলোচনা করুন।', 'Discuss your questions about ' + country.en + ' through the central PROBASH LINK WhatsApp with your chosen context.')}</p>
          <Link className="pl-btn pl-btn--secondary" href={href('/contact',ctx)}><WhatsAppMark size={20}/>{t('WhatsApp-এ যোগাযোগ করুন', 'Discuss on WhatsApp')}</Link>
        </section>}
        {(active === 'faq' || active === 'work') && <section aria-labelledby="country-faq-title">
          <div className="pl-section-head"><h2 id="country-faq-title" className="pl-h2">{t('সাধারণ প্রশ্ন', 'Common questions')}</h2></div>
          <Faq entries={questions(country)} />
        </section>}
      </div>
    </div>
  </>;
}
