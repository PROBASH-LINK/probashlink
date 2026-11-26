'use client';

import type { CSSProperties } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { BriefcaseBusiness, Building2, Check, ChevronDown, ChevronRight, Globe2, Info, Search, Stethoscope } from 'lucide-react';
import { usePublicCatalog } from './PublicCatalog';
import { useMarket, useMarketReady } from './navigation';
import { Flag, WhatsAppMark } from './MarketIcons';
import s from './home.module.css';
import CinematicHero from './CinematicHero';
import { offerContext } from './catalog';
import { useMarketContact } from './MarketContactContext';
import { destinationArtwork, jobArtwork } from './visual-assets';

const fields = ['country', 'work', 'agency'] as const;
type Field = typeof fields[number];

/** The brand's globe and orbit for the search dock (design spec §5.3). Decorative; the dock wraps it in aria-hidden. */
function OrbitArt() {
  return <>
    <svg className={s.dockGlobe} viewBox="0 0 320 240" focusable="false">
      <defs>
        <radialGradient id="plDockGlow" cx="146" cy="130" r="129" gradientUnits="userSpaceOnUse"><stop offset="0" stopColor="#43D3EC" stopOpacity=".3"/><stop offset=".55" stopColor="#43D3EC" stopOpacity=".08"/><stop offset="1" stopColor="#43D3EC" stopOpacity="0"/></radialGradient>
        <pattern id="plDockDots" width="7" height="7" patternUnits="userSpaceOnUse"><circle cx="3.5" cy="3.5" r="1.05" fill="#A6BED1"/></pattern>
        <radialGradient id="plDockLit" cx="176.1" cy="91.3" r="137.6" gradientUnits="userSpaceOnUse"><stop offset="0" stopColor="#fff"/><stop offset=".55" stopColor="#fff" stopOpacity=".35"/><stop offset="1" stopColor="#fff" stopOpacity="0"/></radialGradient>
        <mask id="plDockMask"><circle cx="146" cy="130" r="84" fill="url(#plDockLit)"/></mask>
      </defs>
      <circle cx="146" cy="130" r="129" fill="url(#plDockGlow)"/>
      <rect className={s.dockDots} x="60" y="44" width="172" height="172" fill="url(#plDockDots)" mask="url(#plDockMask)" opacity=".6"/>
      <g fill="none" stroke="#A6BED1" transform="rotate(-16 146 130)">
        <circle cx="146" cy="130" r="86" strokeWidth="1.6" strokeOpacity=".85"/>
        <g strokeWidth="1.15" strokeOpacity=".5"><ellipse cx="146" cy="130" rx="57.6" ry="86"/><ellipse cx="146" cy="130" rx="27.5" ry="86"/><ellipse cx="146" cy="130" rx="86" ry="16.3"/></g>
        <g strokeWidth="1" strokeOpacity=".4"><ellipse cx="146" cy="87" rx="74" ry="13.8"/><ellipse cx="146" cy="173" rx="74" ry="13.8"/></g>
      </g>
    </svg>
    <svg className={s.dockOrbit} viewBox="0 0 320 240" focusable="false">
      <defs><linearGradient id="plDockOrbit" gradientUnits="userSpaceOnUse" x1="25.6" y1="197" x2="275.2" y2="100.9"><stop offset="0" stopColor="#0B6DD1" stopOpacity="0"/><stop offset=".28" stopColor="#00C8E8"/><stop offset="1" stopColor="#43D3EC"/></linearGradient></defs>
      <path fill="url(#plDockOrbit)" d="M25.4 196.9L24 200.1L22.9 203.2L22.4 206.3L22.3 209.4L22.9 212.5L24 215.5L25.8 218.3L28.2 220.8L31.1 223L34.4 224.9L38.2 226.3L42.3 227.5L46.8 228.2L51.6 228.7L56.7 228.8L62.1 228.6L67.8 228L73.7 227.1L79.8 226L86.1 224.5L92.7 222.8L99.4 220.8L106.2 218.6L113.2 216.1L120.2 213.3L127.4 210.4L134.6 207.2L141.8 203.8L149 200.2L156.2 196.5L163.4 192.6L170.5 188.5L177.5 184.4L184.5 180.1L191.3 175.8L197.9 171.3L204.3 166.9L210.6 162.3L216.7 157.8L222.5 153.2L228.1 148.7L233.4 144.2L238.4 139.7L243.1 135.3L258.9 120L255.5 116.4L239.6 131.7L235 136L230 140.3L224.7 144.6L219.1 148.9L213.3 153.2L207.1 157.4L200.8 161.6L194.2 165.6L187.5 169.6L180.6 173.5L173.5 177.3L166.4 180.9L159.2 184.5L152 187.8L144.7 191L137.5 194.1L130.2 196.9L123.1 199.6L116 202.1L109.1 204.4L102.3 206.5L95.7 208.4L89.3 210.1L83.1 211.6L77.1 212.8L71.4 213.8L66.1 214.6L61 215.2L56.2 215.6L51.8 215.9L47.8 215.9L44.2 215.7L40.9 215.4L38 214.9L35.5 214.2L33.3 213.4L31.4 212.5L29.8 211.4L28.3 209.9L27.1 208.2L26.2 206L25.6 203.4L25.5 200.4L25.7 197Z"/>
      <polygon className={s.orbitHead} points="275.2 100.9 263 128.6 260.8 114.8 247.1 112" fill="#43D3EC"/>
    </svg>
  </>;
}

/** The single search form. Routing is inferred from the choices; one choice is enough. */
function OrbitDock() {
  const { agencies, countries, works } = usePublicCatalog();
  const ready = useMarketReady();
  const { t, params, href, lang } = useMarket();
  const router = useRouter();
  const choices: Record<Field, string> = { country: params.get('country') || '', work: params.get('work') || '', agency: params.get('agency') || '' };
  const options: Record<Field, { id: string; name: string }[]> = {
    country: countries.map(c => ({ id: c.id, name: t(c.bn, c.en) })),
    work: works.map(w => ({ id: w.id, name: t(w.bn, w.en) })),
    agency: agencies.map(a => ({ id: a.id, name: a.name })),
  };
  const labels: Record<Field, string> = { country: t('গন্তব্য দেশ', 'Destination country'), work: t('কাজের ধরন', 'Type of work'), agency: t('এজেন্সি (ঐচ্ছিক)', 'Agency (optional)') };
  const placeholders: Record<Field, string> = { country: t('দেশ বেছে নিন', 'Choose a country'), work: t('যেকোনো কাজ', 'Any work'), agency: t('যেকোনো এজেন্সি', 'Any agency') };
  const chosen = countries.find(c => c.id === choices.country);
  function revise(key: Field, value: string) {
    const url = new URL(window.location.href);
    if (value) url.searchParams.set(key, value);
    else url.searchParams.delete(key);
    window.history.replaceState(null, '', url.pathname + url.search);
  }
  function search() {
    const current = new URLSearchParams(window.location.search);
    const country = current.get('country') || undefined;
    const work = current.get('work') || undefined;
    const agency = current.get('agency') || undefined;
    let path = '/jobs';
    if (agency && !country && !work) path = '/agencies/' + encodeURIComponent(agency);
    else if (country && !work && !agency) path = '/countries/' + encodeURIComponent(country);
    router.push(href(path, { country, work, agency }));
  }
  return <section id="home-search" aria-labelledby="home-search-title" className={'mk-wrap ' + s.dock} data-destination={chosen ? chosen.id : undefined}>
    <div className={s.dockMain}>
      <div className={s.dockHead}>
        <h2 id="home-search-title" className={s.dockTitle}>{t('আপনার খোঁজ শুরু করুন', 'Start your search')}</h2>
        <p className={s.dockHint}>{t('যেকোনো একটি বেছে নিলেও চলবে।', 'One choice is enough to start.')}</p>
      </div>
      <form className={s.dockForm} action="/jobs" method="get" onSubmit={e => { e.preventDefault(); search(); }}>
        {lang === 'en' && <input type="hidden" name="lang" value="en"/>}
        {fields.map(key => <label key={key} className="pl-field"><span>{labels[key]}</span>
          <div className="pl-select"><select disabled={!ready} name={key} value={choices[key]} onChange={e => revise(key, e.target.value)}>
            <option value="">{placeholders[key]}</option>
            {choices[key] && !options[key].some(item => item.id === choices[key]) && <option value={choices[key]}>{t('অজানা নির্বাচন', 'Unknown selection')}</option>}
            {options[key].map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select><ChevronDown aria-hidden="true"/></div>
        </label>)}
        <button className={'pl-btn pl-btn--primary ' + s.dockSubmit} type="submit" disabled={!ready}><Search aria-hidden="true"/>{t('তথ্য খুঁজুন', 'Find information')}</button>
      </form>
    </div>
    <div className={s.dockArt} aria-hidden="true">
      <OrbitArt/>
      {chosen && <p className={s.journey} key={chosen.id}><span>{t('বাংলাদেশ থেকে', 'From Bangladesh')}</span><strong><Flag country={chosen.id} width={24}/>{t(chosen.bn, chosen.en)}</strong></p>}
    </div>
  </section>;
}

/** medicalBooking comes from the server (src/app/page.tsx): true only where the Medical customer portal is open. */
export default function MarketHome({ medicalBooking = false }: { medicalBooking?: boolean }) {
  const contact = useMarketContact();
  const { agencies, mode, countries, works, offerings } = usePublicCatalog();
  const { t, href, params, lang } = useMarket();
  const context = { country: params.get('country') || undefined, work: params.get('work') || undefined, agency: params.get('agency') || undefined };

  // Catalogue information only; a listing is never an assertion of an active vacancy.
  const listed = offerings.filter(offer => countries.some(c => c.id === offer.country) && works.some(w => w.id === offer.work)
    && (offer.opportunityType === 'information' || agencies.some(a => a.id === offer.agency)));
  const topics = new Set<string>();
  const unique = listed.filter(offer => {
    if (offer.opportunityType !== 'information') return true;
    const topic = offer.serviceId ?? offer.id;
    if (topics.has(topic)) return false;
    topics.add(topic);
    return true;
  });
  // Each type of work appears once before any repeats; four rows at most.
  const byWork = new Map<string, typeof unique>();
  for (const offer of unique) {
    const group = byWork.get(offer.work);
    if (group) group.push(offer);
    else byWork.set(offer.work, [offer]);
  }
  const groups = [...byWork.values()];
  const featured: typeof unique = [];
  for (let round = 0; featured.length < 4 && groups.some(group => round < group.length); round++) {
    for (const group of groups) if (round < group.length && featured.length < 4) featured.push(group[round]);
  }
  const featuredRows = featured.flatMap(offer => {
    const country = countries.find(c => c.id === offer.country);
    return country ? [{ offer, country, agency: agencies.find(a => a.id === offer.agency) }] : [];
  });

  function countryStatus(id: string) {
    const names: string[] = [];
    for (const offer of listed) {
      const work = offer.country === id ? works.find(w => w.id === offer.work) : undefined;
      const name = work ? t(work.bn, work.en) : '';
      if (name && !names.includes(name)) names.push(name);
      if (names.length === 3) break;
    }
    // Owner (26 Nov 2026): destinations without published information show their name only.
    return names.join(', ');
  }
  // Owner priority order is kept: the first destination leads as a photo card when artwork exists, the rest follow as flag rows.
  const [leadCountry, ...restCountries] = countries;
  const leadPhoto = leadCountry && destinationArtwork(leadCountry.id, '') !== '' ? leadCountry : undefined;
  const flagCountries = leadPhoto ? restCountries : countries;

  const steps = [
    { title: t('দেশ ও কাজ খুঁজুন', 'Explore countries and work'), body: t('দেশ, কাজের ধরন বা এজেন্সি দিয়ে তথ্য খুঁজুন।', 'Browse by country, type of work or agency.') },
    { title: t('তথ্য মিলিয়ে নিন', 'Compare the details'), body: t('তালিকার তথ্য আর এজেন্সির নিজস্ব প্রোফাইল পাশাপাশি পড়ুন।', 'Read the listing next to the agency’s own profile.') },
    { title: t('যাচাই করে এগিয়ে যান', 'Check before you commit'), body: t('আবেদন বা টাকা দেওয়ার আগে নিজে যাচাই করুন।', 'Check for yourself before you apply or pay anything.') },
  ];
  const numerals = [t('১', '1'), t('২', '2'), t('৩', '3')];
  // The Medical portal's own three "How to apply" step titles (src/app/medical/customer/Landing.tsx).
  const medicalSteps = [t('আপনার তথ্য দিন', 'Enter your details'), t('সেবা বেছে নিন', 'Choose a service'), t('দেখে নিশ্চিত করুন', 'Review and confirm')];
  const checks = [
    t('এজেন্সির লাইসেন্স নম্বর ও অফিসের ঠিকানা', 'The agency’s licence number and office address'),
    t('খরচ ও শর্ত, লিখিতভাবে', 'Costs and terms, in writing'),
    t('কোন কোন কাগজপত্র লাগবে', 'Which documents you will need'),
  ];
  const trustLinks = [
    { path: '/terms', name: t('শর্তাবলি পড়ুন', 'Read the terms') },
    { path: '/privacy', name: t('গোপনীয়তা সম্পর্কে জানুন', 'Understand privacy') },
    { path: '/help', name: t('সহায়তা ও সাধারণ প্রশ্ন', 'Help & common questions') },
  ];

  return <>
    <CinematicHero>
      <div className={s.heroCopy}>
        {mode === 'demo' && <span className="pl-badge"><Info size={16} aria-hidden="true"/>{t('নমুনা তথ্য', 'Sample information')}</span>}
        <h1 id="home-title">{t('আপনার দক্ষতা।', 'Your skills.')}<br/><em>{t('বিশ্বজুড়ে সম্ভাবনা!', 'Global possibilities!')}</em></h1>
        <p className={s.heroLead}>{t('দেশ ও কাজের তথ্য তুলনা করুন। এজেন্সির পরিচয় জেনে আপনার পরবর্তী পদক্ষেপ ঠিক করুন।', 'Compare destinations and work information. Get to know the agencies before taking your next step.')}</p>
        <div className={s.heroActions}>
          <Link className="pl-btn pl-btn--secondary" href={href('/how-it-works', context)}>{t('যেভাবে কাজ করে', 'How it works')}</Link>
          {contact
            ? <Link className="pl-btn pl-btn--secondary" href={href('/contact', context)}><WhatsAppMark size={20}/>{t('WhatsApp-এ কথা বলুন', 'Discuss on WhatsApp')}</Link>
            : <Link className="pl-link" href={href('/contact', context)}>{t('যোগাযোগ করুন', 'Contact us')}</Link>}
        </div>
      </div>
    </CinematicHero>

    <OrbitDock/>

    {/* Saudi medical service (owner, 26 Nov 2026): the customer entry to the Medical portal's application. It renders
        only where that portal is open, and carries no price or notice on the homepage. */}
    {medicalBooking && <section className="mk-wrap pl-section" aria-labelledby="home-medical-title">
      <div className={s.medicalCard}>
        <div className={s.medicalArt}><Image src="/medical/medical-hero.webp" alt="" fill unoptimized loading="lazy" sizes="(min-width:1200px) 470px, (min-width:900px) 40vw, 100vw"/></div>
        <div className={s.medicalBody}>
          <p className={s.medicalKicker}><Stethoscope size={20} aria-hidden="true"/>{t('সৌদিগামী যাত্রীদের জন্য', 'For passengers going to Saudi Arabia')}</p>
          <h2 id="home-medical-title" className="pl-h2">{t('সৌদি আরবের মেডিকেল সেবা', 'Saudi Arabia medical service')}</h2>
          <p className={s.medicalLead}>{t('সেবার এলাকা বেছে অনলাইনে আবেদন করুন। একই জায়গায় পেমেন্ট ও অর্ডারের খবর দেখুন।', 'Choose your service area and apply online. See your payment and order updates in one place.')}</p>
          <ol role="list" className={s.medicalSteps}>{medicalSteps.map((step, index) => <li key={step}><span aria-hidden="true">{numerals[index]}</span>{step}</li>)}</ol>
          <div className={s.medicalActions}>
            <Link className="pl-btn pl-btn--primary" href={href('/medical/customer', { lang })}>{t('মেডিকেলের আবেদন করুন', 'Apply for a medical test')}</Link>
            <Link className={s.medicalMore} href={href('/medical-booking')}>{t('বিস্তারিত দেখুন', 'See details')}</Link>
          </div>
        </div>
      </div>
    </section>}

    <section className="mk-wrap pl-section" aria-labelledby="home-services-title">
      <div className="pl-section-head">
        <h2 id="home-services-title" className="pl-h2">{t('কোন দেশে যেতে চান?', 'Where would you like to go?')}</h2>
        <Link className="pl-link" href={href('/countries', context)}>{t('সব দেশ দেখুন', 'All countries')}</Link>
      </div>
      {countries.length ? <>
        <div className="pl-dest-layout">
          {leadPhoto && <Link className="pl-dest" href={href('/countries/' + leadPhoto.id, { ...context, country: leadPhoto.id })}>
            <Image src={destinationArtwork(leadPhoto.id, leadPhoto.image)} alt="" fill unoptimized loading="lazy" sizes="(min-width:1200px) 480px, (min-width:900px) 40vw, 100vw"/>
            <div className="pl-dest__body"><h3 className="pl-dest__name"><Flag country={leadPhoto.id} width={28}/>{t(leadPhoto.bn, leadPhoto.en)}</h3>{countryStatus(leadPhoto.id) && <span className="pl-dest__meta">{countryStatus(leadPhoto.id)}</span>}</div>
          </Link>}
          {flagCountries.length > 0 && <ul className="pl-flaglist">{flagCountries.map(c => <li key={c.id}>
            <Link className="pl-flagrow" href={href('/countries/' + c.id, { ...context, country: c.id })}>
              <Flag country={c.id} width={32}/><span><strong>{t(c.bn, c.en)}</strong>{countryStatus(c.id) && <small>{countryStatus(c.id)}</small>}</span><ChevronRight size={20} aria-hidden="true"/>
            </Link>
          </li>)}</ul>}
        </div>
      </> : <div className="pl-empty"><Globe2 aria-hidden="true"/><p>{t('এই মুহূর্তে প্রকাশিত দেশের তথ্য নেই।', 'No destinations are currently published.')}</p></div>}
    </section>

    <section className="mk-wrap pl-section" aria-labelledby="home-work-title">
      <div className="pl-section-head">
        <h2 id="home-work-title" className="pl-h2">{t('কোন ধরনের কাজ করতে চান?', 'What kind of work would you like to do?')}</h2>
        <Link className="pl-link" href={href('/jobs', context)}>{t('সব ধরনের কাজ দেখুন', 'All work types')}</Link>
      </div>
      {works.length ? <ul className="pl-tile-grid">{works.slice(0, 6).map(w => {
        const src = jobArtwork(w.id, w.image);
        return <li key={w.id}><Link className="pl-tile" href={href('/jobs', { ...context, work: w.id })}>
          <span className="pl-tile__img">{src && <Image src={src} alt="" fill unoptimized sizes="72px" loading="lazy"/>}</span>
          <span className="pl-tile__name">{t(w.bn, w.en)}</span>
        </Link></li>;
      })}</ul> : <div className="pl-empty"><BriefcaseBusiness aria-hidden="true"/><p>{t('এই মুহূর্তে প্রকাশিত কাজের তথ্য নেই।', 'No work categories are currently published.')}</p></div>}
      <div className={s.featured}>
        <div className={s.featuredHead}>
          <h3 id="home-featured-title" className="pl-h3">{t('নির্বাচিত কাজ ও সেবার তথ্য', 'Explore work & service information')}</h3>
          {mode === 'demo' && <span className="pl-badge"><Info size={16} aria-hidden="true"/>{t('নমুনা তথ্য', 'Sample information')}</span>}
        </div>
        {featuredRows.length ? <>
          <ul className="pl-rows">{featuredRows.map(({ offer, country, agency }) => {
            const src = jobArtwork(offer.work, offer.image);
            return <li key={offer.id} className="pl-row">
              <span className="pl-row__img">{src && <Image src={src} alt="" fill unoptimized loading="lazy" sizes="64px"/>}</span>
              <div className="pl-row__main">
                <p className="pl-row__title"><Link href={href('/jobs/' + offer.id, offerContext(offer))}>{t(offer.bn, offer.en)}</Link></p>
                <p className="pl-row__meta"><span><Flag country={offer.country} width={24}/>{t(country.bn, country.en)}</span><span className="pl-row__agency">{offer.opportunityType === 'information' ? t('কাজ সম্পর্কে তথ্য', 'Work information') : agency?.name}</span></p>
              </div>
              <ChevronRight size={20} aria-hidden="true"/>
            </li>;
          })}</ul>
        </> : <div className="pl-empty"><Info aria-hidden="true"/><p>{t('এই মুহূর্তে নির্বাচিত কাজ বা সেবার প্রকাশিত তথ্য নেই।', 'No work or service listings are currently published.')}</p></div>}
      </div>
    </section>

    <section className={'mk-wrap pl-section ' + s.agencies} aria-labelledby="home-agencies-title">
      <div className={s.agenciesIntro}>
        <h2 id="home-agencies-title" className="pl-h2">{t('সহযোগী এজেন্সির পরিচয়', 'Meet the agencies')}</h2>
        <p className="pl-note"><Info aria-hidden="true"/>{t('প্রতিটি এজেন্সির নিজস্ব পরিচয় ও তথ্য দেখুন। তালিকায় থাকা কোনো এজেন্সির অনুমোদন বা প্ল্যাটফর্মের মালিকানার নিশ্চয়তা নয়।', 'Explore each agency’s own profile and details. Directory inclusion does not certify an agency or imply platform ownership.')}</p>
        <Link className="pl-link" href={href('/agencies', context)}>{t('সব এজেন্সি দেখুন', 'All agencies')}</Link>
      </div>
      {agencies.length ? <ul className="pl-ledger">{agencies.map(a => <li key={a.id} className="pl-ledger-row" style={{ '--agency': a.color } as CSSProperties}>
        <span className="pl-monogram" aria-hidden="true">{a.initial}</span>
        <span className="pl-ledger-row__main">
          <Link className="pl-ledger-row__name" href={href('/agencies/' + a.id, { ...context, agency: a.id })}>{a.name}</Link>
          <span className="pl-ledger-row__type">{a.type === 'travel' ? t('ট্রাভেল প্রতিষ্ঠান', 'Travel organisation') : t('রিক্রুটিং প্রতিষ্ঠান', 'Recruiting organisation')}</span>
        </span>
        <span className="pl-ledger-row__extra"><Link className="pl-link" href={href('/agencies/' + a.id, { ...context, agency: a.id, tab: 'licence' })}>{a.type === 'travel' ? t('নিবন্ধনের তথ্য', 'Registration details') : t('লাইসেন্সের তথ্য', 'Licence details')}</Link></span>
        <ChevronRight size={20} aria-hidden="true"/>
      </li>)}</ul> : <div className="pl-empty"><Building2 aria-hidden="true"/><p>{t('এই মুহূর্তে প্রকাশিত এজেন্সি নেই।', 'No agencies are currently published.')}</p></div>}
    </section>

    <div className={s.band}>
      <div className={'mk-wrap ' + s.bandInner}>
        <section className={s.bandCol} aria-labelledby="home-benefits-title">
          <div className={s.bandHead}>
            <h2 id="home-benefits-title" className="pl-h2">{t('কেন PROBASH LINK?', 'Why PROBASH LINK?')}</h2>
            <p className="pl-lead">{t('তুলনা করুন, মিলিয়ে নিন, তারপর নিজে সিদ্ধান্ত নিন।', 'Compare, check, then decide for yourself.')}</p>
          </div>
          <ol role="list" className="pl-steps">{steps.map((step, index) => <li key={numerals[index]}>
            <span className="pl-steps__n" aria-hidden="true">{numerals[index]}</span><h3>{step.title}</h3><p>{step.body}</p>
          </li>)}</ol>
          <Link className="pl-link" href={href('/how-it-works', context)}>{t('কীভাবে কাজ করে, বিস্তারিত দেখুন', 'See how it works')}</Link>
        </section>
        <section className={s.bandCol} aria-labelledby="home-trust-title">
          <div className={s.bandHead}>
            <h2 id="home-trust-title" className="pl-h2">{t('পরিচয়, শর্ত ও তথ্য যাচাই করুন', 'Clarity before commitment')}</h2>
            <p>{t('আবেদন বা অর্থ প্রদানের আগে এজেন্সির পরিচয়, লিখিত শর্ত ও প্রয়োজনীয় নথি স্বাধীনভাবে যাচাই করুন।', 'Before applying or making a payment, independently check the agency, written terms and required documents.')}</p>
          </div>
          <ul className="pl-checklist">{checks.map(item => <li key={item}><Check aria-hidden="true"/><span>{item}</span></li>)}</ul>
          <ul className={s.trustLinks}>{trustLinks.map(link => <li key={link.path}><Link href={href(link.path, context)}>{link.name}<ChevronRight size={20} aria-hidden="true"/></Link></li>)}</ul>
        </section>
      </div>
    </div>
  </>;
}
