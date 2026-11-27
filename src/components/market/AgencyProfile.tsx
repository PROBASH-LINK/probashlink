'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { CSSProperties } from 'react';
import { Check, ChevronDown, ChevronRight, FileText, House, Info, Landmark, Search } from 'lucide-react';
import { matchesOffering, offerContext, type Agency } from './catalog';
import { Flag, WhatsAppMark } from './MarketIcons';
import { useMarketContact } from './MarketContactContext';
import { usePublicCatalog } from './PublicCatalog';
import { useMarket } from './navigation';
import { jobArtwork } from './visual-assets';
import s from './agency.module.css';

const tabs = [
  { id: 'overview', bn: 'পরিচিতি', en: 'Overview' },
  { id: 'services', bn: 'সেবার তথ্য', en: 'Services' },
  { id: 'office', bn: 'অফিস', en: 'Office' },
  { id: 'licence', bn: 'লাইসেন্সের তথ্য', en: 'Registration' },
];

// The agency's own logo on a white square when one is published, otherwise its monogram.
function AgencyMark({ agency, logo, large = false }: { agency: Agency; logo?: string; large?: boolean }) {
  if (logo) return <span className={large ? s.logoLarge : s.logo}><Image src={logo} alt="" width={large ? 60 : 36} height={large ? 60 : 36} /></span>;
  return <span className={'pl-monogram' + (large ? ' pl-monogram--lg' : '')} style={{ '--agency': agency.color } as CSSProperties} aria-hidden="true">{agency.initial}</span>;
}

export default function AgencyProfile({ id, address, registration, legalName, logo }: {
  id: string; address?: string; registration?: string; legalName?: string; logo?: string;
}) {
  const router = useRouter();
  const { lang, t, href, params } = useMarket();
  const { offerings, mode, agencies, countries, works } = usePublicCatalog();
  const contactDetails = useMarketContact();
  const agency = agencies.find(item => item.id === id)!;
  const path = '/agencies/' + agency.id;
  const chosenService = params.get('service') || '';
  const service = offerings.find(item => item.id === chosenService);
  const country = params.get('country') ?? service?.country ?? '';
  const work = params.get('work') ?? service?.work ?? '';
  const type = params.get('type') || undefined;
  const context = { type, agency: agency.id, country, work, service: chosenService };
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
  const clearUrl = href(path, { tab, type, agency: agency.id });
  const showAll = t('এই এজেন্সির সব সেবা দেখুন', 'Show all services for this agency');
  // A destination, work or service filter that hides some of this agency's services. Without a
  // contact there are no selects, so the services section offers its own way back to all of them.
  const narrowed = relevant.length > 0 && relevant.length < agencyOffers.length;
  const orgType = agency.type === 'travel' ? t('ট্রাভেল প্রতিষ্ঠান', 'Travel organisation') : t('রিক্রুটিং প্রতিষ্ঠান', 'Recruiting organisation');
  const officeText = address || t('অফিসের ঠিকানা প্রকাশের অপেক্ষায়।', 'The office address is awaiting publication.');
  const licenceText = registration ? t('প্রতিষ্ঠানের প্রকাশিত তালিকায় রিক্রুটিং লাইসেন্স নম্বর', 'Recruiting licence number in the agency directory') + ': ' + registration :
    agency.type === 'travel' ? t('ট্রাভেল নিবন্ধন নম্বর প্রকাশের অপেক্ষায়।', 'Travel registration number awaiting publication.') :
    t('এই প্রতিষ্ঠানের নিজস্ব রিক্রুটিং লাইসেন্স নম্বর প্রকাশের অপেক্ষায়।', 'This organisation’s own recruiting licence number is awaiting publication.');
  const checks = t('যাচাইয়ের উৎস, সর্বশেষ তারিখ ও মেয়াদ এখানে প্রকাশিত হয়নি।', 'The verification record, date and validity period have yet to be published.');
  const previousAgency = params.get('agency');
  if (previousAgency && previousAgency !== agency.id) {
    const previous = agencies.find(item => item.id === previousAgency);
    const retained = { country, work, agency: previousAgency, service: chosenService };
    return <section className="mk-wrap pl-section">
      <div className="pl-empty">
        <Info aria-hidden="true" />
        <h1>{t('কোন এজেন্সির তথ্য দেখতে চান?', 'Which agency would you like to view?')}</h1>
        <p>{t('লিংকের প্রোফাইল ও নির্বাচিত এজেন্সি ভিন্ন। পছন্দ নিশ্চিত করুন।', 'The linked profile and selected agency differ. Confirm the agency you want to explore.')}</p>
        <div className={s.choice}>
          <Link className="pl-btn pl-btn--primary" href={previous ? href('/agencies/' + previous.id, retained) : href('/agencies', retained)}>{previous?.name || t('বর্তমান নির্বাচন দেখুন', 'Review current selection')}</Link>
          <Link className="pl-btn pl-btn--secondary" href={href(path, { country, work, agency: agency.id })}>{t('পরিবর্তন করুন', 'Switch to')}: {agency.name}</Link>
        </div>
      </div>
    </section>;
  }
  const details = [
    { icon: FileText, label: agency.type === 'travel' ? t('নিবন্ধনের নথি', 'Registration details') : t('লাইসেন্সের নথি', 'Licence details'), text: licenceText },
    { icon: Search, label: t('যাচাইয়ের উৎস', 'Verification record'), text: checks },
    { icon: Landmark, label: t('প্রতিষ্ঠানের তথ্য', 'Organisation details'), text: (legalName || agency.name) + ' (' + orgType + ')' },
  ];
  const discuss = t('WhatsApp-এ আলোচনা করুন', 'Discuss on WhatsApp');
  return <>
    <section className="pl-pagehead" data-variant="profile">
      <div className={'mk-wrap pl-pagehead__inner ' + s.head}>
        <nav className="pl-crumbs" aria-label={t('পৃষ্ঠার অবস্থান', 'Breadcrumb')}>
          <Link href={href('/')}><House aria-hidden="true" />{t('হোম', 'Home')}</Link>
          <ChevronRight aria-hidden="true" />
          <Link href={href('/agencies', { country, work })}>{t('এজেন্সি', 'Agencies')}</Link>
          <ChevronRight aria-hidden="true" />
          <span aria-current="page">{agency.name}</span>
        </nav>
        {mode === 'demo' && <span className="pl-badge"><Info size={16} aria-hidden="true" />{t('নমুনা তথ্য', 'Sample information')}</span>}
        <span className={s.mark}><AgencyMark agency={agency} logo={logo} large /></span>
        <div className={s.identity}>
          <h1>{agency.name}</h1>
          <p>{orgType}</p>
        </div>
      </div>
    </section>
    <div className={'mk-wrap ' + s.profile}>
      <div className="pl-split">
        <div className={s.profileMain}>
          <nav className="pl-tabs" aria-label={t('প্রোফাইলের বিভাগ', 'Profile sections')}>
            {tabs.map(item => <Link key={item.id} href={profileTab(item.id)} scroll={false} aria-current={tab === item.id ? 'page' : undefined}>{item.id === 'licence' && agency.type === 'travel' ? t('নিবন্ধনের তথ্য', 'Registration') : item[lang]}</Link>)}
          </nav>
          {tab === 'overview' && <section className={s.block} aria-labelledby="agency-about">
            <h2 className="pl-h2" id="agency-about">{t('এজেন্সি সম্পর্কে', 'About the agency')}</h2>
            <p><strong>{agency.name}</strong>{t(' সম্পর্কে জানতে এখানে প্রতিষ্ঠান, অফিস ও নিবন্ধনের তথ্য দেখুন। নিচের সেবাগুলো দেশ ও কাজ অনুযায়ী সাজানো হয়েছে।', ' has a directory profile with organisation, office and registration details. Browse its services by destination and work category below.')}</p>
          </section>}
          {(tab === 'services' || tab === 'overview') && <section className={s.block} aria-labelledby="agency-services">
            <h2 className="pl-h2" id="agency-services">{mode === 'demo' ? t('সেবার উদাহরণ', 'Example services') : t('কাজ ও সেবার তথ্য', 'Work and service information')}</h2>
            <p className="pl-note"><Info aria-hidden="true" />{mode === 'demo' ? t('সেবার উদাহরণ। এটি সক্রিয় নিয়োগ নয়।', 'Service example. This is not an active vacancy.') : t('বর্তমান প্রাপ্যতা জেনে নিন।', 'Confirm current availability.')}</p>
            {narrowed && <Link className={'pl-link ' + s.allServices} href={clearUrl} scroll={false}>{showAll}</Link>}
            {relevant.length > 0 ? <ul className="pl-rows">
              {relevant.map(item => {
                const destination = countries.find(entry => entry.id === item.country);
                return <li className="pl-row" key={item.id}>
                  <span className="pl-row__img"><Image src={jobArtwork(item.work, item.image)} alt="" fill sizes="64px" /></span>
                  <div className="pl-row__main">
                    <h3 className="pl-row__title"><Link href={href('/jobs/' + item.id, offerContext(item, id))}>{item[lang]}</Link></h3>
                    {destination && <p className="pl-row__meta"><span><Flag country={destination.id} width={24} />{destination[lang]}</span></p>}
                  </div>
                  <ChevronRight size={20} aria-hidden="true" />
                </li>;
              })}
            </ul> : agencyOffers.length > 0 ? <div className="pl-empty" role="status">
              <Info aria-hidden="true" />
              <p>{t('এই এজেন্সির সঙ্গে নির্বাচিত দেশ ও কাজের কোনো সেবা মেলেনি।', 'No service for this agency matches the selection.')}</p>
              <Link className="pl-btn pl-btn--secondary" href={clearUrl} scroll={false}>{showAll}</Link>
            </div> : <div className="pl-empty" role="status">
              <Info aria-hidden="true" />
              <p>{t('এই এজেন্সির সেবার তথ্য এখনো প্রকাশিত হয়নি।', 'No service information has been published for this agency yet.')}</p>
            </div>}
          </section>}
          {tab === 'overview' && <section className={s.block} aria-labelledby="agency-checks">
            <h2 className="pl-h2" id="agency-checks">{t('যাচাইয়ের তথ্য', 'Verification details')}</h2>
            <div className="pl-faq">
              {details.map(item => <details key={item.label}>
                <summary><item.icon aria-hidden="true" />{item.label}<ChevronDown aria-hidden="true" /></summary>
                <p>{item.text}</p>
              </details>)}
            </div>
          </section>}
          {tab === 'office' && <section className={s.block} aria-labelledby="agency-office">
            <h2 className="pl-h2" id="agency-office">{t('অফিসের তথ্য', 'Office information')}</h2>
            <dl className={'pl-dl ' + s.facts}>
              <div><dt>{t('প্রকাশিত অফিসের ঠিকানা', 'Directory office address')}</dt><dd><address className={s.address}>{officeText}</address></dd></div>
              {address && <div><dt>{t('উৎস', 'Source')}</dt><dd>{agency.id === 'alislah' ? t('AL ISLAH-এর প্রকাশিত অফিসের ঠিকানা', 'AL ISLAH public office listing') : t('PROBASH LINK-এর এজেন্সি ডিরেক্টরি', 'PROBASH LINK agency directory')}</dd></div>}
            </dl>
            <p className="pl-note"><Info aria-hidden="true" />{t('অফিসে যাওয়ার আগে ঠিকানা ও সময় নিশ্চিত হয়ে নিন।', 'Confirm the address and opening hours before you visit.')}</p>
          </section>}
          {tab === 'licence' && <section className={s.block} aria-labelledby="agency-licence">
            <h2 className="pl-h2" id="agency-licence">{t('লাইসেন্স ও নিবন্ধন', 'Licence and registration')}</h2>
            <dl className={'pl-dl ' + s.facts}>
              <div><dt>{t('প্রতিষ্ঠানের নাম', 'Organisation name')}</dt><dd>{legalName || agency.name}</dd></div>
              <div><dt>{t('প্রতিষ্ঠানের ধরন', 'Directory category')}</dt><dd>{orgType}</dd></div>
              <div><dt>{t('প্রকাশিত নথির তথ্য', 'Directory registration details')}</dt><dd>{licenceText}</dd></div>
              <div><dt>{t('যাচাইয়ের তথ্য', 'Verification details')}</dt><dd>{checks}</dd></div>
            </dl>
            <p className="pl-note"><Info aria-hidden="true" />{t('কোনো নির্দিষ্ট কাজের বর্তমান প্রাপ্যতা ও অনুমোদন আলাদাভাবে যাচাই করুন।', 'Confirm the availability and authorisation of a specific opportunity separately.')}</p>
          </section>}
        </div>
        <aside className={s.aside}>
          {contactDetails ? <section className={'pl-card ' + s.card} aria-labelledby="agency-contact">
            <h2 className="pl-h3" id="agency-contact">{t('এই এজেন্সির সঙ্গে কথা বলুন', 'Discuss this agency')}</h2>
            <div className={s.selected}>
              <AgencyMark agency={agency} logo={logo} />
              <span><small>{t('নির্বাচিত এজেন্সি', 'Selected agency')}</small><strong>{agency.name}</strong></span>
            </div>
            <label className="pl-field">
              <span>{t('দেশ নির্বাচন করুন', 'Destination')}</span>
              <span className="pl-select">
                <select value={country} onChange={e => select('country', e.target.value)}>
                  <option value="">{t('দেশ নির্বাচন করুন', 'Choose a country')}</option>
                  {countries.filter(item => agencyOffers.some(row => row.country === item.id) || country === item.id).map(item => <option key={item.id} value={item.id}>{item[lang]}</option>)}
                  {country && !countries.some(item => item.id === country) && <option value={country}>{t('অজানা দেশ', 'Unknown country')}</option>}
                </select>
                <ChevronDown aria-hidden="true" />
              </span>
            </label>
            <label className="pl-field">
              <span>{t('কাজের ধরন', 'Work category')}</span>
              <span className="pl-select">
                <select value={work} onChange={e => select('work', e.target.value)}>
                  <option value="">{t('কাজের ধরন নির্বাচন করুন', 'Choose a work category')}</option>
                  {works.filter(item => agencyOffers.some(row => row.work === item.id) || work === item.id).map(item => <option key={item.id} value={item.id}>{item[lang]}</option>)}
                  {work && !works.some(item => item.id === work) && <option value={work}>{t('অজানা কাজ', 'Unknown work')}</option>}
                </select>
                <ChevronDown aria-hidden="true" />
              </span>
            </label>
            {valid ? <div className={s.contactAction}><Link className="pl-btn pl-btn--primary pl-btn--block" href={contact}><WhatsAppMark size={20} />{discuss}</Link></div> :
              <div className={s.mismatch} role="status">
                <p className="pl-note"><Info aria-hidden="true" />{t('এই নির্বাচনে কোনো সেবা মেলেনি। দেশ বা কাজ পরিবর্তন করুন।', 'No service matches this selection. Please change the destination or work category.')}</p>
                <Link className="pl-link" href={clearUrl}>{t('নির্বাচন মুছুন', 'Clear selection')}</Link>
              </div>}
            <p className="pl-note">{t('PROBASH LINK-এর কেন্দ্রীয় নম্বরে, এই এজেন্সির প্রসঙ্গে।', 'Via central PROBASH LINK WhatsApp, in the context of this agency.')}</p>
          </section> : <section className={'pl-card ' + s.card} aria-labelledby="agency-before">
            <h2 className="pl-h3" id="agency-before">{t('যোগাযোগের আগে যাচাই করুন', 'Before you contact this agency')}</h2>
            <ul className="pl-checklist">
              <li><Check aria-hidden="true" /><span>{t('এজেন্সির লাইসেন্স নম্বর ও অফিসের ঠিকানা', "The agency's licence number and office address")}</span></li>
              <li><Check aria-hidden="true" /><span>{t('খরচ ও শর্ত, লিখিতভাবে', 'Costs and terms, in writing')}</span></li>
              <li><Check aria-hidden="true" /><span>{t('কোন কোন কাগজপত্র লাগবে', 'Which documents you will need')}</span></li>
            </ul>
            <Link className="pl-link" href={href('/help')}>{t('সাধারণ প্রশ্ন দেখুন', 'Read common questions')}</Link>
          </section>}
          <Link className="pl-link" href={href("/how-it-works",context)}>{t("আবেদনের নির্দেশনা","Application guidance")}</Link>
        </aside>
      </div>
      {contactDetails && valid && <div className={s.mobileContact}><Link className="pl-btn pl-btn--primary pl-btn--block" href={contact}><WhatsAppMark size={20} />{discuss}</Link></div>}
    </div>
  </>;
}
