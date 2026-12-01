'use client';

import {aiCategories,visaRegions} from './agency-navigation';
import BrandLogo from '@/components/branding/BrandLogo';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, HeartHandshake, Landmark, LogIn, Menu, X } from 'lucide-react';
import { useMarket, useMarketReady } from './navigation';
import { usePublicOfferings } from './PublicCatalog';
import {useNavbarOfferings,useMedicalNavbar,usePublishMedicalNavbar} from './PublicNavbarContext';
import {useBrowserLocation} from '@/components/useBrowserLocation';
import {hasPlatformNavbar,isCompanyHome,isMarketPath} from './routes';
import type {Offering} from './catalog';
import { offerContext } from './catalog';
import type { ThemePreference } from '@/components/theme/ThemeProvider';
import { usePublicTheme } from './MarketTheme';
import {FloatingContact, PublicSocialLinks} from './PublicChannels';
import './market.css';
import './homepage-tokens.css';
import './navbar-orbit.css';
import {startNavbarMotion} from './navbar-motion';

function selectionFromPath(path: string, params: Pick<URLSearchParams, 'get'>, offerings:Offering[]) {
  const [, section, slug] = path.split('/');
  const service = section === 'jobs' && slug ? offerings.find(item => item.id === slug) : undefined;
  return {
    country: params.get('country') || (section === 'countries' ? slug : service?.country),
    work: params.get('work') || service?.work,
    agency: params.get('agency') || (section === 'agencies' ? slug : service && offerContext(service).agency),
    service: params.get('service') || service?.id || (section==='jobs' ? slug : undefined),
  };
}

function Header({ theme, medicalBooking }: { theme: ThemePreference; medicalBooking:boolean }) {
  const ready = useMarketReady();
  const { t, lang, params, href } = useMarket();
  const path = usePathname();
  const routeKey=path+'?'+params.toString();
  const [openedRoute,setOpenedRoute]=useState('');
  const open=openedRoute===routeKey;
  const setOpen=(value:boolean)=>setOpenedRoute(value?routeKey:'');
  const toggle = useRef<HTMLButtonElement>(null);
  const motionHeader = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!motionHeader.current) return;
    return startNavbarMotion(motionHeader.current, window, motionHeader.current);
  }, []);
  const router = useRouter();
  const nav = [
    ['/', t('হোম', 'Home')],
    ['/countries', t('দেশ', 'Countries')], ['/jobs', t('কাজ', 'Work')],
    ...(medicalBooking ? [['/saudi-hub', t('সৌদি হাব','Saudi Hub')]] : []),
    ['/agencies', t('এজেন্সি', 'Agencies')], ['/how-it-works', t('যেভাবে কাজ করে', 'How it works')],
    ['/help', t('সহায়তা', 'Help')],
  ];
  const section = path.split('/')[1];
  const titles: Record<string, string> = {
    ...(medicalBooking ? { 'saudi-hub':t('সৌদি হাব','Saudi Hub'), 'medical-booking':t('মেডিকেল সেবা','Medical service') } : {}),
    jobs: t('কাজ', 'Work'), agencies: t('এজেন্সি', 'Agencies'),
    countries: t('দেশ', 'Countries'), contact: t('যোগাযোগ', 'Contact'),
    'agency-join': t('এজেন্সির আবেদন', 'Partner application'), 'how-it-works': t('যেভাবে কাজ করে', 'How it works'),
    apply:t('আবেদন','Apply'), 'privacy-policy':t('গোপনীয়তা','Privacy'), 'app-download':t('অ্যাপ','App'),
    about: t('পরিচিতি', 'About'), help: t('সহায়তা', 'Help'), privacy: t('গোপনীয়তা', 'Privacy'), terms: t('শর্তাবলি', 'Terms'),
  };
  const backPath = path.split('/').length > 2 ? '/' + section : '/';
  const context = selectionFromPath(path, params, useNavbarOfferings());
  const backFilters = { country: context.country, work: context.work, agency: context.agency };
  const nextLang = lang === 'bn' ? 'en' : undefined;
  const actions = <>
    <Link className="mk-lang" href={href(path, { ...Object.fromEntries(params), lang: nextLang })} scroll={false}
      onNavigate={event => {
        event.preventDefault();
        const query = new URLSearchParams(window.location.search);
        if (nextLang) query.set('lang', nextLang);
        else query.delete('lang');
        const search = query.toString();
        router.push(path + (search ? '?' + search : ''), { scroll: false });
      }}
      aria-label={t('Switch to English', 'বাংলা ভাষায় দেখুন')} hrefLang={nextLang || 'bn'}>
      {/* Shows only the current language; a click switches it (BN becomes EN, EN becomes BN). */}
      <b data-active="true">{lang === 'bn' ? 'BN' : 'EN'}</b>
    </Link>
    <PublicSocialLinks bn={lang==='bn'}/>
    <Link className="mk-btn" href={href('/apply',context)}>{t('আবেদন করুন','Apply now')}</Link>
  </>;
  const navbar = <header ref={motionHeader} data-aurora-bar="market" className="mk-header mk-orbit-header" data-scrolling="false" data-scrolled="false" onKeyDown={event => {
    if (event.key === 'Escape' && open) { setOpen(false); toggle.current?.focus(); }
  }}>
    <span className="mk-navbar-orbits" aria-hidden="true"/>
    <div className="mk-wrap mk-header-row" data-detail={Boolean(titles[section])} data-medical={medicalBooking || undefined}>
      <Link className="mk-header-brand" href={href('/')} aria-label={t('PROBASH LINK হোম', 'PROBASH LINK home')} aria-current={path==='/'?'page':undefined}><BrandLogo theme={theme} surface="header" decorative/></Link>
      {titles[section] && <div className="mk-detail-head"><Link href={href(backPath, backFilters)} aria-label={t('আগের তালিকায় ফিরুন', 'Return to the directory')}><ArrowLeft size={22}/></Link><strong>{titles[section]}</strong></div>}
      <button type="button" disabled={!ready} className="mk-menu-toggle" ref={toggle} aria-label={open ? t('মেনু বন্ধ করুন', 'Close menu') : t('মেনু খুলুন', 'Open menu')}
        aria-controls="market-nav" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? <X /> : <Menu />}</button>
      <nav id="market-nav" onClick={event=>{if((event.target as Element).closest('a'))setOpen(false);}} data-open={open} aria-label={t('প্রধান মেনু', 'Main menu')}>
        {nav.map(([url, label]) => <Link key={url} className={url === '/' ? 'mk-nav-home' : undefined} href={href(url, url === '/agencies' || url === '/how-it-works' ? context : backFilters)} aria-current={path === url || (url !== '/' && path.startsWith(url + '/')) || (url === '/saudi-hub' && section === 'medical-booking') ? 'page' : undefined}>{url === '/saudi-hub' && <Landmark size={18} aria-hidden="true"/>}{label}</Link>)}
         {['company','companies','services','visa','ksa','agent','paltan','khilkhet'].includes(section)&&<details className="mk-agency-menu">
          <summary>{t('সেবা ও অফিস','Services & offices')}</summary><div>
          {visaRegions.flatMap(region=>region.countries).concat(aiCategories.flatMap(category=>category.services),
            [{name:t('খিলক্ষেত','Khilkhet'),href:'/khilkhet'},{name:t('পল্টন','Paltan'),href:'/paltan'},{name:t('সৌদি অফিস','Saudi office'),href:'/ksa'},
             {name:t('প্রতিষ্ঠানের পরিচিতি','Company profile'),href:'/company/about'},{name:t('রিভিউ','Reviews'),href:'/company/reviews'},{name:t('নিয়োগ','Careers'),href:'/company/careers'}]
          ).map(item=><Link key={item.href} href={item.href}>{item.name}</Link>)}</div></details>}
        <div className="mk-mobile-actions">{actions}</div>
      </nav>
      <div className="mk-nav-actions">{actions}</div>

    </div>
  </header>;
  return navbar;
}

function Footer({home=false,medicalPartners=false}:{home?:boolean;medicalPartners?:boolean}) {
  const { lang, t, href, params } = useMarket();
  const context = selectionFromPath(usePathname(), params, usePublicOfferings());
  return <footer className="mk-footer">
    <svg className="mk-footer-wave" viewBox="0 0 1024 32" preserveAspectRatio="none" aria-hidden="true">
      <defs><linearGradient id="market-wave-blue" x2="1" y2="1"><stop stopColor="#45c1ff"/><stop offset="1" stopColor="#0652db"/></linearGradient></defs>
      <path fill="url(#market-wave-blue)" d="M0 22C17 22 24 5 47 5c47-4 73 8 104 18l-2 9H0z"/>
      <path fill="#07366b" d="M0 28c79-20 158-6 242-8 189-5 318-8 561-6 141 1 174-5 221 2v16H0z"/>
    </svg><div className="mk-wrap mk-footer-row">
    {home?<div className="mk-footer-brand-column"><Link href={href('/')} aria-label={t('PROBASH LINK হোম', 'PROBASH LINK home')}><BrandLogo theme="dark" surface="footer" decorative/></Link><p>{t('দেশ ও কাজের তথ্য তুলনা করুন। এজেন্সির পরিচয় জেনে আপনার পরবর্তী পদক্ষেপ ঠিক করুন।','Compare destinations and work information. Get to know the agencies before taking your next step.')}</p></div>:<Link href={href('/')} aria-label={t('PROBASH LINK হোম', 'PROBASH LINK home')}><BrandLogo theme="dark" surface="footer" decorative/></Link>}
    <nav aria-label={t('সহায়তা ও নীতিমালা', 'Support and policies')}>
      {home&&<strong className="mk-footer-heading">{t('সহায়তা ও নীতিমালা','Support and policies')}</strong>}
      {[[ '/about', t('পরিচিতি','About') ],[ '/privacy', t('গোপনীয়তা','Privacy') ],[ '/terms', t('শর্তাবলি','Terms') ],[ '/help', t('সহায়তা','Help') ]].map(([url,label])=><Link key={url} href={href(url, context)}>{label}</Link>)}
      <Link href={href('/app-download')}>{t('স্টাফ অ্যাপ (Android)','Staff app (Android)')}</Link>
      <Link href={href('/agency-join',context)}>{t('এজেন্সি হিসেবে যুক্ত হোন','Join as an agency')}</Link>
      {medicalPartners&&<Link href="/medical/partners/apply">{t('মেডিকেল পার্টনার হিসেবে যুক্ত হোন','Join as a medical partner')}</Link>}
      <Link className="mk-footer-login" href="/login" prefetch={false}><LogIn size={16} aria-hidden="true"/>{t('লগইন','Login')}</Link>
      <PublicSocialLinks bn={lang==='bn'}/>
    </nav>
    <Link className="mk-footer-contact" href={href('/contact', context)}><span><HeartHandshake size={24} aria-hidden="true"/></span><div><strong>{t('যোগাযোগের তথ্য','Contact information')}</strong><small>{t('যোগাযোগ পাতা ও এজেন্সি তালিকা','Contact page and agency directory')}</small></div></Link>
  </div></footer>;
}

export function PersistentPublicNavbar() {
  const path=usePathname();
  const medicalBooking=useMedicalNavbar();
  const theme=usePublicTheme('dark');
  const {hostname}=useBrowserLocation();
  const {lang,href,params}=useMarket();
  const offerings=useNavbarOfferings();
  if(!hasPlatformNavbar(path) || (isCompanyHome(hostname,'/') && (!isMarketPath(path)||path==='/')))return null;
  const context=selectionFromPath(path,params,offerings);
  return <><div className="market mk-persistent-nav" data-market-theme={theme} lang={lang}>
    <Header theme={theme} medicalBooking={medicalBooking}/>
  </div><FloatingContact bn={lang==='bn'} message={offerings.find(row=>row.id===context.service)?.[lang]} contactHref={href('/contact',context)}/></>;
}

export default function MarketShell({ children, initialTheme, medicalPartners, medicalBooking=false }: { children: React.ReactNode; initialTheme: ThemePreference;medicalBooking?:boolean;medicalPartners?:boolean }) {
  usePublishMedicalNavbar(medicalBooking);
  const theme = usePublicTheme(initialTheme);
  const { lang, t } = useMarket();
  const path = usePathname();
  return <div className="market" lang={lang} data-market-theme={theme} data-market-home={path==='/'}>
    <a className="mk-skip" href="#market-content">{t('মূল অংশে যান', 'Skip to content')}</a>
    <main id="market-content" tabIndex={-1}>{children}</main>
    <Footer home={path==='/'} medicalPartners={medicalPartners} />
  </div>;
}
