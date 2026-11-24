'use client';

import BrandLogo from '@/components/branding/BrandLogo';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Globe2, Menu, UserRound, UserRoundPlus, X } from 'lucide-react';
import { useMarket, useMarketReady } from './navigation';
import { usePublicOfferings } from './PublicCatalog';
import { offerContext } from './catalog';
import { WhatsAppMark } from './MarketIcons';
import { useMarketContact } from './MarketContactContext';
import type { ThemePreference } from '@/components/theme/ThemeProvider';
import { MarketThemeControl, usePublicTheme } from './MarketTheme';
import './market.css';
import './homepage-tokens.css';
import './navbar-orbit.css';
import {startNavbarMotion} from './navbar-motion';

function useSelectionFromPath(path: string, params: Pick<URLSearchParams, 'get'>) {
  const offerings = usePublicOfferings();
  const [, section, slug] = path.split('/');
  const service = section === 'jobs' && slug ? offerings.find(item => item.id === slug) : undefined;
  return {
    country: params.get('country') || (section === 'countries' ? slug : service?.country),
    work: params.get('work') || service?.work,
    agency: params.get('agency') || (section === 'agencies' ? slug : service && offerContext(service).agency),
    service: params.get('service') || service?.id,
  };
}

function Header({ theme }: { theme: ThemePreference }) {
  const ready = useMarketReady();
  const { t, lang, params, href } = useMarket();
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const motionHeader = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!motionHeader.current) return;
    return startNavbarMotion(motionHeader.current, window, motionHeader.current.closest<HTMLElement>('.mk-coordinated-header') || undefined);
  }, []);
  const router = useRouter();
  const nav = [
    ['/', t('হোম', 'Home')],
    ['/countries', t('দেশ', 'Countries')], ['/jobs', t('কাজ', 'Work')],
    ['/agencies', t('এজেন্সি', 'Agencies')], ['/how-it-works', t('যেভাবে কাজ করে', 'How it works')],
  ];
  const section = path.split('/')[1];
  const titles: Record<string, string> = {
    jobs: t('কাজের তথ্য', 'Work information'), agencies: t('এজেন্সির তথ্য', 'Agency information'),
    countries: t('দেশের তথ্য', 'Country information'), contact: t('আলোচনা শুরু', 'Start a discussion'),
    'agency-join': t('এজেন্সির আবেদন', 'Partner application'), 'how-it-works': t('যেভাবে কাজ করে', 'How it works'),
    about: t('পরিচিতি', 'About'), help: t('সহায়তা', 'Help'), privacy: t('গোপনীয়তা', 'Privacy'), terms: t('শর্তাবলি', 'Terms'),
  };
  const backPath = path.split('/').length > 2 ? '/' + section : '/';
  const context = useSelectionFromPath(path, params);
  const backFilters = { country: context.country, work: context.work, agency: context.agency };
  const nextLang = lang === 'bn' ? 'en' : undefined;
  const actions = <>
    {path==='/'&&<Link className="mk-workspace-link" href="/login"><UserRound size={16} aria-hidden="true"/>{t('টিম লগইন','Team login')}</Link>}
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
    <MarketThemeControl value={theme} />
    <Link className="mk-btn secondary" href={href('/agency-join')}><UserRoundPlus size={17}/>{t('এজেন্সি হিসেবে যুক্ত হন', 'Join as an agency')}</Link>
  </>;
  const navbar = <header ref={motionHeader} className="mk-header mk-orbit-header" data-scrolling="false" data-scrolled="false" onKeyDown={event => {
    if (event.key === 'Escape' && open) { setOpen(false); toggle.current?.focus(); }
  }}>
    <span className="mk-navbar-orbits" aria-hidden="true"/>
    <div className="mk-wrap mk-header-row" data-detail={Boolean(section)}>
      <Link className="mk-header-brand" href={href('/')} aria-label={t('PROBASH LINK হোম', 'PROBASH LINK home')} aria-current={path==='/'?'page':undefined}><BrandLogo theme={theme} surface="header" decorative/></Link>
      {section && <div className="mk-detail-head"><Link href={href(backPath, backFilters)} aria-label={t('আগের তালিকায় ফিরুন', 'Return to the directory')}><ArrowLeft size={22}/></Link><strong>{titles[section]}</strong></div>}
      <button type="button" disabled={!ready} className="mk-menu-toggle" ref={toggle} aria-label={open ? t('মেনু বন্ধ করুন', 'Close menu') : t('মেনু খুলুন', 'Open menu')}
        aria-controls="market-nav" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? <X /> : <Menu />}</button>
      <nav id="market-nav" data-open={open} aria-label={t('প্রধান মেনু', 'Main menu')}>
        {nav.map(([url, label]) => <Link key={url} className={url === '/' ? 'mk-nav-home' : undefined} href={href(url, backFilters)} aria-current={path === url || (url !== '/' && path.startsWith(url + '/')) ? 'page' : undefined}>{label}</Link>)}
        <div className="mk-mobile-actions">{actions}</div>
      </nav>
      <div className="mk-nav-actions">{actions}</div>

    </div>
  </header>;
  return path === '/' ? <div className="mk-coordinated-header" data-hidden="false">
    <div className="mk-utility"><div className="mk-wrap"><span><Globe2 size={15} aria-hidden="true"/>{t('দেশ • কাজ • এজেন্সির তথ্য','Country · Work · Agency information')}</span><Link href={href('/help')}>{t('সহায়তা ও সাধারণ প্রশ্ন','Help & common questions')}</Link></div></div>
    {navbar}
  </div> : navbar;
}

function Footer({home=false}:{home?:boolean}) {
  const contact = useMarketContact();
  const { t, href, params } = useMarket();
  const context = useSelectionFromPath(usePathname(), params);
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
    </nav>
    <Link className="mk-footer-contact" href={href('/contact', context)}><span><WhatsAppMark size={28}/></span><div><strong>PROBASH LINK WhatsApp</strong><small>{contact ? <bdi dir="ltr">{contact.display}</bdi> : t('সংযোগ সেটআপ বাকি','Connection setup pending')}</small></div></Link>
  </div></footer>;
}

export default function MarketShell({ children, initialTheme }: { children: React.ReactNode; initialTheme: ThemePreference }) {
  const theme = usePublicTheme(initialTheme);
  const { lang, t, params } = useMarket();
  const path = usePathname();
  return <div className="market" lang={lang} data-market-theme={theme} data-market-home={path==='/'}>
    <a className="mk-skip" href="#market-content">{t('মূল অংশে যান', 'Skip to content')}</a>
    <Header key={path + '?' + params.toString()} theme={theme} />
    <main id="market-content" tabIndex={-1}>{children}</main>
    <Footer home={path==='/'} />
  </div>;
}
