'use client';

import Link from 'next/link';
import Image from 'next/image';
import type { CSSProperties } from 'react';
import { BookOpen, BriefcaseBusiness, Building2, ClipboardCheck, ClipboardList, FileQuestion, Info, Search, ShieldCheck, UserRound } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Flag, WhatsAppMark } from './MarketIcons';
import { useMarketContact } from './MarketContactContext';
import { usePublicCatalog } from './PublicCatalog';
import { useMarket } from './navigation';
import { jobArtwork } from './visual-assets';
import { matchesOffering, offerContext, type Offering } from './catalog';
import { Breadcrumbs, cx, ExampleBadge, PreviewBadge, readFilters, Steps, Tile, workIcons } from './DiscoveryShared';
import s from './discovery.module.css';

const descriptions: Record<string,[string,string]> = {
  driving: ['পণ্য বা যাত্রী পরিবহন, রুট পরিকল্পনা ও যানবাহন চালনার বিভিন্ন ধরনের কাজ সম্পর্কে জানুন।','Explore passenger and goods transport, route planning and vehicle operation.'],
  construction: ['সাইটে নির্মাণ সহায়তা, সরঞ্জাম ব্যবহার এবং কারিগরি কাজের বিভিন্ন দায়িত্ব সম্পর্কে জানুন।', 'Explore site support, equipment handling and the range of construction trades.'],
  hospitality: ['হোটেলের অতিথিসেবা, কক্ষ পরিচর্যা ও দৈনন্দিন পরিচালনায় সহায়তার বিভিন্ন কাজ দেখুন।','Explore guest services, housekeeping and day-to-day hotel operations.'],
  logistics: ['পণ্য গ্রহণ, সংরক্ষণ, প্রস্তুত করা এবং বিতরণের বিভিন্ন দায়িত্ব সম্পর্কে জানুন।','Explore goods receiving, storage, order preparation and distribution.'],
  electrical: ['বৈদ্যুতিক সরঞ্জাম, সংযোগ ও পরীক্ষা-সংক্রান্ত কাজের ধরন সম্পর্কে জানুন।','Explore the types of work involving electrical equipment, installation and testing.'],
  maintenance: ['সরঞ্জাম পরিচর্যা, নিয়মিত পর্যবেক্ষণ ও রক্ষণাবেক্ষণ সহায়তার কাজ সম্পর্কে জানুন।','Explore equipment care, regular inspection and maintenance support.'],
  support: ['গ্রাহকের প্রশ্ন বোঝা, তথ্য দেওয়া ও দৈনন্দিন সেবা সমন্বয়ের কাজ সম্পর্কে জানুন।','Explore customer enquiries, information support and daily service coordination.'],
};

export default function DiscoveryService({ offer }: {offer: Offering}) {
  const { offerings, agencies, countries, works } = usePublicCatalog();
  const contact = useMarketContact();
  const { t, params, href } = useMarket();
  const work = works.find(w => w.id === offer.work)!;
  const country = countries.find(c => c.id === offer.country)!;
  const agency = agencies.find(a => a.id === offer.agency)!;
  const Icon = workIcons[work.id] || BriefcaseBusiness;
  const selected = readFilters(params);
  const ctx = offerContext(offer,selected.agency);
  const openTopic=offer.opportunityType==='information' && !selected.agency;
  const path = '/jobs/' + offer.id;
  const conflict = !matchesOffering(offer,selected) || Boolean(params.get('service') && params.get('service') !== offer.id);
  const tabs = [
    { id:'overview',bn:'সেবার পরিচিতি',en:'Overview' },
    { id:'preparation',bn:'প্রস্তুতি',en:'Preparation' },
    { id:'next',bn:'যেভাবে এগোবেন',en:'Next steps' },
  ];
  const tab = tabs.find(v => v.id === params.get('tab'))?.id || 'overview';
  const body: { icon: LucideIcon; title: string; text: string }[] = {
    overview: [
      { icon:Icon, title:t('কাজের ধরন','About the work'), text:descriptions[work.id] ? t(...descriptions[work.id]) : t('কাজের দায়িত্ব, প্রয়োজনীয় দক্ষতা ও বর্তমান সুযোগ সম্পর্কে প্রশ্ন করতে পারেন।','Ask about duties, skills and current opportunities in this occupation.') },
      { icon:UserRound, title:t('দক্ষতা ও অভিজ্ঞতা','Skills & experience'), text:t('আপনার আগের কাজের অভিজ্ঞতা, প্রশিক্ষণ ও কাজের পছন্দ এজেন্সিকে জানাতে পারেন।','Tell the agency about your previous work, training and preferences.') },
      { icon:ClipboardList, title:t('প্রয়োজনীয় তথ্য','Information to clarify'), text:t('কাজের নির্দিষ্ট দায়িত্ব, প্রয়োজনীয় কাগজপত্র ও অন্যান্য বিস্তারিত নিয়ে আলোচনা করুন।','Discuss the specific duties, requested documents and other details.') },
    ],
    preparation: [
      { icon:ClipboardCheck,title:t('আপনার অভিজ্ঞতা সাজান','Prepare your work history'),text:t('আগে কোথায় কী ধরনের কাজ করেছেন এবং কোন প্রশিক্ষণ নিয়েছেন তা লিখে রাখুন।','Write down the tasks you have done and any relevant training.') },
      { icon:FileQuestion,title:t('প্রয়োজনীয় কাগজপত্র জেনে নিন','Ask about documents'),text:t('আপনার নির্বাচিত দেশের জন্য কী তথ্য প্রয়োজন তা আগে জেনে নিন।','Ask which information applies to the particular service and country.') },
      { icon:BookOpen,title:t('প্রশ্নের তালিকা করুন','List your questions'),text:t('দায়িত্ব, সময়সীমা, খরচ ও পরবর্তী ধাপ নিয়ে কী জানতে চান তা ঠিক করুন।','Prepare questions about duties, timing, costs and next steps.') },
    ],
    next: [
      { icon:Search,title:t('তথ্য পর্যালোচনা করুন','Review the service'),text:t('দেশ ও কাজের ধরন আপনার আগ্রহের সঙ্গে মেলে কি না দেখুন।','Check whether the destination and work type match your interests.') },
      { icon:Building2,title:t('এজেন্সির পরিচয় দেখুন','Check the agency profile'),text:t('প্রতিষ্ঠানের সেবা, অফিস ও লাইসেন্স সম্পর্কে উপলভ্য তথ্য দেখুন।','Read the available service, office and licensing information.') },
      { icon:ShieldCheck,title:t('লাইসেন্স ও শর্ত যাচাই করুন','Check the licence and terms'),text:t('আবেদন বা টাকা দেওয়ার আগে এজেন্সির লাইসেন্স, লিখিত শর্ত ও খরচ নিজে যাচাই করুন।',"Before you apply or pay, check the agency's licence, written terms and costs yourself.") },
    ],
  }[tab as 'overview'|'preparation'|'next'];
  const profile = href('/agencies/' + agency.id,ctx);
  // Related cards explicitly name another service. A previously selected agency is kept.
  const candidates = offerings.filter(row =>
    row.id !== offer.id &&
    !(offer.opportunityType === 'information' && offer.serviceId && row.serviceId === offer.serviceId) &&
    (!selected.agency || row.agency === selected.agency)
  );
  const related = candidates.filter((row,index) => candidates.findIndex(other => other.work === row.work) === index).slice(0,3);
  const activePath = (id:string) => href(path,{ ...selected, type:params.get("type") || undefined, service:params.get('service') || undefined, tab:id });
  // A photo only where provenance-tracked artwork exists; low-resolution legacy photos are never stretched.
  const art = jobArtwork(offer.work, '');
  return <>
    <section className="pl-pagehead" data-variant="detail"><div className="mk-wrap"><div className="pl-pagehead__inner">
      <Breadcrumbs items={[{label:t('কাজের তথ্য','Work information'),url:href('/jobs',selected)},{label:t(offer.bn,offer.en)}]} />
      <PreviewBadge />
      <h1>{t(offer.bn,offer.en)}</h1>
      <p className="pl-lead">{t('কাজের ধরন, প্রয়োজনীয় প্রস্তুতি ও এজেন্সির তথ্য জানুন।','Learn about the work, preparation and agency.')}</p>
      <ExampleBadge information={offer.opportunityType==='information'}/>
      <div className="pl-meta"><span><Flag country={country.id} width={24} />{t(country.bn,country.en)}</span><span><Icon aria-hidden="true" />{t(work.bn,work.en)}</span></div>
      {art && <figure className="pl-pagehead__art"><Image src={art} alt="" fill unoptimized loading="eager" fetchPriority="high" sizes="(min-width:900px) 520px, 100vw" /></figure>}
    </div></div></section>
    <div className={cx('mk-wrap', s.serviceBody)}>
      {conflict ? <section className="pl-empty"><Info aria-hidden="true" /><h2>{t('পছন্দের সঙ্গে এই সেবা মিলছে না','This service differs from your selection')}</h2>
        <p>{t('এই সেবার দেশ, কাজ বা এজেন্সি আপনার সংরক্ষিত পছন্দ থেকে আলাদা। আগের পছন্দে ফিরে যান, অথবা এই সেবার তথ্য বেছে নিন।','This service has a different country, work type or agency. Return to your selection or explicitly choose this service.')}</p>
        <div className={s.actions}><Link className="pl-btn pl-btn--secondary" href={href('/jobs',selected)}>{t('পছন্দে ফিরে যান','Return to my selection')}</Link>
          <Link className="pl-btn pl-btn--primary" href={href(path,ctx)}>{t('এই সেবা বেছে নিন','Choose this service')}</Link></div></section> : <>
        <div className="pl-split">
          <div className={s.main}>
            <nav aria-label={t('সেবার তথ্য','Service information')} className="pl-tabs">{tabs.map(item =>
              <Link key={item.id} href={activePath(item.id)} scroll={false} aria-current={tab === item.id ? 'page' : undefined}>{t(item.bn,item.en)}</Link>)}</nav>
            <ul className="pl-inforows">{body.map(b => <li key={b.title} className="pl-inforow"><span><b.icon aria-hidden="true" /></span>
              <h2 className="pl-h3">{b.title}</h2><p>{b.text}</p></li>)}</ul>
            <h2 className={cx('pl-h2', s.stepsTitle)}>{t('৩ ধাপে এগিয়ে যান','Continue in three steps')}</h2>
            <Steps service={offer} chosenAgency={selected.agency}/>
          </div>
          <aside className={cx('pl-card', s.aside)} aria-labelledby="service-aside-title">
            {openTopic ? <>
              <h2 id="service-aside-title" className="pl-h3">{t('কোন এজেন্সি এই কাজের তথ্য দেয়?','Which agencies cover this work?')}</h2>
              <Link className="pl-btn pl-btn--secondary pl-btn--block" href={href('/agencies',{ country:offer.country, work:offer.work })}>{t('এই কাজের এজেন্সিগুলো দেখুন','See agencies for this work')}</Link>
              <p className="pl-note"><Info aria-hidden="true" />{t('এজেন্সির প্রোফাইলে অফিস ও লাইসেন্সের তথ্য দেখে সিদ্ধান্ত নিন।',"Check each agency's office and licence details before you decide.")}</p>
            </> : <>
              <div className={s.asideAgency} style={{ '--agency': agency.color } as CSSProperties}>
                <span className="pl-monogram" aria-hidden="true">{agency.initial}</span>
                <h2 id="service-aside-title" className={s.agencyTitle}>{agency.name}</h2>
              </div>
              <Link className="pl-btn pl-btn--secondary pl-btn--block" href={profile}>{t('এজেন্সির প্রোফাইল দেখুন','View agency profile')}</Link>
              <p className="pl-note"><Info aria-hidden="true" />{t('এই এজেন্সির লাইসেন্স ও অফিসের তথ্য প্রোফাইলে দেখুন।',"See this agency's licence and office details on its profile.")}</p>
            </>}
            <dl className={cx('pl-dl', s.facts)}>
              <div><dt>{t('দেশ','Country')}</dt><dd>{t(country.bn,country.en)}</dd></div>
              <div><dt>{t('কাজ','Work')}</dt><dd>{t(work.bn,work.en)}</dd></div>
            </dl>
            {contact && <>
              <Link className="pl-btn pl-btn--primary pl-btn--block" href={href('/contact',ctx)}><WhatsAppMark size={20}/>{t('অনুসন্ধান পাঠান','Send an inquiry')}</Link>
              <p className="pl-note">{openTopic ? t('আপনি এজেন্সি বেছে নিতে পারেন, অথবা উপলব্ধ যোগ্য এজেন্সিকে অনুসন্ধানটি দিতে পারেন।','Choose an agency or let an available eligible agency receive your inquiry.') : t('নির্বাচিত এজেন্সি সম্পর্কে প্রশ্ন করতে পারেন।','Ask about the selected agency.')}</p>
            </>}
          </aside>
        </div>
        {related.length > 0 && <section className="pl-section" aria-labelledby="service-related-title">
          <div className="pl-section-head"><h2 id="service-related-title" className="pl-h2">{t('আরও সেবার তথ্য','More services')}</h2>
            <Link className="pl-link" href={href('/jobs',{agency:selected.agency})}>{t('সব কাজ দেখুন','Browse work')}</Link></div>
          <ul className={cx('pl-tile-grid', s.tiles)}>{related.map(row => <li key={row.id}><Tile href={href('/jobs/' + row.id,offerContext(row,selected.agency))} image={jobArtwork(row.work, row.image)} title={t(row.bn,row.en)} /></li>)}</ul>
        </section>}
      </>}
    </div>
  </>;
}
