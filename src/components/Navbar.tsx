"use client";

import Link from 'next/link';
import {useCachedDisplayUser} from '@/components/session/useCachedDisplayUser';
import Image from 'next/image';
import { useState, useEffect, useCallback, useId, useRef, type FocusEvent } from "react";
import { usePathname } from 'next/navigation';

type DesktopMenu = 'ai' | 'visa' | 'offices';

const Navbar = () => {
  // === স্টেটস ===
  const[isVisaOpen, setIsVisaOpen] = useState(false);
  const[isAIOpen, setIsAIOpen] = useState(false);
  const[isBranchOpen, setIsBranchOpen] = useState(false);
  const[mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const[mobileVisaOpen, setMobileVisaOpen] = useState(false);
  const[mobileAIOpen, setMobileAIOpen] = useState(false);
  const[mobileBranchOpen, setMobileBranchOpen] = useState(false);
  const {user:currentUser}=useCachedDisplayUser();
  const[isScrolled, setIsScrolled] = useState(false);
  const [desktopOffset, setDesktopOffset] = useState(0);
  const pathname = usePathname();
  const menuId = useId();
  const navRef = useRef<HTMLElement>(null);
  const brandRef = useRef<HTMLAnchorElement>(null);
  const aiTrigger = useRef<HTMLButtonElement>(null);
  const visaTrigger = useRef<HTMLButtonElement>(null);
  const officesTrigger = useRef<HTMLButtonElement>(null);
  const mobileTrigger = useRef<HTMLButtonElement>(null);
  const activatedDesktop = useRef<DesktopMenu|null>(null);

  const closeDesktop = useCallback((menu?: DesktopMenu) => {
    if (!menu || menu === 'ai') setIsAIOpen(false);
    if (!menu || menu === 'visa') setIsVisaOpen(false);
    if (!menu || menu === 'offices') setIsBranchOpen(false);
    if (!menu || activatedDesktop.current === menu) activatedDesktop.current = null;
  }, []);
  const closeMobile = useCallback(() => {
    setMobileMenuOpen(false);
    setMobileAIOpen(false);
    setMobileVisaOpen(false);
    setMobileBranchOpen(false);
  }, []);
  const closeMenus = useCallback(() => { closeDesktop(); closeMobile(); }, [closeDesktop, closeMobile]);
  const alignDesktop = useCallback((menu: DesktopMenu) => {
    const trigger = menu === 'ai' ? aiTrigger.current : menu === 'visa' ? visaTrigger.current : officesTrigger.current;
    const box = trigger?.parentElement?.getBoundingClientRect();
    if (!box) return;
    const width = menu === 'offices' ? 256 : 850;
    const centeredLeft = box.left + box.width / 2 - width / 2;
    const visibleLeft = Math.max(16, Math.min(centeredLeft, window.innerWidth - width - 16));
    setDesktopOffset(visibleLeft - centeredLeft);
  }, []);
  const openDesktop = useCallback((menu: DesktopMenu|null) => {
    if (menu) alignDesktop(menu);
    setIsAIOpen(menu === 'ai');
    setIsVisaOpen(menu === 'visa');
    setIsBranchOpen(menu === 'offices');
    if (activatedDesktop.current !== menu) activatedDesktop.current = null;
  }, [alignDesktop]);
  const hoverDesktop = (menu: DesktopMenu) => {
    const active = document.activeElement;
    // A pointer passing another trigger must not remove a keyboard-focused link.
    if ((menu !== 'ai' && isAIOpen && aiTrigger.current?.parentElement?.contains(active)) ||
        (menu !== 'visa' && isVisaOpen && visaTrigger.current?.parentElement?.contains(active)) ||
        (menu !== 'offices' && isBranchOpen && officesTrigger.current?.parentElement?.contains(active))) return;
    openDesktop(menu);
  };
  const toggleDesktop = (menu: DesktopMenu, open: boolean, keyboard: boolean) => {
    const next = (keyboard ? open : activatedDesktop.current === menu) ? null : menu;
    openDesktop(next);
    activatedDesktop.current = next;
  };
  const leaveDesktop = (menu: DesktopMenu, wrapper: HTMLElement) => {
    if (activatedDesktop.current !== menu && !wrapper.contains(document.activeElement)) closeDesktop(menu);
  };
  const blurDesktop = (menu: DesktopMenu, event: FocusEvent<HTMLElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget as Node|null)) closeDesktop(menu);
  };

  useEffect(() => {
    if (!isAIOpen && !isVisaOpen && !isBranchOpen && !mobileMenuOpen) return;
    const outside = (event: PointerEvent) => {
      if (!navRef.current?.contains(event.target as Node|null)) closeMenus();
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      const focusInNavigation = navRef.current?.contains(document.activeElement);
      const trigger = mobileMenuOpen ? mobileTrigger.current : isAIOpen ? aiTrigger.current : isVisaOpen ? visaTrigger.current : officesTrigger.current;
      closeMenus();
      if (focusInNavigation) {
        event.preventDefault();
        trigger?.focus();
      }
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    const resize = () => {
      if (isAIOpen || isVisaOpen || isBranchOpen) alignDesktop(isAIOpen ? 'ai' : isVisaOpen ? 'visa' : 'offices');
    };
    window.addEventListener('resize', resize);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
      window.removeEventListener('resize', resize);
    };
  }, [isAIOpen, isVisaOpen, isBranchOpen, mobileMenuOpen, closeMenus, alignDesktop]);

  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 1024px)');
    const resize = () => {
      const hadFocus = navRef.current?.contains(document.activeElement);
      closeMenus();
      if (hadFocus) (desktop.matches ? brandRef.current : mobileTrigger.current)?.focus();
    };
    desktop.addEventListener('change', resize);
    return () => desktop.removeEventListener('change', resize);
  }, [closeMenus]);

  // === স্ক্রল ডিটেকশন ===
  useEffect(() => {
    const handleScroll = () => setIsScrolled(window.scrollY > 20);
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  },[]);

  const [previousPath,setPreviousPath]=useState(pathname);
  if(previousPath!==pathname){setPreviousPath(pathname);setIsAIOpen(false);setIsVisaOpen(false);setIsBranchOpen(false);setMobileMenuOpen(false);setMobileAIOpen(false);setMobileVisaOpen(false);setMobileBranchOpen(false);}
  useEffect(()=>{activatedDesktop.current=null;},[pathname]);

  // 🚀 ডাইনামিক ড্যাশবোর্ড রাউটিং লজিক (Main Staff vs Remote/Agent Staff)
  const getDashboardUrl = () => {
      if (!currentUser) return "/login";
      if (currentUser.role === "Remote Staff" || currentUser.role === "Agent" || currentUser.is_remote) {
          return "/remote/dashboard";
      }
      return "/management/dashboard";
  };

  const dashboardLink = getDashboardUrl();

  // === AI Services ডাটা ===
  const aiCategories =[
    {
      title: "Tracking & Verify",
      icon: "🔍",
      bg: "bg-surface-green-50",
      text: "text-ink-green-600",
      services:[
        { name: "Smart Tracking", href: "/smart-tracking" }
      ]
    },
    // Keep only published tools here. Unpublished ideas must not appear as
    // clickable links that lead to a 404 page.
  ];

  // === Visa Services ডাটা ===
  const visaRegions =[
    {
      region: "Middle East", icon: "🏜️", bg: "bg-surface-orange-50", text: "text-ink-orange-600",
      countries:[
        { name: "Saudi Arabia", href: "/services/saudi-arabia" },
        { name: "Dubai (UAE)", href: "/services/dubai" },
        { name: "Qatar", href: "/services/qatar" },
        { name: "Oman", href: "/services/oman" },
        { name: "Kuwait", href: "/services/kuwait" },
        { name: "Bahrain", href: "/services/bahrain" }
      ]
    },
    {
      region: "Asia Pacific", icon: "🌏", bg: "bg-surface-blue-50", text: "text-ink-blue-600",
      countries:[
        { name: "Malaysia", href: "/services/malaysia" },
        { name: "Singapore", href: "/services/singapore" },
        { name: "South Korea", href: "/services/south-korea" },
        { name: "Maldives", href: "/services/maldives" },
        { name: "Brunei", href: "/services/brunei" },
        { name: "Laos", href: "/services/laos" }
      ]
    },
    {
      region: "Europe", icon: "🏰", bg: "bg-surface-purple-50", text: "text-ink-purple-600",
      countries:[
        { name: "Italy", href: "/services/italy" },
        { name: "Romania", href: "/services/romania" },
        { name: "Poland", href: "/services/poland" }
      ]
    }
  ];

  return (
    <nav
      ref={navRef}
      aria-label="Main navigation"
      onClickCapture={event => { if ((event.target as Element).closest('a')) closeMenus(); }}
      onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget as Node|null)) closeMenus(); }}
      className={`fixed w-full top-0 z-50 font-sans transition-all duration-300 border-b
      ${isScrolled ? "bg-surface-white/90 backdrop-blur-md shadow-md border-line-gray-200 py-2" : "bg-surface-white border-transparent py-4"}`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center h-16">

          {/* === ১. লোগো === */}
          <div className="flex-shrink-0 flex items-center">
            <Link ref={brandRef} href="/" className="flex flex-col items-start gap-1 cursor-pointer group">
              <Image
                src="/images/logo.png"
                alt="AL ISLAH Logo"
                width={160}
                height={55}
                className="h-10 w-auto sm:h-12 object-contain transition-transform group-hover:scale-105"
                priority
              />
              <span className="text-[10px] font-bold tracking-wider text-ink-slate-700">PROBASHLINK</span>
            </Link>
          </div>

          {/* === ২. ডেস্কটপ মেনু === */}
          <div className="hidden lg:flex items-center space-x-1">

            {/* AI Services Mega Menu */}
            <div className="relative group px-2 py-4" onMouseEnter={() => hoverDesktop('ai')} onMouseLeave={event => leaveDesktop('ai', event.currentTarget)} onBlur={event => blurDesktop('ai', event)}>
              <button type="button" ref={aiTrigger} aria-expanded={isAIOpen} aria-controls={`${menuId}-desktop-ai`} onClick={event => toggleDesktop('ai', isAIOpen, event.detail === 0)} className="flex items-center gap-1 px-4 py-2 text-sm font-semibold text-ink-gray-700 hover:text-ink-blue-600 rounded-lg hover:bg-surface-gray-50 transition group-hover:bg-surface-blue-50 group-hover:text-ink-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
                <span className="text-ink-blue-600">✨ AI Services</span>
                <svg aria-hidden="true" className={`w-4 h-4 transition-transform duration-200 ${isAIOpen ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
              </button>

              {isAIOpen && (
                <div id={`${menuId}-desktop-ai`} style={{ marginLeft: desktopOffset }} className="absolute top-full left-1/2 -translate-x-1/2 w-[850px] bg-surface-white shadow-2xl border border-line-gray-100 rounded-2xl p-6 grid grid-cols-3 gap-6 animate-in fade-in slide-in-from-top-3 z-50 ring-1 ring-black/5">
                  <div style={{ marginLeft: -desktopOffset }} className="absolute -top-2 left-1/2 -translate-x-1/2 w-4 h-4 bg-surface-white border-t border-l border-line-gray-100 rotate-45"></div>
                  {aiCategories.map((category, idx) => (
                    <div key={idx} className="relative z-10">
                      <div className={`flex items-center gap-3 mb-4 p-3 rounded-xl ${category.bg}`}>
                         <span className="text-2xl">{category.icon}</span>
                         <h4 className={`font-bold text-sm uppercase tracking-wide ${category.text}`}>{category.title}</h4>
                      </div>
                      <ul className="space-y-1">
                        {category.services.map((s, i) => (
                          <li key={i}>
                            <Link href={s.href} className="flex items-center justify-between px-3 py-2 rounded-lg text-sm text-ink-gray-600 hover:text-ink-blue-700 hover:bg-surface-blue-50 transition group">
                                {s.name}
                                <span className="opacity-0 group-hover:opacity-100 text-ink-blue-700 transition-opacity">→</span>
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Visa Services Mega Menu */}
            <div className="relative group px-2 py-4" onMouseEnter={() => hoverDesktop('visa')} onMouseLeave={event => leaveDesktop('visa', event.currentTarget)} onBlur={event => blurDesktop('visa', event)}>
              <button type="button" ref={visaTrigger} aria-expanded={isVisaOpen} aria-controls={`${menuId}-desktop-visa`} onClick={event => toggleDesktop('visa', isVisaOpen, event.detail === 0)} className="flex items-center gap-1 px-4 py-2 text-sm font-semibold text-ink-gray-700 hover:text-ink-blue-600 rounded-lg hover:bg-surface-gray-50 transition group-hover:bg-surface-blue-50 group-hover:text-ink-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
                Visa Services
                <svg aria-hidden="true" className={`w-4 h-4 transition-transform duration-200 ${isVisaOpen ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
              </button>

              {isVisaOpen && (
                <div id={`${menuId}-desktop-visa`} style={{ marginLeft: desktopOffset }} className="absolute top-full left-1/2 -translate-x-1/2 w-[850px] bg-surface-white shadow-2xl border border-line-gray-100 rounded-2xl p-6 grid grid-cols-3 gap-6 animate-in fade-in slide-in-from-top-3 z-50 ring-1 ring-black/5">
                  <div style={{ marginLeft: -desktopOffset }} className="absolute -top-2 left-1/2 -translate-x-1/2 w-4 h-4 bg-surface-white border-t border-l border-line-gray-100 rotate-45"></div>
                  {visaRegions.map((region, idx) => (
                    <div key={idx} className="relative z-10">
                      <div className={`flex items-center gap-3 mb-4 p-3 rounded-xl ${region.bg}`}>
                         <span className="text-2xl">{region.icon}</span>
                         <h4 className={`font-bold text-sm uppercase tracking-wide ${region.text}`}>{region.region}</h4>
                      </div>
                      <ul className="space-y-1">
                        {region.countries.map((c, i) => (
                          <li key={i}>
                            <Link href={c.href} className="flex items-center justify-between px-3 py-2 rounded-lg text-sm text-ink-gray-600 hover:text-ink-blue-700 hover:bg-surface-blue-50 transition group">
                                {c.name}
                                <span className="opacity-0 group-hover:opacity-100 text-ink-blue-700 transition-opacity">→</span>
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* 🚀 NEW: Our Offices Dropdown Menu */}
            <div className="relative group px-2 py-4" onMouseEnter={() => hoverDesktop('offices')} onMouseLeave={event => leaveDesktop('offices', event.currentTarget)} onBlur={event => blurDesktop('offices', event)}>
              <button type="button" ref={officesTrigger} aria-expanded={isBranchOpen} aria-controls={`${menuId}-desktop-offices`} onClick={event => toggleDesktop('offices', isBranchOpen, event.detail === 0)} className="flex items-center gap-1 px-4 py-2 text-sm font-semibold text-ink-gray-700 hover:text-ink-blue-600 rounded-lg hover:bg-surface-gray-50 transition group-hover:bg-surface-blue-50 group-hover:text-ink-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
                Our Offices
                <svg aria-hidden="true" className={`w-4 h-4 transition-transform duration-200 ${isBranchOpen ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
              </button>

              {isBranchOpen && (
                <div id={`${menuId}-desktop-offices`} style={{ marginLeft: desktopOffset }} className="absolute top-full left-1/2 -translate-x-1/2 w-64 bg-surface-white shadow-2xl border border-line-gray-100 rounded-2xl p-3 flex flex-col gap-1 animate-in fade-in slide-in-from-top-3 z-50 ring-1 ring-black/5">
                  <div style={{ marginLeft: -desktopOffset }} className="absolute -top-2 left-1/2 -translate-x-1/2 w-4 h-4 bg-surface-white border-t border-l border-line-gray-100 rotate-45"></div>
                  <Link href="/khilkhet" className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-bold text-ink-gray-700 hover:text-ink-blue-700 hover:bg-surface-blue-50 transition group">
                    <span className="text-xl">🇧🇩</span>
                    Khilkhet Office-BD
                  </Link>
                  <Link href="/paltan" className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-bold text-ink-gray-700 hover:text-ink-blue-700 hover:bg-surface-blue-50 transition group">
                    <span className="text-xl">🇧🇩</span>
                    Paltan Office-BD
                  </Link>
                  <Link href="/ksa" className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-bold text-ink-gray-700 hover:text-ink-green-700 hover:bg-surface-green-50 transition group">
                    <span className="text-xl">🇸🇦</span>
                    Riyadh Office-KSA
                  </Link>
                </div>
              )}
            </div>

            <Link href="/company/about" className="px-4 py-2 text-sm font-semibold text-ink-gray-700 hover:text-ink-blue-600 rounded-lg hover:bg-surface-gray-50 transition">
                About
            </Link>
            <Link href="/company/reviews" className="px-4 py-2 text-sm font-semibold text-ink-gray-700 hover:text-ink-blue-600 rounded-lg hover:bg-surface-gray-50 transition">
                Reviews
            </Link>
            <Link href="/company/careers" className="px-4 py-2 text-sm font-semibold text-ink-gray-700 hover:text-ink-blue-600 rounded-lg hover:bg-surface-gray-50 transition">
                Careers
            </Link>
          </div>

          {/* === ৩. অ্যাকশন বাটন === */}
          <div className="hidden lg:flex items-center gap-3">
            {currentUser ? (
                // 🎯 ডাইনামিক রাউট (লগড-ইন ইউজারদের জন্য)
                <Link href={dashboardLink} className="flex items-center gap-3 bg-surface-white pl-1 pr-4 py-1 rounded-full border border-line-gray-200 hover:border-line-blue-200 hover:shadow-md transition group">
                    <div className="w-9 h-9 rounded-full bg-gradient-to-br from-action-blue-500 to-action-indigo-600 text-white flex items-center justify-center font-bold text-lg uppercase shadow-sm group-hover:scale-105 transition-transform">
                        {currentUser.name?.charAt(0) || 'U'}
                    </div>
                    <div className="text-left">
                        <p className="text-xs print:text-[10px] text-ink-gray-600 font-bold uppercase tracking-wider leading-tight">Dashboard</p>
                        <p className="text-sm font-bold text-ink-gray-800 leading-tight group-hover:text-ink-blue-600 transition-colors">My Profile</p>
                    </div>
                </Link>
            ) : (
                // 🚀 NEW: Login Button (For desktop)
                <Link href="/login" className="bg-action-blue-600 text-white px-6 py-2.5 rounded-full font-bold text-sm hover:bg-blue-700 hover:shadow-lg hover:shadow-line-blue-200 transition-all active:scale-95 flex items-center gap-2">
                    <svg aria-hidden="true" className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" /></svg>
                    <span>Login</span>
                </Link>
            )}
          </div>

          {/* মোবাইল টগল */}
          <div className="lg:hidden flex items-center">
            <button
                type="button"
                ref={mobileTrigger}
                aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
                aria-expanded={mobileMenuOpen}
                aria-controls={`${menuId}-mobile`}
                onClick={() => { closeDesktop(); if (mobileMenuOpen) closeMobile(); else setMobileMenuOpen(true); }}
                className="p-2 rounded-lg text-ink-gray-600 hover:bg-surface-gray-100 transition active:scale-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
            >
              {mobileMenuOpen ? (
                <svg aria-hidden="true" className="w-7 h-7" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
              ) : (
                <svg aria-hidden="true" className="w-7 h-7" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" /></svg>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* === মোবাইল মেনু === */}
      {mobileMenuOpen && (
        <div id={`${menuId}-mobile`} className="lg:hidden absolute inset-x-0 top-full h-[calc(100dvh-100%)] bg-surface-white z-40 overflow-y-auto animate-in slide-in-from-right-10 duration-300">
          <div className="px-4 py-6 space-y-2 pb-20">

            {/* 🎯 প্রোফাইল বাটন (লগড-ইন মোবাইল ইউজারদের জন্য) */}
            {currentUser && (
                <Link href={dashboardLink} onClick={closeMobile}>
                    <div className="flex items-center gap-4 bg-surface-blue-50 p-4 rounded-2xl border border-line-blue-100 mb-6">
                        <div className="w-12 h-12 rounded-full bg-action-blue-600 text-white flex items-center justify-center font-bold text-xl uppercase shadow-md">
                            {currentUser.name?.charAt(0) || 'U'}
                        </div>
                        <div>
                            <p className="font-bold text-ink-gray-900 text-lg">{currentUser.name}</p>
                            <p className="text-xs text-ink-blue-700 font-medium">Access Dashboard →</p>
                        </div>
                    </div>
                </Link>
            )}

            <div className="space-y-1">

                {/* AI Services Accordion (মোবাইল) */}
                <div className="rounded-xl overflow-hidden">
                    <button
                        type="button"
                        aria-expanded={mobileAIOpen}
                        aria-controls={`${menuId}-mobile-ai`}
                        onClick={() => setMobileAIOpen(!mobileAIOpen)}
                        className={`w-full flex justify-between items-center px-4 py-3 font-bold transition focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-blue-600 ${mobileAIOpen ? 'bg-surface-indigo-50 text-ink-indigo-700' : 'text-ink-gray-800 hover:bg-surface-gray-50'}`}
                    >
                        <span className="flex items-center gap-2">✨ AI Services (New)</span>
                        <svg aria-hidden="true" className={`w-4 h-4 transition-transform ${mobileAIOpen ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>
                    </button>

                    {mobileAIOpen && (
                        <div id={`${menuId}-mobile-ai`} className="bg-surface-gray-50 px-4 py-4 space-y-6 border-t border-line-gray-100">
                            {aiCategories.map((category, idx) => (
                                <div key={idx}>
                                    <p className={`text-xs font-extrabold uppercase mb-3 flex items-center gap-2 ${category.text}`}>
                                        <span className="text-lg">{category.icon}</span> {category.title}
                                    </p>
                                    <div className="flex flex-col gap-2">
                                        {category.services.map((s, i) => (
                                            <Link key={i} href={s.href} className="text-sm text-ink-gray-700 bg-surface-white px-3 py-2.5 rounded-lg border border-line-gray-100 shadow-sm flex justify-between items-center hover:bg-surface-indigo-50" onClick={closeMobile}>
                                                {s.name} <span className="text-ink-indigo-400">→</span>
                                            </Link>
                                        ))}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                {/* Visa Services Accordion (মোবাইল) */}
                <div className="rounded-xl overflow-hidden mt-2">
                    <button
                        type="button"
                        aria-expanded={mobileVisaOpen}
                        aria-controls={`${menuId}-mobile-visa`}
                        onClick={() => setMobileVisaOpen(!mobileVisaOpen)}
                        className={`w-full flex justify-between items-center px-4 py-3 font-bold transition focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-blue-600 ${mobileVisaOpen ? 'bg-surface-blue-50 text-ink-blue-600' : 'text-ink-gray-700 hover:bg-surface-gray-50'}`}
                    >
                        <span className="flex items-center gap-2">🌍 Visa Services</span>
                        <svg aria-hidden="true" className={`w-4 h-4 transition-transform ${mobileVisaOpen ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>
                    </button>

                    {mobileVisaOpen && (
                        <div id={`${menuId}-mobile-visa`} className="bg-surface-gray-50 px-4 py-4 space-y-6 border-t border-line-gray-100">
                            {visaRegions.map((region, idx) => (
                                <div key={idx}>
                                    <p className={`text-xs font-extrabold uppercase mb-3 flex items-center gap-2 ${region.text}`}>
                                        <span className="text-lg">{region.icon}</span> {region.region}
                                    </p>
                                    <div className="grid grid-cols-2 gap-2">
                                        {region.countries.map((c, i) => (
                                            <Link key={i} href={c.href} className="text-sm text-ink-gray-600 bg-surface-white px-3 py-2 rounded border border-line-gray-100 text-center shadow-sm" onClick={closeMobile}>
                                                {c.name}
                                            </Link>
                                        ))}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                {/* 🚀 NEW: Our Offices Accordion (মোবাইল) */}
                <div className="rounded-xl overflow-hidden mt-2">
                    <button
                        type="button"
                        aria-expanded={mobileBranchOpen}
                        aria-controls={`${menuId}-mobile-offices`}
                        onClick={() => setMobileBranchOpen(!mobileBranchOpen)}
                        className={`w-full flex justify-between items-center px-4 py-3 font-bold transition focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-blue-600 ${mobileBranchOpen ? 'bg-surface-blue-50 text-ink-blue-600' : 'text-ink-gray-700 hover:bg-surface-gray-50'}`}
                    >
                        <span className="flex items-center gap-2">🏢 Our Offices</span>
                        <svg aria-hidden="true" className={`w-4 h-4 transition-transform ${mobileBranchOpen ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>
                    </button>

                    {mobileBranchOpen && (
                        <div id={`${menuId}-mobile-offices`} className="bg-surface-gray-50 px-4 py-3 space-y-2 border-t border-line-gray-100">
                            <Link href="/khilkhet" className="flex items-center gap-3 text-sm font-bold text-ink-gray-700 bg-surface-white px-4 py-3 rounded-xl border border-line-gray-100 shadow-sm hover:bg-surface-blue-50 hover:text-ink-blue-700 transition" onClick={closeMobile}>
                                <span className="text-xl">🇧🇩</span> Khilkhet Office-BD
                            </Link>
                            <Link href="/paltan" className="flex items-center gap-3 text-sm font-bold text-ink-gray-700 bg-surface-white px-4 py-3 rounded-xl border border-line-gray-100 shadow-sm hover:bg-surface-blue-50 hover:text-ink-blue-700 transition" onClick={closeMobile}>
                                <span className="text-xl">🇧🇩</span> Paltan Office-BD
                            </Link>
                            <Link href="/ksa" className="flex items-center gap-3 text-sm font-bold text-ink-gray-700 bg-surface-white px-4 py-3 rounded-xl border border-line-gray-100 shadow-sm hover:bg-surface-green-50 hover:text-ink-green-700 transition" onClick={closeMobile}>
                                <span className="text-xl">🇸🇦</span> Riyadh Office-KSA
                            </Link>
                        </div>
                    )}
                </div>

                <Link href="/company/about" className="block px-4 py-3 rounded-xl font-bold text-ink-gray-700 hover:bg-surface-gray-50 hover:text-ink-blue-600 transition" onClick={closeMobile}>
                    🏢 About Us
                </Link>
                <Link href="/company/reviews" className="block px-4 py-3 rounded-xl font-bold text-ink-gray-700 hover:bg-surface-gray-50 hover:text-ink-blue-600 transition" onClick={closeMobile}>
                    ⭐ Reviews
                </Link>
                <Link href="/company/careers" className="block px-4 py-3 rounded-xl font-bold text-ink-gray-700 hover:bg-surface-gray-50 hover:text-ink-blue-600 transition" onClick={closeMobile}>
                    💼 Careers
                </Link>
            </div>

            {/* 🚀 NEW: Mobile Login Button */}
            {!currentUser && (
                <div className="pt-8 px-4">
                    <Link href="/login" onClick={closeMobile} className="w-full bg-action-blue-600 text-white py-3.5 rounded-xl font-bold shadow-lg shadow-line-blue-200 active:scale-95 transition flex items-center justify-center gap-2">
                        <svg aria-hidden="true" className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" /></svg>
                        Login
                    </Link>
                </div>
            )}
          </div>
        </div>
      )}
    </nav>
  );
};

export default Navbar;
