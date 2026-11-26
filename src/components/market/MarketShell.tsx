'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, BriefcaseBusiness, Building2, ChevronDown, Globe2, House, LifeBuoy, Menu, Route, Search, X } from 'lucide-react';
import { saudiServices } from './saudi-hub';
import { ClipboardList, CircleHelp, Landmark } from 'lucide-react';
import { useMarket, useMarketReady } from './navigation';
import { usePublicOfferings } from './PublicCatalog';
import { offerContext } from './catalog';
import { WhatsAppMark } from './MarketIcons';
import { useMarketContact } from './MarketContactContext';
import type { ThemePreference } from '@/components/theme/ThemeProvider';
import { usePublicTheme } from './MarketTheme';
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

// Customer header (owner, 26 Nov 2026; design spec §4.1). Business, team and company entries live in the footer.
// Saudi Hub (owner, 27 Nov 2026, superseding the 26 Nov single Medical link): one entry that opens a mega menu of the
// five pre-departure services (desktop: hover, click or keyboard; drawer: a tap expands the list). The server sets
// medicalBooking only where the Medical portal is open, so the entry never leads to a 404.
function Header({ medicalBooking, medicalFromMinor }: { medicalBooking: boolean; medicalFromMinor: number }) {
  const ready = useMarketReady();
  const { t, lang, params, href } = useMarket();
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [hub, setHub] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const motionHeader = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!motionHeader.current) return;
    return startNavbarMotion(motionHeader.current, window, motionHeader.current.closest<HTMLElement>('.mk-coordinated-header') || undefined);
  }, []);
  const router = useRouter();
  const nav = [
    { url: '/', label: t('হোম', 'Home'), Icon: House },
    { url: '/countries', label: t('দেশ', 'Countries'), Icon: Globe2 },
    { url: '/jobs', label: t('কাজ', 'Work'), Icon: BriefcaseBusiness },
    ...(medicalBooking ? [{ url: '/saudi-hub', label: t('সৌদি হাব', 'Saudi Hub'), Icon: Landmark }] : []),
    { url: '/agencies', label: t('এজেন্সি', 'Agencies'), Icon: Building2 },
    { url: '/how-it-works', label: t('যেভাবে কাজ করে', 'How it works'), Icon: Route },
    { url: '/help', label: t('সহায়তা', 'Help'), Icon: LifeBuoy },
  ];
  const section = path.split('/')[1];
  const titles: Record<string, string> = {
    jobs: t('কাজের তথ্য', 'Work information'), agencies: t('এজেন্সির তথ্য', 'Agency information'),
    countries: t('দেশের তথ্য', 'Country information'), contact: t('আলোচনা শুরু', 'Start a discussion'),
    'agency-join': t('এজেন্সির আবেদন', 'Partner application'), 'how-it-works': t('যেভাবে কাজ করে', 'How it works'),
    about: t('পরিচিতি', 'About'), help: t('সহায়তা', 'Help'), privacy: t('গোপনীয়তা', 'Privacy'), terms: t('শর্তাবলি', 'Terms'),
    // Where the Medical page is closed, its 404 still renders in this shell at /medical-booking: no Medical title then.
    ...(medicalBooking ? { 'medical-booking': t('মেডিকেল সেবা', 'Medical service'), 'saudi-hub': t('সৌদি হাব', 'Saudi Hub') } : {}),
  };
  // The narrow-screen title and back link show only for a section that has a title.
  const detailTitle = section ? titles[section] : undefined;
  const backPath = path.split('/').length > 2 ? '/' + section : '/';
  const context = useSelectionFromPath(path, params);
  const backFilters = { country: context.country, work: context.work, agency: context.agency };
  const nextLang = lang === 'bn' ? 'en' : undefined;
  const contact = useMarketContact();
  const searchIcon = <Link className="mk-icon-action" href={href('/jobs', backFilters)} aria-label={t('কাজের তথ্য খুঁজুন', 'Search work information')}><Search size={19} aria-hidden="true"/></Link>;
  const langToggle = <Link className="mk-lang" href={href(path, { ...Object.fromEntries(params), lang: nextLang })} scroll={false}
    onNavigate={event => {
      event.preventDefault();
      // A language switch keeps the header mounted (see its key in MarketShell), so close the drawer here.
      setOpen(false);
      const query = new URLSearchParams(window.location.search);
      if (nextLang) query.set('lang', nextLang);
      else query.delete('lang');
      const search = query.toString();
      router.push(path + (search ? '?' + search : ''), { scroll: false });
    }}
    aria-label={t('BN: Switch to English', 'EN: বাংলা ভাষায় দেখুন')} lang={lang === 'bn' ? 'en' : 'bn'} hrefLang={nextLang || 'bn'}>
    {/* Shows only the current language; a click switches it (BN becomes EN, EN becomes BN).
        The name starts with that visible text (SC 2.5.3) and is spoken in its own language (SC 3.1.2). */}
    <b>{lang === 'bn' ? 'BN' : 'EN'}</b>
  </Link>;
  // WhatsApp entries render only when a customer contact is configured (no dead ends).
  const whatsappLabel = t('WhatsApp-এ কথা বলুন', 'Talk on WhatsApp');
  const findWorkLabel = t('কাজ খুঁজুন', 'Find work');
  const services = medicalBooking ? saudiServices({ t, lang, href, medicalFromMinor }) : [];
  const hubCurrent = path === '/saudi-hub' || path === '/medical-booking' || path.startsWith('/saudi-hub/');
  // The hub group: its link opens the hub page; the chevron (and, from 900 px, pointing at the group) opens the panel.
  const hubGroup = <div className="mk-mega" data-open={hub} onMouseEnter={() => setHub(true)} onMouseLeave={() => setHub(false)} onBlur={event => {
    if (hub && event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setHub(false);
  }}>
    <Link href={href('/saudi-hub', backFilters)} aria-current={hubCurrent ? 'page' : undefined}><Landmark size={20} aria-hidden="true"/>{t('সৌদি হাব', 'Saudi Hub')}</Link>
    <button type="button" className="mk-mega-toggle" aria-expanded={hub} aria-controls="saudi-hub-menu" onClick={() => setHub(!hub)}
      aria-label={t('সৌদি হাবের সেবা দেখুন', 'Show the Saudi Hub services')}><ChevronDown aria-hidden="true"/></button>
    <div id="saudi-hub-menu" className="mk-mega-panel" hidden={!hub}>
      <div className="mk-mega-services">
        <p className="mk-mega-title">{t('যাত্রার ধাপ অনুযায়ী', 'In journey order')}</p>
        <ul role="list">{services.map(service => <li key={service.id}>
          <Link href={service.href} data-soon={!service.open || undefined}>
            <span className="mk-mega-icon" aria-hidden="true"><service.Icon size={20}/></span>
            <span className="mk-mega-text"><strong>{service.name}{!service.open && <small>{t('শীঘ্রই', 'Soon')}</small>}</strong><span>{service.blurb}</span></span>
            <span className="mk-mega-price">{service.price}</span>
          </Link>
        </li>)}</ul>
      </div>
      <div className="mk-mega-aside">
        <p className="mk-mega-title">{t('আপনার অর্ডার', 'Your orders')}</p>
        <ul role="list">
          <li><Link href={href('/medical/customer', { lang, view: 'orders' })}><ClipboardList size={18} aria-hidden="true"/>{t('আমার অর্ডার দেখুন', 'View my orders')}</Link></li>
          <li><Link href={href('/medical/customer', { lang, view: 'support' })}><CircleHelp size={18} aria-hidden="true"/>{t('সাহায্য নিন', 'Get help')}</Link></li>
        </ul>
        <p className="mk-mega-note">{t('সরকারি খরচ আলাদা দেখানো হয়; আমাদের সার্ভিস ফি নরমাল বা প্রিমিয়াম।', 'Official costs are shown separately; our service fee is normal or premium.')}</p>
        <Link className="mk-mega-all" href={href('/saudi-hub', backFilters)}>{t('পুরো সৌদি হাব দেখুন', 'See the whole Saudi Hub')}</Link>
      </div>
    </div>
  </div>;
  const navbar = <header ref={motionHeader} className="mk-header" data-scrolling="false" data-scrolled="false" onKeyDown={event => {
    if (event.key === 'Escape' && hub) { setHub(false); return; }
    if (event.key === 'Escape' && open) { setOpen(false); toggle.current?.focus(); }
  }} onBlur={event => {
    // Focus moved to an element outside the header (e.g. Tab past the last drawer item): close the overlay so that element
    // is not hidden beneath it. A null relatedTarget never closes it: Safari, Firefox on macOS and iPadOS do not focus a
    // clicked link or button, so closing then would drop a click on a drawer link, or reopen the drawer from the X.
    if (open && event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false);
  }}>
    <div className="mk-wrap mk-header-row" data-detail={Boolean(detailTitle)} data-medical={medicalBooking || undefined}>
      <Link className="mk-header-brand mk-wordmark" href={href('/')} aria-label={t('PROBASH LINK হোম', 'PROBASH LINK home')} aria-current={path==='/'?'page':undefined}>
        <span className="mk-brand-mark" aria-hidden="true"/>
        <span className="mk-wordmark-text" aria-hidden="true"><span>PROBASH</span> <span>LINK</span></span>
      </Link>
      {detailTitle && <div className="mk-detail-head"><Link href={href(backPath, backFilters)} aria-label={t('আগের তালিকায় ফিরুন', 'Return to the directory')}><ArrowLeft size={22} aria-hidden="true"/></Link><strong>{detailTitle}</strong></div>}
      <div className="mk-bar-actions">{searchIcon}{langToggle}</div>
      <button type="button" disabled={!ready} className="mk-menu-toggle" ref={toggle} aria-label={open ? t('মেনু বন্ধ করুন', 'Close menu') : t('মেনু খুলুন', 'Open menu')}
        aria-controls="market-nav" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? <X aria-hidden="true"/> : <Menu aria-hidden="true"/>}</button>
      <nav id="market-nav" data-open={open} aria-label={t('প্রধান মেনু', 'Main menu')}>
        {nav.map(({ url, label, Icon }) => url === '/saudi-hub' ? <React.Fragment key={url}>{hubGroup}</React.Fragment> :
          <Link key={url} className={url === '/' ? 'mk-nav-home' : undefined} href={href(url, backFilters)} aria-current={path === url || (url !== '/' && path.startsWith(url + '/')) ? 'page' : undefined}><Icon size={20} aria-hidden="true"/>{label}</Link>)}
        <div className="mk-mobile-actions">
          <Link className="pl-btn pl-btn--primary pl-btn--block" href={href('/jobs', backFilters)}><BriefcaseBusiness size={20} aria-hidden="true"/>{findWorkLabel}</Link>
          {contact && <Link className="pl-btn pl-btn--secondary pl-btn--block" href={href('/contact', backFilters)}><WhatsAppMark size={20}/>{whatsappLabel}</Link>}
        </div>
      </nav>
      <div className="mk-nav-actions">
        {searchIcon}{langToggle}
        {contact && <Link className="mk-icon-action" href={href('/contact', backFilters)} aria-label={whatsappLabel}><WhatsAppMark size={20}/></Link>}
        <Link className="pl-btn pl-btn--accent mk-find-work" href={href('/jobs', backFilters)}><BriefcaseBusiness size={18} className="mk-find-work-icon" aria-hidden="true"/>{findWorkLabel}</Link>
      </div>
    </div>
  </header>;
  // The wrapper keeps navbar-motion.ts and the homepage test contract; it adds no second bar.
  return path === '/' ? <div className="mk-coordinated-header" data-hidden="false">{navbar}</div> : navbar;
}

function Footer({ medicalPartners }: { medicalPartners: boolean }) {
  const { t, href, params } = useMarket();
  const context = useSelectionFromPath(usePathname(), params);
  // Business, team and company links (owner, 26 Nov 2026; design spec §4.3). Customer pages live in the header.
  // The diagnostic-partner application is a business entry; it shows only where that Medical page is open.
  const groups: { title: string; links: { url: string; label: string }[] }[] = [
    { title: t('এজেন্সি ও পার্টনার', 'For agencies & partners'), links: [
      { url: href('/agency-join'), label: t('এজেন্সি হিসেবে যুক্ত হোন', 'Join as an agency') },
      { url: href('/how-it-works', { tab: 'agency' }), label: t('এজেন্সির জন্য নির্দেশিকা', 'Guide for agencies') },
      ...(medicalPartners ? [{ url: '/medical/partners/apply', label: t('মেডিকেল পার্টনার হিসেবে যুক্ত হোন', 'Join as a medical partner') }] : []),
    ] },
    { title: t('টিম', 'Team'), links: [
      { url: '/login', label: t('টিম লগইন', 'Team login') },
      { url: '/app-download', label: t('স্টাফ অ্যাপ (Android)', 'Staff app (Android)') },
    ] },
    { title: t('প্রতিষ্ঠান ও নীতিমালা', 'Company & policies'), links: [
      { url: href('/about', context), label: t('পরিচিতি', 'About') },
      { url: href('/privacy', context), label: t('গোপনীয়তা', 'Privacy') },
      { url: href('/terms', context), label: t('শর্তাবলি', 'Terms') },
    ] },
  ];
  return <footer className="mk-footer">
    <div className="mk-wrap mk-footer-grid">
      <div className="mk-footer-brand">
        <Link className="mk-footer-mark" href={href('/')} aria-label={t('PROBASH LINK হোম', 'PROBASH LINK home')}><span className="mk-brand-mark" aria-hidden="true"/></Link>
        <p className="mk-footer-name"><span lang="en">Probash <span className="mk-footer-name-link">Link</span></span> - <span lang="bn">প্রবাস লিঙ্ক</span></p>
        <p className="mk-footer-tagline">{t('বৈশ্বিক নিয়োগ প্ল্যাটফর্ম', 'GLOBAL RECRUITMENT PLATFORM')}</p>
        <p className="mk-footer-about">{t('দেশ, কাজ ও এজেন্সির তথ্য এক জায়গায়।', 'Country, work and agency information in one place.')}</p>
      </div>
      {groups.map(group => <nav key={group.title} className="mk-footer-group" aria-label={group.title}>
        <h2 className="mk-footer-heading">{group.title}</h2>
        <ul>{group.links.map(({ url, label }) => <li key={url}><Link href={url}>{label}</Link></li>)}</ul>
      </nav>)}
    </div>
    <div className="mk-wrap mk-footer-base"><p>© PROBASH LINK</p></div>
  </footer>;
}

// medicalBooking and medicalPartners come from the server (PublicMarketLayout): true only where those Medical pages are open.
// medicalFromMinor is the Medical service's lowest total, quoted in the Saudi Hub menu.
export default function MarketShell({ children, initialTheme, medicalBooking = false, medicalPartners = false, medicalFromMinor = 0 }: {
  children: React.ReactNode; initialTheme: ThemePreference; medicalBooking?: boolean; medicalPartners?: boolean; medicalFromMinor?: number;
}) {
  const theme = usePublicTheme(initialTheme);
  const { lang, t, params } = useMarket();
  const path = usePathname();
  // Navigating remounts the header, which closes the drawer. The language is left out of the key, so a BN/EN switch
  // re-renders the header in place and keyboard focus stays on the language toggle.
  const navQuery = new URLSearchParams(params);
  navQuery.delete('lang');
  // The document title and Next's route announcer sit outside .market, so <html> takes the page language too
  // (WCAG 3.1.1). The cleanup restores the root layout's value when the visitor leaves the public pages.
  useEffect(() => {
    const root = document.documentElement, previous = root.lang;
    root.lang = lang;
    return () => { root.lang = previous; };
  }, [lang]);
  return <div className="market" lang={lang} data-market-theme={theme} data-market-home={path==='/'}>
    <a className="mk-skip" href="#market-content">{t('মূল অংশে যান', 'Skip to content')}</a>
    <Header key={path + '?' + navQuery.toString()} medicalBooking={medicalBooking} medicalFromMinor={medicalFromMinor} />
    <main id="market-content" tabIndex={-1}>{children}</main>
    <Footer medicalPartners={medicalPartners} />
  </div>;
}
