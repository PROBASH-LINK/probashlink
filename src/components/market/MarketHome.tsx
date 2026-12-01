'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Stethoscope, ArrowRight, BriefcaseBusiness, ChevronDown, FileText, ShieldQuestionMark, Plane, MapPin, Compass, HeartHandshake, ClipboardList, ConciergeBell, Globe2, HardHat, Layers3, Search, UsersRound, type LucideIcon } from 'lucide-react';
import { usePublicCatalog } from './PublicCatalog';
import { useMarket, useMarketReady } from './navigation';
import { Flag, WorkIcon, SteeringWheel } from './MarketIcons';
import s from './home.module.css';
import CinematicHero from './CinematicHero';
import {cinematicHeroSlides} from './cinematic-hero';
import {matchesOffering, offerContext} from './catalog';
import {destinationArtwork,jobArtwork} from './visual-assets';

function SearchPanel() {
  const { agencies, countries, works, central } = usePublicCatalog();
  const ready = useMarketReady();
  const { t, params, href } = useMarket();
  const router = useRouter();
  const mode = params.get('mode') || 'country';
  const choices = { country: params.get('country') || '', work: params.get('work') || '', agency: params.get('agency') || '' };
  const modes = [
    { key: 'country', icon: Globe2, name: t('দেশ দিয়ে খুঁজুন','By country') },
    { key: 'work', icon: BriefcaseBusiness, name: t('কাজ দিয়ে খুঁজুন','By work') },
    { key: 'agency', icon: UsersRound, name: t('এজেন্সি দেখুন','By agency') },
  ];
  function revise(key: string, value: string) {
    const url = new URL(window.location.href);
    if (value) url.searchParams.set(key, value);
    else url.searchParams.delete(key);
    window.history.replaceState(null, '', url.pathname + url.search);
  }
  const options = {
    country: countries.map(c => ({ id:c.id, name:t(c.bn,c.en) })),
    work: works.map(w => ({ id:w.id, name:t(w.bn,w.en) })),
    agency: agencies.map(a => ({ id:a.id, name:a.name })),
  };
  type Field = keyof typeof choices;
  const labels: Record<Field, string> = { country:t('দেশ নির্বাচন করুন','Destination country'), work:t('কাজের ধরন','Type of work'), agency:t('এজেন্সি (ঐচ্ছিক)','Agency (optional)') };
  const placeholders: Record<Field, string> = { country:t('দেশ নির্বাচন করুন','Select a country'), work:t('কাজের ধরন','Type of work'), agency:t('এজেন্সি (ঐচ্ছিক)','Agency (optional)') };
  const chips = central ? works.slice(0,6).map(work=>[work.id,t(work.bn,work.en)]) : [
    ['construction', t('নির্মাণ','Construction')], ['electrical', t('ইলেকট্রিক্যাল','Electrical')],
    ['driving', t('ড্রাইভিং','Driving')], ['hospitality', t('হোটেল ও সেবা','Hospitality')],
    ['logistics', t('লজিস্টিকস','Logistics')], ['support', t('সেবা ও সাপোর্ট','Support')],
  ];
  const order: Field[] = mode === 'agency' ? ['agency','country','work'] : mode === 'work' ? ['work','country','agency'] : ['country','work','agency'];
  function search() {
    const current = new URLSearchParams(window.location.search);
    const country = current.get('country') || undefined;
    const work = current.get('work') || undefined;
    const agency = current.get('agency') || undefined;
    const searchMode = current.get('mode') || 'country';
    let path = '/jobs';
    if (searchMode === 'agency') path = agency ? '/agencies/' + encodeURIComponent(agency) : '/agencies';
    else if (searchMode === 'country' && country && !work && !agency) path = '/countries/' + encodeURIComponent(country);
    router.push(href(path, {country, work, agency}));
  }
  return <section id="home-search" className={'mk-wrap ' + s.searchPanel} aria-labelledby="home-search-title">
    <div className={s.searchHeading}><h2 id="home-search-title">{t('আপনার খোঁজ শুরু করুন','Start your search')}</h2><p>{t('দেশ, কাজ বা এজেন্সি — আপনার মতো করে বেছে নিন।','Choose a country, work type or agency.')}</p></div>
    <div className={s.searchModes} aria-label={t('খোঁজার পদ্ধতি','Search mode')}>{modes.map(({key,name,icon:Icon}) =>
      <button type="button" disabled={!ready} key={key} aria-label={name} aria-pressed={mode === key} onClick={() => revise('mode', key)}><Icon size={21}/><span>{name}</span></button>)}
      <Link href={href('/how-it-works', choices)}><FileText size={21}/>{t('প্রক্রিয়া জানুন','How it works')}</Link>
    </div>
    <form className={s.form} action={mode === 'agency' ? '/agencies' : '/jobs'} method="get" onSubmit={e => {e.preventDefault();search();}}>
      {params.get('lang') === 'en' && <input type="hidden" name="lang" value="en"/>}
      {order.map(key=><label key={key}><span>{labels[key]}</span><div className={s.selectWrap}><select disabled={!ready} name={key} value={choices[key]} onChange={e=>revise(key,e.target.value)}>
        <option value="">{placeholders[key]}</option>
        {choices[key] && !options[key].some(item=>item.id===choices[key]) && <option value={choices[key]}>{t('অজানা নির্বাচন','Unknown selection')}</option>}
        {options[key].map(item=><option key={item.id} value={item.id}>{item.name}</option>)}
      </select><ChevronDown size={17}/></div></label>)}
      <button className="mk-btn" type="submit" disabled={!ready}><Search size={21}/>{t('তথ্য খুঁজুন','Find information')}</button>
    </form>
    <div className={s.shortcuts}><strong>{t('কাজের ধরন','Work categories')}</strong>{chips.map(([id, label])=>
      <Link key={id} href={href('/jobs', { ...choices, work:id })}><WorkIcon work={id}/>{label}</Link>)}</div>
  </section>;
}

function SectionTitle({title,label,to,eyebrow}:{title:string;label:string;to:string;eyebrow:string}) {
  return <div className={s.sectionTitle}><div><span className={s.sectionEyebrow}>{eyebrow}</span><h2>{title}</h2></div><Link href={to}>{label}<ArrowRight size={17} aria-hidden="true"/></Link></div>;
}

function PhotoCard({ image, name, to, country, icon: Icon }: {image:string;name:string;to:string;country?:string;icon?:LucideIcon}) {
  return <Link className={s.photoCard} href={to}><div className={s.photo}><Image src={image} alt="" fill sizes={country ? "(max-width:600px) 46vw, (max-width:1000px) 24vw, 170px" : "(max-width:700px) 30vw, 33vw"} unoptimized /></div>
    <span className={s.cardLabel}>{country ? <Flag country={country}/> : Icon && <Icon size={23}/>}<strong>{name}</strong><ArrowRight className={s.endArrow} size={19}/></span>
  </Link>;
}

export default function MarketHome({medicalBooking=false}:{medicalBooking?:boolean}) {
  const { agencies, mode, countries, works, offerings } = usePublicCatalog();
  const { t, href, params, lang } = useMarket();
  const numerals = [t('১', '1'), t('২', '2'), t('৩', '3')];
  const medicalSteps = [t('আপনার তথ্য দিন', 'Enter your details'), t('সেবা বেছে নিন', 'Choose a service'), t('দেখে নিশ্চিত করুন', 'Review and confirm')];
  const context = {country:params.get('country') || undefined, work:params.get('work') || undefined, agency:params.get('agency') || undefined};
  const process = [
    {icon:Search, title:t('খুঁজুন','Explore'), body:t('দেশ, কাজ বা এজেন্সি দিয়ে তথ্য খুঁজুন।','Browse by country, work or agency.'), path:'/jobs'},
    {icon:ClipboardList, title:t('তথ্য জানুন','Get the details'), body:t('নির্বাচিত সেবা ও এজেন্সির পরিচয় দেখুন।','Read about the service and its agency.'), path:'/agencies'},
    {icon:HeartHandshake, title:t('যোগাযোগের তথ্য','Contact information'), body:t('বর্তমান যোগাযোগের তথ্য ও এজেন্সি তালিকা দেখুন।','See current contact information and the agency directory.'), path:'/contact'},
  ];
  const info = [
    {icon:UsersRound, title:t('এজেন্সির পরিচয়','Agency profiles'), body:t('সহযোগী এজেন্সির তথ্য','Meet the network'), path:'/agencies'},
    {icon:Layers3, title:t('প্রক্রিয়া সম্পর্কে জানুন','Understand the process'), body:t('বিদেশে কাজের ধাপ','See the steps'), path:'/how-it-works'},
    {icon:ShieldQuestionMark, title:t('সহায়তা','Support'), body:t('প্রশ্ন ও প্রয়োজনীয় তথ্য','Read common questions'), path:'/help'},
  ];
  const serviceIcons = [HardHat, Compass, Plane, Globe2];
  const quickLinks = [
    {icon:BriefcaseBusiness, path:'/jobs', name:t('কাজের তথ্য','Work information')},
    {icon:Globe2, path:'/countries', name:t('গন্তব্যসমূহ','Destinations')},
    {icon:UsersRound, path:'/agencies', name:t('এজেন্সির পরিচয়','Agency profiles')},
    {icon:Layers3, path:'/how-it-works', name:t('প্রক্রিয়া জানুন','The process')},
    {icon:HeartHandshake, path:'/contact', name:t('যোগাযোগ','Get in touch')},
  ];
  const benefits = [
    {icon:Search, title:t('আপনার মতো করে খুঁজুন','Explore your way'), body:t('দেশ, কাজ ও এজেন্সি দিয়ে একই তালিকা সাজান।','Narrow the directory by destination, work type and agency.')},
    {icon:FileText, title:t('আগে বিস্তারিত জানুন','Details before decisions'), body:t('প্রকাশিত তথ্য এবং এজেন্সির প্রোফাইল একসঙ্গে দেখুন।','Read the published information alongside its agency profile.')},
    {icon:HeartHandshake, title:t('যোগাযোগের তথ্য দেখুন','Know where to look for help'), body:t('যোগাযোগের বর্তমান তথ্য ও এজেন্সি তালিকা দেখুন।','Find current contact information and the agency directory.')},
  ];
  // Catalogue information is not an assertion of an active vacancy.
  const matching = offerings.filter(offer => matchesOffering(offer, context) && countries.some(c=>c.id===offer.country) &&
    works.some(w=>w.id===offer.work) && (offer.opportunityType==='information' || agencies.some(a=>a.id===offer.agency)));
  const topics = new Set<string>();
  const featured = matching.filter(offer => {
    if (context.agency || offer.opportunityType !== 'information' || !offer.serviceId) return true;
    const key = [offer.country, offer.work, offer.serviceId].join('/');
    if (topics.has(key)) return false;
    topics.add(key);
    return true;
  }).slice(0,4);
  const icons: Record<string,LucideIcon> = {construction:HardHat,driving:SteeringWheel,hospitality:ConciergeBell};
  return <>
    <CinematicHero>
      <div className={s.heroInner}><div className={s.heroCopy}>
        <span className="mk-kicker">{mode === 'demo' ? t('ডিজাইন প্রিভিউ • নমুনা তথ্য','Design preview • Sample data') : t('দেশ ও কাজের তথ্য', 'Country and work information')}</span>
        <h1 id="home-title">{t('আপনার ভবিষ্যৎ','Your future')}<br/><em>{t('সীমানার ওপারে','Beyond borders')}</em></h1>
        <p>{t('দেশ ও কাজের তথ্য তুলনা করুন। এজেন্সির পরিচয় জেনে আপনার পরবর্তী পদক্ষেপ ঠিক করুন।','Compare destinations and work information. Get to know the agencies before taking your next step.')}</p>
        <div className={s.heroActions}><Link className={s.primaryAction} href={href('/apply',context)}><ArrowRight size={18} aria-hidden="true"/>{t('আবেদন করুন','Start application')}</Link><Link className={s.secondaryAction} href={href('/apply',{...context,intent:'status'})}><ClipboardList size={18} aria-hidden="true"/>{t('আবেদনের খবর নিন','Request status')}</Link></div>
        <p className={s.heroNote}><FileText size={16} aria-hidden="true"/>{t('আবেদনের আগে সেবার শর্ত ও এজেন্সির পরিচয় যাচাই করুন।','Review service terms and agency details before applying.')}</p>
      </div></div>
    </CinematicHero>
    <SearchPanel/>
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
    <section className={'mk-wrap '+s.serviceSection} aria-labelledby="home-services-title">
      <div className={s.sectionTitle}><div><span className={s.sectionEyebrow}>{t('বিশ্বজুড়ে সম্ভাবনা','GLOBAL PERSPECTIVES')}</span><h2 id="home-services-title">{t('আপনার যাত্রার অনুপ্রেরণা','A world of possibilities')}</h2></div><p className={s.sectionIntro}>{t('প্রতীকী দৃশ্য। বর্তমান সেবা ও প্রাপ্যতা সম্পর্কে আগে জেনে নিন।','Illustrative scenes. Ask about current services and availability.')}</p></div>
      <div className={s.serviceCards}>{cinematicHeroSlides.map((slide,index)=>{const Icon=serviceIcons[index];return <article key={slide.id} className={s.serviceCard}>
        <div className={s.serviceImage}><Image src={slide.src} alt="" fill unoptimized sizes="(max-width:600px) 90vw, (max-width:1000px) 45vw, 24vw" loading="lazy" style={{objectPosition:slide.position}}/></div>
        <div className={s.serviceCaption}><Icon size={23} aria-hidden="true"/><h3><Link href={href('/apply',{...context,interest:slide.id})}>{t(slide.label.bn,slide.label.en)}</Link></h3></div>
      </article>;})}</div>
    </section>
    <nav className={'mk-wrap '+s.quickNav} aria-label={t('তথ্যে দ্রুত প্রবেশ','Explore information')}>{quickLinks.map(({icon:Icon,path,name})=><Link key={path} href={href(path,context)}><Icon size={25} aria-hidden="true"/><span>{name}</span><ArrowRight size={16} aria-hidden="true"/></Link>)}</nav>
    <div className={'mk-wrap '+s.sections}>
      <p className={s.imageDisclosure}>{t('ছবিগুলো AI-সৃষ্ট প্রতীকী দৃশ্য; বাস্তব নিয়োগ, গ্রাহক বা চাকরির প্রমাণ নয়।','AI-created illustrative imagery; not evidence of actual recruitment, customers or vacancies.')}</p>
      <section><SectionTitle eyebrow={t('গন্তব্য','DESTINATIONS')} title={t('কোন দেশে যেতে চান?','Where would you like to go?')} label={t('সব দেশ দেখুন','All countries')} to={href('/countries',context)}/>
        {!countries.length&&<p className={s.empty}>{t('এই মুহূর্তে প্রকাশিত দেশের তথ্য নেই।','No destinations are currently published.')}</p>}
        <div className={s.countries}>{countries.filter(c=>c.image!=='/market/home-hero.webp').map(c=><PhotoCard key={c.id} image={destinationArtwork(c.id,c.image)} name={t(c.bn,c.en)} country={c.id} to={href('/countries/'+c.id,{...context,country:c.id})}/>)}</div>
        <div className={s.destinationGuides}>{countries.filter(c=>c.image==='/market/home-hero.webp').map(c=><Link key={c.id} href={href('/countries/'+c.id,{...context,country:c.id})}><Globe2 size={16} aria-hidden="true"/>{t(c.bn,c.en)}<ArrowRight size={15} aria-hidden="true"/></Link>)}</div>
      </section>
      <section><SectionTitle eyebrow={t('কাজ ও দক্ষতা','WORK & SKILLS')} title={t('আপনার দক্ষতার সঙ্গে মিলিয়ে খুঁজুন','Find work that fits your skills')} label={t('সব ধরনের কাজ দেখুন','All work types')} to={href('/jobs',context)}/>
        {!works.length&&<p className={s.empty}>{t('এই মুহূর্তে প্রকাশিত কাজের তথ্য নেই।','No work categories are currently published.')}</p>}
        <div className={s.works}>{works.slice(0,3).map(w=><PhotoCard key={w.id} icon={icons[w.id]} image={jobArtwork(w.id,w.image)} name={t(w.bn,w.en)} to={href('/jobs',{...context, work:w.id})}/>)}</div>
      </section>
      <section aria-labelledby="home-benefits-title"><div className={s.sectionTitle}><div><span className={s.sectionEyebrow}>{t('আপনার সিদ্ধান্ত, আপনার পথ','YOUR NEXT CHAPTER')}</span><h2 id="home-benefits-title">{t('কেন PROBASH LINK?','Why PROBASH LINK?')}</h2></div></div>
        <div className={s.benefits}>{benefits.map(({icon:Icon,title,body})=><article key={title}><span className={s.featureIcon}><Icon size={25} aria-hidden="true"/></span><h3>{title}</h3><p>{body}</p></article>)}</div>
      </section>
      <section aria-labelledby="home-featured-title"><div className={s.sectionTitle}><div><span className={s.sectionEyebrow}>{mode==='demo'?t('নমুনা তথ্য','SAMPLE INFORMATION'):t('প্রকাশিত তথ্য','PUBLISHED INFORMATION')}</span><h2 id="home-featured-title">{t('নির্বাচিত কাজ ও সেবার তথ্য','Explore work & service information')}</h2></div><Link href={href('/jobs',context)}>{t('সব তথ্য দেখুন','View the directory')}<ArrowRight size={17}/></Link></div>
        {featured.length?<div className={s.featured}>{featured.map(offer=>{const country=countries.find(c=>c.id===offer.country)!;const agency=agencies.find(a=>a.id===offer.agency);const ctx=offerContext(offer,context.agency);return <article key={offer.id}>
          <div className={s.featuredImage}><Image src={jobArtwork(offer.work,offer.image)} alt="" fill unoptimized loading="lazy" sizes="(max-width:600px) 90vw, 24vw"/></div>
          <div className={s.featuredBody}><span className={s.place}><MapPin size={15} aria-hidden="true"/>{t(country.bn,country.en)}</span><h3><Link href={href('/jobs/'+offer.id,ctx)}>{t(offer.bn,offer.en)}</Link></h3><p>{offer.opportunityType==='information'?t('কাজ সম্পর্কে তথ্য','Work information'):agency?.name}</p><Link className={s.profile} href={href('/jobs/'+offer.id,ctx)}>{t('বিস্তারিত দেখুন','Explore details')}<ArrowRight size={16}/></Link></div>
        </article>;})}</div>:<p className={s.empty}>{Object.values(context).some(Boolean) ? t('এই নির্বাচনে কোনো প্রকাশিত সেবা মেলেনি।','No published services match this selection.') : t('এই মুহূর্তে নির্বাচিত কাজ বা সেবার প্রকাশিত তথ্য নেই।','No work or service listings are currently published.')}</p>}
      </section>
      <section><SectionTitle eyebrow={t('এজেন্সির পরিচয়','AGENCY DIRECTORY')} title={t('সহযোগী এজেন্সির পরিচয়','Meet the agencies')} label={t('সব এজেন্সি দেখুন','All agencies')} to={href('/agencies',context)}/>
        {!agencies.length&&<p className={s.empty}>{t('এই মুহূর্তে প্রকাশিত এজেন্সি নেই।','No agencies are currently published.')}</p>}
        <p className={s.sectionIntro}>{t('প্রতিটি এজেন্সির নিজস্ব পরিচয় ও তথ্য দেখুন। তালিকায় থাকা কোনো এজেন্সির অনুমোদন বা প্ল্যাটফর্মের মালিকানার নিশ্চয়তা নয়।','Explore each agency’s own profile and details. Directory inclusion does not certify an agency or imply platform ownership.')}</p>
        <div className={s.agencies}>{agencies.map(a=><article key={a.id}><span className={a.logo ? "pl-agency-logo" : s.initial} style={a.logo ? undefined : {color:a.color,backgroundColor:`light-dark(${a.color}16,color-mix(in srgb, ${a.color} 15%, white))`}}>{a.logo ? <Image src={a.logo} width={72} height={48} alt="" unoptimized/> : a.initial}</span><h3>{a.name.replace(/ (INTERNATIONAL|RECRUITING AGENCY|GLOBAL)$/, '\n$1')}</h3>
          <Link className={s.profile} href={href('/agencies/'+a.id,{...context,agency:a.id})}>{t('প্রোফাইল দেখুন','View profile')}<ArrowRight size={16}/></Link>
          <Link className={s.licence} href={href('/agencies/'+a.id,{...context,agency:a.id,tab:'licence'})}>{a.type === 'travel' ? t('নিবন্ধনের তথ্য','Registration details') : t('লাইসেন্সের তথ্য','Licence details')}</Link>
        </article>)}</div>
      </section>
      <section className={s.process} aria-labelledby="home-process-title">
        <h2 id="home-process-title">{t('যেভাবে কাজ করে?','How it works')}</h2>
        <ol role="list">
          {process.map(({icon:Icon,title,body,path}) => <li key={path}>
            <Link href={href(path,context)}>
              <span aria-hidden="true"><Icon size={24}/></span>
              <div><strong>{title}</strong><p>{body}</p></div>
              <ArrowRight className={s.stepArrow} size={17} aria-hidden="true"/>
            </Link>
          </li>)}
        </ol>
      </section>
    </div>
    <section className={'mk-wrap '+s.trust} aria-labelledby="home-trust-title"><div><span className={s.sectionEyebrow}>{t('জেনে নিন, তারপর এগিয়ে যান','INFORMED AT EVERY STEP')}</span><h2 id="home-trust-title">{t('পরিচয়, শর্ত ও তথ্য যাচাই করুন','Clarity before commitment')}</h2><p>{t('আবেদন বা অর্থ প্রদানের আগে এজেন্সির পরিচয়, লিখিত শর্ত ও প্রয়োজনীয় নথি স্বাধীনভাবে যাচাই করুন।','Before applying or making a payment, independently check the agency, written terms and required documents.')}</p></div><div className={s.trustLinks}><Link href={href('/terms',context)}><FileText size={21}/>{t('শর্তাবলি পড়ুন','Read the terms')}<ArrowRight size={16}/></Link><Link href={href('/privacy',context)}><ShieldQuestionMark size={21}/>{t('গোপনীয়তা সম্পর্কে জানুন','Understand privacy')}<ArrowRight size={16}/></Link><Link href={href('/help',context)}><HeartHandshake size={21}/>{t('সহায়তা ও সাধারণ প্রশ্ন','Help & common questions')}<ArrowRight size={16}/></Link></div></section>
    <section className={s.help}><div className={'mk-wrap '+s.helpInner}><h2>{t('তথ্য জেনে সিদ্ধান্ত নিন','Make an informed choice')}</h2>{info.map(({icon:Icon,title,body,path})=><Link href={href(path,context)} key={path}><Icon size={23}/><div><strong>{title}</strong><p>{body}</p></div></Link>)}</div></section>
    <section className={'mk-wrap '+s.conversion}><div><h2>{t('পরবর্তী পদক্ষেপের তথ্য দেখুন','Find information for your next step')}</h2><p>{t('বর্তমান যোগাযোগের তথ্য ও এজেন্সি তালিকা দেখুন।','See current contact information and the agency directory.')}</p></div><Link className="mk-btn" href={href('/contact',context)}>{t('যোগাযোগের তথ্য','Contact information')}<ArrowRight size={18} aria-hidden="true"/></Link></section>
  </>;
}
