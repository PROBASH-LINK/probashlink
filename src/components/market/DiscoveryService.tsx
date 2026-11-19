'use client';

import Link from 'next/link';
import { ArrowRight, BookOpen, BriefcaseBusiness, Building2, ClipboardCheck, ClipboardList, FileQuestion, Globe2, Info, MapPin, Route, Search, UserRound } from 'lucide-react';
import { Flag, WhatsAppMark } from './MarketIcons';
import { usePublicCatalog } from './PublicCatalog';
import { useMarket } from './navigation';
import { matchesOffering, offerContext, type Offering } from './catalog';
import { Breadcrumbs, ExampleBadge, Photo, PreviewBadge, readFilters, Steps, Tile, workIcons } from './DiscoveryShared';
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
  const { offerings, mode, agencies, countries, works } = usePublicCatalog();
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
    { id:'overview',bn:'সেবার পরিচিতি',en:'Overview',icon:Globe2 },
    { id:'preparation',bn:'প্রস্তুতি',en:'Preparation',icon:ClipboardList },
    { id:'next',bn:'যেভাবে এগোবেন',en:'Next steps',icon:Route },
  ];
  const tab = tabs.find(v => v.id === params.get('tab'))?.id || 'overview';
  const body = {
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
      { icon:WhatsAppMark,title:t('বার্তা দেখে আলোচনা শুরু করুন','Review your message'),text:t('দেশ, কাজ ও এজেন্সির প্রসঙ্গ মিলিয়ে কেন্দ্রীয় WhatsApp-এ এগিয়ে যান।','Confirm the country, work and agency before continuing to the central WhatsApp.') },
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
  const activePath = (id:string) => href(path,{ ...selected, service:params.get('service') || undefined, tab:id });
  return <div>
    <div className={s.detailHero}>
      <div className={s.heroPicture}><Photo src={offer.id === 'driving' ? '/market/driving-hero.webp' : offer.image} alt={t(offer.bn,offer.en)} priority sizes="(max-width: 660px) 100vw, 60vw" /></div>
      <div className={'mk-wrap ' + s.heroInner}><div className={s.heroCopy}>
        <PreviewBadge /><Breadcrumbs items={[{label:t('কাজের তথ্য','Work information'),url:href('/jobs',selected)},{label:t(offer.bn,offer.en)}]} />
        <ExampleBadge information={offer.opportunityType==='information'}/><h1>{t(offer.bn,offer.en)}</h1>
        <p>{t('কাজের ধরন, প্রয়োজনীয় প্রস্তুতি ও এজেন্সির তথ্য জানুন।','Learn about the work, preparation and agency.')}</p>
        <div className={s.metaTags}><span><Flag country={country.id} />{t(country.bn,country.en)}</span><span><Icon size={15}/>{t(work.bn,work.en)}</span></div>
      </div></div>
    </div>
    <div className={'mk-wrap ' + s.serviceBody}>
      {conflict ? <section className={s.empty}><Info size={34}/><h2>{t('পছন্দের সঙ্গে এই সেবা মিলছে না','This service differs from your selection')}</h2>
        <p>{t('এই সেবার দেশ, কাজ বা এজেন্সি আপনার সংরক্ষিত পছন্দ থেকে আলাদা। আগের পছন্দে ফিরে যান, অথবা এই সেবার তথ্য বেছে নিন।','This service has a different country, work type or agency. Return to your selection or explicitly choose this service.')}</p>
        <div className={s.conflictButtons}><Link className={s.outlineLink} href={href('/jobs',selected)}>{t('পছন্দে ফিরে যান','Return to my selection')}</Link>
          <Link className={s.blueLink} href={href(path,ctx)}>{t('এই সেবা বেছে নিন','Choose this service')}</Link></div></section> : <>
        <div className={s.serviceColumns}>
          <section className={s.infoPanel}>
            <nav aria-label={t('সেবার তথ্য','Service information')} className={s.navTabs}>{tabs.map(item =>
              <Link key={item.id} href={activePath(item.id)} scroll={false} aria-current={tab === item.id ? 'page' : undefined}><item.icon size={20}/>{t(item.bn,item.en)}</Link>)}</nav>
            <div className={s.infoRows}>{body.map(b => <div key={b.title}><span><b.icon size={29}/></span><section><h2>{b.title}</h2><p>{b.text}</p></section></div>)}</div>
            <h2 className={s.lowerHeading}>{t('৩ ধাপে এগিয়ে যান','Continue in three steps')}</h2><Steps service={offer} chosenAgency={selected.agency}/>
          </section>
          <aside className={s.contactPanel}>
            {!openTopic && <span className={s.initial} style={{color:agency.color}}>{agency.initial}</span>}<h2>{openTopic ? t('এই কাজ সম্পর্কে জানতে চান?','Have a question about this work?') : agency.name}</h2>
            <span className={s.preview}>{offer.opportunityType==='information' ? t('কাজ সম্পর্কে তথ্য','Work information') : mode === 'demo' ? t('উদাহরণ হিসেবে প্রদর্শিত','Shown as an example') : t('প্রকাশিত সেবার তথ্য','Published service information')}</span>
            {!openTopic && <Link className={s.profileLink} href={profile}>{t('এজেন্সির প্রোফাইল দেখুন','View agency profile')}<ArrowRight size={16}/></Link>}
            <dl><div><dt><MapPin size={18}/>{t('দেশ','Country')}</dt><dd>{t(country.bn,country.en)}</dd></div>
              <div><dt><BriefcaseBusiness size={18}/>{t('কাজ','Work')}</dt><dd>{t(work.bn,work.en)}</dd></div></dl>
            <Link className={s.blueLink} href={href('/contact',ctx)}><WhatsAppMark size={20}/>{t('অনুসন্ধান পাঠান','Send an inquiry')}</Link>
            <p>{openTopic ? t('আপনি এজেন্সি বেছে নিতে পারেন, অথবা উপলব্ধ যোগ্য এজেন্সিকে অনুসন্ধানটি দিতে পারেন।','Choose an agency or let an available eligible agency receive your inquiry.') : t('নির্বাচিত এজেন্সি সম্পর্কে প্রশ্ন করতে পারেন।','Ask about the selected agency.')}</p>
          </aside>
        </div>
        {related.length > 0 && <section className={s.detailSection}><div className={s.sectionHeading}><h2>{t('আরও সেবার তথ্য','More services')}</h2><Link href={href('/jobs',{agency:selected.agency})}>{t('সব কাজ দেখুন','Browse work')}<ArrowRight size={16}/></Link></div>
          <div className={s.tileGrid}>{related.map(row => <Tile key={row.id} href={href('/jobs/' + row.id,offerContext(row,selected.agency))} image={row.image} icon={workIcons[row.work]} title={t(row.bn,row.en)} />)}</div>
        </section>}
      </>}
    </div>
  </div>;
}
