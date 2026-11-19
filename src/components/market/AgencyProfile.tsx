'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, BriefcaseBusiness, Building2, ChevronDown, FileText, Info, Landmark, MapPin, MessageCircle, Search, ShieldCheck } from 'lucide-react';
import { matchesOffering, offerContext } from './catalog';
import { Flag, WhatsAppMark, WorkIcon } from './MarketIcons';
import { usePublicCatalog } from './PublicCatalog';
import { useMarket } from './navigation';
import s from './agency.module.css';

const tabs = [
  { id: 'overview', bn: 'পরিচিতি', en: 'Overview', icon: Info },
  { id: 'services', bn: 'সেবার তথ্য', en: 'Services', icon: BriefcaseBusiness },
  { id: 'office', bn: 'অফিস', en: 'Office', icon: MapPin },
  { id: 'licence', bn: 'লাইসেন্সের তথ্য', en: 'Registration', icon: FileText },
];

export default function AgencyProfile({ id, address, registration, legalName, logo }: {
  id: string; address?: string; registration?: string; legalName?: string; logo?: string;
}) {
  const router = useRouter();
  const { lang, t, href, params } = useMarket();
  const { offerings, mode, agencies, countries, works } = usePublicCatalog();
  const agency = agencies.find(item => item.id === id)!;
  const path = '/agencies/' + agency.id;
  const chosenService = params.get('service') || '';
  const service = offerings.find(item => item.id === chosenService);
  const country = params.get('country') ?? service?.country ?? '';
  const work = params.get('work') ?? service?.work ?? '';
  const context = { agency: agency.id, country, work, service: chosenService };
  const agencyOffers = offerings.filter(item => item.agency === id);
  const relevant = agencyOffers.filter(item => matchesOffering(item, context) && (!chosenService || chosenService === item.id));
  const valid = relevant.length > 0 || (!country && !work && !chosenService);
  const requestedTab = params.get('tab') || 'overview';
  const tab = requestedTab === 'license' ? 'licence' : tabs.some(item => item.id === requestedTab) ? requestedTab : 'overview';
  const contact = href('/contact', context);
  const profileTab = (next: string) => href(path, { ...context, tab: next });
  const select = (key: 'country' | 'work', value: string) => {
    router.push(href(path, { ...context, tab, service: undefined, [key]: value }), { scroll: false });
  };
  const clearUrl = href(path, { tab, agency: agency.id });
  const orgType = agency.type === 'travel' ? t('ট্রাভেল প্রতিষ্ঠান', 'Travel organisation') : t('রিক্রুটিং প্রতিষ্ঠান', 'Recruiting organisation');
  const officeText = address || t('অফিসের ঠিকানা প্রকাশের অপেক্ষায়।', 'The office address is awaiting publication.');
  const licenceText = registration ? t('প্রতিষ্ঠানের প্রকাশিত তালিকায় রিক্রুটিং লাইসেন্স নম্বর', 'Recruiting licence number in the agency directory') + ' · ' + registration :
    agency.type === 'travel' ? t('ট্রাভেল নিবন্ধন নম্বর প্রকাশের অপেক্ষায়।', 'Travel registration number awaiting publication.') :
    t('এই প্রতিষ্ঠানের নিজস্ব রিক্রুটিং লাইসেন্স নম্বর প্রকাশের অপেক্ষায়।', 'This organisation’s own recruiting licence number is awaiting publication.');
  const checks = t('যাচাইয়ের উৎস, সর্বশেষ তারিখ ও মেয়াদ এখানে প্রকাশিত হয়নি।', 'The verification record, date and validity period have yet to be published.');
  const previousAgency = params.get('agency');
  if (previousAgency && previousAgency !== agency.id) {
    const previous = agencies.find(item => item.id === previousAgency);
    const retained = { country, work, agency: previousAgency, service: chosenService };
    return <section className={'mk-wrap mk-section ' + s.empty}><Info size={30} />
      <h1>{t('কোন এজেন্সির তথ্য দেখতে চান?', 'Which agency would you like to view?')}</h1>
      <p>{t('লিংকের প্রোফাইল ও নির্বাচিত এজেন্সি ভিন্ন। পছন্দ নিশ্চিত করুন।', 'The linked profile and selected agency differ. Confirm the agency you want to explore.')}</p>
      <Link className="mk-btn" href={previous ? href('/agencies/' + previous.id, retained) : href('/agencies', retained)}>{previous?.name || t('বর্তমান নির্বাচন দেখুন', 'Review current selection')}</Link>
      <Link className="mk-btn secondary" href={href(path, { country, work, agency: agency.id })}>{t('পরিবর্তন করুন', 'Switch to')} · {agency.name}</Link>
    </section>;
  }
  return <>
    <section className={s.hero + ' ' + s.profileHero}>
      <Image className={s.heroPhoto} src={agency.id === 'alislah' ? '/market/office.webp' : '/market/agency-hero.webp'} width={750} height={420} alt="" priority />
      <div className={'mk-wrap ' + s.heroInner}>
        <span className="mk-kicker">{mode === 'demo' ? t('ডিজাইন প্রিভিউ • নমুনা তথ্য', 'Design preview • Sample data') : t('প্রকাশিত সেবার তথ্য', 'Published service information')}</span>
        <nav className={s.crumb} aria-label={t('পৃষ্ঠার অবস্থান', 'Breadcrumb')}><Link href={href('/')}>{t('হোম', 'Home')}</Link><span>/</span><Link href={href('/agencies', { country, work })}>{t('এজেন্সি', 'Agencies')}</Link></nav>
        <div className={s.profileIdentity}>
          <span className={s.largeMark} style={{ color: agency.color }}>{logo ? <Image src={logo} alt="" width={120} height={120} sizes="110px" /> : agency.initial}</span>
          <div><p>{t('প্রতিষ্ঠানের পরিচিতি', 'Agency profile')}</p><h1>{agency.name}</h1></div>
        </div>
        <small className={s.imageCaption}>{t('প্রতীকী ছবি', 'Illustrative image')}</small>
      </div>
    </section>
    <div className={'mk-wrap ' + s.profile}>
      <nav className={'mk-card ' + s.profileTabs} aria-label={t('প্রোফাইলের বিভাগ', 'Profile sections')}>
        {tabs.map(item => <Link key={item.id} href={profileTab(item.id)} scroll={false} aria-current={tab === item.id ? 'page' : undefined}><item.icon size={20} />{item.id === 'licence' && agency.type === 'travel' ? t('নিবন্ধনের তথ্য', 'Registration') : item[lang]}</Link>)}
      </nav>
      <div className={s.profileColumns}>
        <div className={s.profileContent}>
          {tab === 'overview' && <section><h2>{t('এজেন্সি সম্পর্কে', 'About the agency')}</h2>
            <p><strong>{agency.name}</strong>{t(' সম্পর্কে জানতে এখানে প্রতিষ্ঠান, অফিস ও নিবন্ধনের তথ্য দেখুন। নিচের সেবাগুলো দেশ ও কাজ অনুযায়ী সাজানো হয়েছে।', ' has a directory profile with organisation, office and registration details. Browse its services by destination and work category below.')}</p>
          </section>}
          {(tab === 'services' || tab === 'overview') && <section>
            <h2>{mode === 'demo' ? t('সেবার উদাহরণ', 'Example services') : t('কাজ ও সেবার তথ্য', 'Work and service information')}</h2>
            <p className={s.subtle}>{mode === 'demo' ? t('সেবার উদাহরণ • সক্রিয় নিয়োগ নয়', 'Example service • Not an active vacancy') : t('বর্তমান প্রাপ্যতা জেনে নিন।', 'Confirm current availability.')}</p>
            {relevant.length > 0 ? <div className={s.offerGrid}>
              {relevant.map(item => {
                const destination = countries.find(entry => entry.id === item.country)!;
                return <Link className={'mk-card ' + s.offerCard} key={item.id} href={href('/jobs/' + item.id, offerContext(item,id))}>
                  <Image width={320} height={185} src={item.image} alt="" />
                  <div><span className={s.offerDestination}><Flag country={destination.id} width={24} />{destination[lang]}<ArrowRight size={17} /></span><strong><WorkIcon work={item.work} size={17} />{item[lang]}</strong></div>
                </Link>;
              })}
            </div> : <div className={s.empty}><Info /><p>{t('এই এজেন্সির সঙ্গে নির্বাচিত দেশ ও কাজের কোনো সেবা মেলেনি।', 'No service for this agency matches the selection.')}</p><Link className="mk-btn secondary" href={clearUrl} scroll={false}>{t('এই এজেন্সির সব সেবা দেখুন', 'Show all services for this agency')}</Link></div>}
          </section>}
          {tab === 'overview' && <>
            <div className={'mk-card ' + s.officeCard}><div className={s.officeGraphic} aria-hidden="true"><Building2 size={65} /><MapPin size={28} /></div><div><h3><MapPin size={22} />{t('অফিসের তথ্য', 'Office details')}</h3><p>{t('ঠিকানা ও অফিসে যাওয়ার আগে কী জেনে নেবেন দেখুন।', 'Find the office address and information for your visit.')}</p><Link href={profileTab('office')} className="mk-btn secondary" scroll={false}>{t('বিস্তারিত দেখুন', 'View details')}<ArrowRight size={16} /></Link></div></div>
            <div className={s.accordions}>
              {[
                [FileText, agency.type === 'travel' ? t('নিবন্ধনের নথি', 'Registration details') : t('লাইসেন্সের নথি', 'Licence details'), licenceText],
                [Search, t('যাচাইয়ের উৎস', 'Verification record'), checks],
                [Landmark, t('প্রতিষ্ঠানের তথ্য', 'Organisation details'), (legalName || agency.name) + ' · ' + orgType],
              ].map(([Icon, label, content]) => {
                const Symbol = Icon as typeof FileText;
                return <details key={String(label)}><summary><Symbol size={19} />{String(label)}<ChevronDown size={17} /></summary><p>{String(content)}</p></details>;
              })}
            </div>
          </>}
          {tab === 'office' && <section className={'mk-card ' + s.infoPage}>
            <span className={s.infoIcon}><MapPin /></span><h2>{t('অফিসের তথ্য', 'Office information')}</h2><p className={s.subtle}>{t('প্রকাশিত অফিসের ঠিকানা', 'Directory office address')}</p><address>{officeText}</address>
            {address && <p className={s.source}>{agency.id === 'alislah' ? t('উৎস · AL ISLAH-এর প্রকাশিত অফিসের ঠিকানা', 'Source · AL ISLAH public office listing') : t('উৎস · PROBASH LINK-এর এজেন্সি ডিরেক্টরি', 'Source · PROBASH LINK agency directory')}</p>}
            <p>{t('অফিসে যাওয়ার আগে বর্তমান ঠিকানা, সময় ও যোগাযোগের ব্যবস্থা কেন্দ্রীয় WhatsApp-এ জেনে নিন।', 'Before visiting, confirm the current address, opening hours and contact arrangements through central WhatsApp.')}</p>
          </section>}
          {tab === 'licence' && <section className={'mk-card ' + s.infoPage}>
            <span className={s.infoIcon}><ShieldCheck /></span><h2>{t('লাইসেন্স ও নিবন্ধন', 'Licence and registration')}</h2><p>{legalName || agency.name}</p><dl className={s.facts}>
              <div><dt>{t('প্রতিষ্ঠানের ধরন', 'Directory category')}</dt><dd>{orgType}</dd></div>
              <div><dt>{t('প্রকাশিত নথির তথ্য', 'Directory registration details')}</dt><dd>{licenceText}</dd></div>
              <div><dt>{t('যাচাইয়ের তথ্য', 'Verification details')}</dt><dd>{checks}</dd></div>
            </dl><p className={s.subtle}>{t('কোনো নির্দিষ্ট কাজের বর্তমান প্রাপ্যতা ও অনুমোদন আলাদাভাবে যাচাই করুন।', 'Confirm the availability and authorisation of a specific opportunity separately.')}</p>
          </section>}
        </div>
        <aside className={s.aside}>
          <section className={'mk-card ' + s.contactCard}><div className={s.contactTitle}><span><WhatsAppMark size={32} /></span><h2>{t('এই এজেন্সির সঙ্গে কথা বলুন', 'Discuss this agency')}</h2></div>
            <p className={s.subtle}>{t('নির্বাচিত এজেন্সি', 'Selected agency')}</p><div className={s.selectedAgency}><span className={s.monogram} style={{ color: agency.color }}>{logo ? <Image src={logo} alt="" width={56} height={56} sizes="44px" /> : agency.initial}</span><strong>{agency.name}</strong></div>
            <label>{t('দেশ নির্বাচন করুন', 'Destination')}<select value={country} onChange={e => select('country', e.target.value)}>
              <option value="">{t('দেশ নির্বাচন করুন', 'Choose a country')}</option>{countries.filter(item => agencyOffers.some(row => row.country === item.id) || country === item.id).map(item => <option key={item.id} value={item.id}>{item[lang]}</option>)}
              {country && !countries.some(item => item.id === country) && <option value={country}>{t('অজানা দেশ', 'Unknown country')}</option>}
            </select></label>
            <label>{t('কাজের ধরন', 'Work category')}<select value={work} onChange={e => select('work', e.target.value)}>
              <option value="">{t('কাজের ধরন নির্বাচন করুন', 'Choose a work category')}</option>{works.filter(item => agencyOffers.some(row => row.work === item.id) || work === item.id).map(item => <option key={item.id} value={item.id}>{item[lang]}</option>)}
              {work && !works.some(item => item.id === work) && <option value={work}>{t('অজানা কাজ', 'Unknown work')}</option>}
            </select></label>
            {valid ? <Link className="mk-btn" href={contact}><WhatsAppMark size={22} />{t('WhatsApp-এ আলোচনা করুন', 'Discuss on WhatsApp')}</Link> :
              <div className={s.mismatch} role="status">{t('এই নির্বাচনে কোনো সেবা মেলেনি। দেশ বা কাজ পরিবর্তন করুন।', 'No service matches this selection. Please change the destination or work category.')} <Link href={clearUrl}>{t('নির্বাচন মুছুন', 'Clear selection')}</Link></div>}
            <small>{t('PROBASH LINK-এর কেন্দ্রীয় নম্বরে, এই এজেন্সির প্রসঙ্গে।', 'Via central PROBASH LINK WhatsApp, in the context of this agency.')}</small>
          </section>
          <section className={'mk-card ' + s.question}><MessageCircle /><div><h3>{t('প্রশ্ন আছে?', 'Have a question?')}</h3><Link href={href('/help')}>{t('সহায়তা দেখুন', 'Visit the help centre')} <ArrowRight size={15} /></Link></div></section>
        </aside>
      </div>
      <nav className={s.steps} aria-label={t('পরবর্তী ধাপ', 'Next steps')}>
        <strong>{t('পরবর্তী ধাপ কী?', 'What comes next?')}</strong>
        <Link href={profileTab('services')} scroll={false}><Search /><span>{t('সেবার তথ্য দেখুন', 'Explore services')}</span></Link>
        <Link href={href('/how-it-works')}><Landmark /><span>{t('প্রক্রিয়া সম্পর্কে জানুন', 'Understand the process')}</span></Link>
        <Link href={href('/help')}><Info /><span>{t('সহায়তা নিন', 'Get support')}</span></Link>
      </nav>
      {valid && <div className={s.mobileContact}><Link className="mk-btn" href={contact}><WhatsAppMark size={22} />{t('WhatsApp-এ আলোচনা করুন', 'Discuss on WhatsApp')}</Link></div>}
    </div>
  </>;
}
