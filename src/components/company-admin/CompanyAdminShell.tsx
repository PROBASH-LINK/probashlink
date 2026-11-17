'use client';
import NotificationBell from '@/components/notifications/NotificationCenter';
import ProbashLinkBrand from '@/components/branding/ProbashLinkBrand';

import Image from 'next/image';
import Link from 'next/link';
import {usePathname,useSearchParams} from 'next/navigation';
import {useCallback,useEffect,useRef,useState,type ReactNode,type RefObject} from 'react';
import {ArrowUpRight,BriefcaseBusiness,Building2,CalendarDays,ChevronDown,ChevronRight,ContactRound,FileText,LayoutDashboard,LogOut,Menu,MessagesSquare,Monitor,Moon,MoreHorizontal,Receipt,Search,ShieldCheck,Sun,Users,Wallet,Workflow,Wrench,X,type LucideIcon} from 'lucide-react';
import {useTheme} from '@/components/theme/ThemeProvider';
import {DashboardScope} from '@/components/command-center/DashboardScope';
import type {ManagementProfile,NavigationCounts} from '@/components/command-center/ManagementNavigation';
import {companies,companyDetails,companyLabels,type CompanyId} from '@/lib/companies/catalog';
import {CompanyAdminRuntimeProvider} from './CompanyAdminRuntime';
import {useCompanyAdminLanguage} from './CompanyAdminPreferences';
import {activeCompanyAdminPage,companyAdminBadge,companyAdminHref,companyAdminNavigation,type CompanyAdminEntry,type CompanyAdminIcon,type CompanyAdminPage} from './navigation';
import s from './shell.module.css';

const icons:Record<CompanyAdminIcon,LucideIcon>={overview:LayoutDashboard,leads:MessagesSquare,passports:ContactRound,workflow:Workflow,receipts:Receipt,services:BriefcaseBusiness,reports:FileText,staff:Users,categories:BriefcaseBusiness,office:Wallet,tools:Wrench,profile:ContactRound,followups:CalendarDays};
const copy={
  bn:{workspace:'কোম্পানি ওয়ার্কস্পেস',admin:'কোম্পানি অ্যাডমিন',nav:'প্রধান মেনু',more:'আরও',extra:'আরও সুবিধা',scope:'শুধু এই কোম্পানির কাজ ও তথ্য',account:'আমার অ্যাকাউন্ট',close:'বন্ধ করুন',menu:'সব মেনু',search:'মেনু খুঁজুন',searchPlaceholder:'লিড, পাসপোর্ট, রসিদ…',noMatches:'কোনো মেনু পাওয়া যায়নি।',light:'লাইট মোড',dark:'ডার্ক মোড',system:'ডিভাইসের theme অনুসরণ',signOut:'সাইন আউট',profile:'আমার প্রোফাইল',skip:'মূল কনটেন্টে যান',alerts:'ফলো-আপ দেখুন',website:'কোম্পানির ওয়েবসাইট খুলুন',language:'মেনুর ভাষা',leadsCount:'মনোযোগ প্রয়োজন এমন কাজ',passportCount:'এই মাসের পাসপোর্ট',receiptCount:'অপেক্ষমাণ রসিদ',unknownPage:'কোম্পানির কাজ',mobileLeads:'ইনবক্স',mobilePassports:'পাসপোর্ট',staffNote:'স্টাফ তালিকা দেখা যায়; অ্যাক্সেস পরিচালনা করেন Master।'},
  en:{workspace:'Company workspace',admin:'Company Admin',nav:'WORKSPACE',more:'More',extra:'EXPLORE',scope:'Your company’s work and records',account:'My account',close:'Close',menu:'Workspace menu',search:'Search menus',searchPlaceholder:'Leads, passports, receipts…',noMatches:'No matching menus.',light:'Light mode',dark:'Dark mode',system:'Follow device theme',signOut:'Sign out',profile:'My profile',skip:'Skip to main content',alerts:'Review follow-ups',website:'Open company website',language:'Navigation language',leadsCount:'items needing attention',passportCount:'passports this month',receiptCount:'pending receipts',unknownPage:'Company work',mobileLeads:'Inbox',mobilePassports:'Passports',staffNote:'View the staff directory. Master manages staff access.'},
} as const;
type CopyKey=keyof typeof copy.bn;
export type CompanyAdminShellProps={profile:ManagementProfile;onSignOut:()=>void;children:ReactNode;company?:CompanyId;counts:NavigationCounts;activePage?:CompanyAdminPage};

export default function CompanyAdminShell({profile,onSignOut,children,company='alislah',counts,activePage}:CompanyAdminShellProps){
  const {language,setLanguage}=useCompanyAdminLanguage();
  const {theme,setPreference}=useTheme();
  const pathname=usePathname(),params=useSearchParams();
  const t=(key:CopyKey)=>copy[language][key];
  const navigation=companyAdminNavigation(company,profile.role);
  const allEntries=[...navigation.core,...navigation.extra];
  const mobilePages=company==='alislah'?['today','passports','leads']:['today','workflow','leads'];
  // The dev preview has its own URL. Real matched company routes take priority.
  const active=activeCompanyAdminPage(company,pathname,params)??activePage??null;
  const current=allEntries.find(entry=>entry.id===active);
  const moreActive=active!==null&&!navigation.core.some(entry=>entry.id===active);
  const companyName=companyLabels[company];
  const logo=company==='alislah'?'/images/logo.png':companyDetails[company].logo;
  const homeHref=companyAdminHref(company,'today')!;
  const profileHref=companyAdminHref(company,'profile');
  const websiteHref=company==='alislah'?'/':company==='mahmuda'?'/mahmuda':company==='ayman'?'https://flyayman.com':null;
  const affiliation=company==='mahmuda'||company==='ayman'?companyDetails[company].affiliation:companies[company].license;
  const moreDialog=useRef<HTMLDialogElement>(null),accountDialog=useRef<HTMLDialogElement>(null),searchDialog=useRef<HTMLDialogElement>(null);
  const searchInput=useRef<HTMLInputElement>(null);
  const [search,setSearch]=useState('');
  const [accountsOpen,setAccountsOpen]=useState(true);
  const closeDialogs=useCallback(()=>{moreDialog.current?.close();accountDialog.current?.close();searchDialog.current?.close();},[]);
  const openDialog=(dialog:RefObject<HTMLDialogElement|null>)=>{
    closeDialogs();
    dialog.current?.showModal();
    if(dialog===searchDialog)searchInput.current?.focus();
  };
  const query=params.toString();
  useEffect(()=>{closeDialogs();},[pathname,query,closeDialogs]);
  useEffect(()=>{
    const shortcut=(event:KeyboardEvent)=>{
      if(!(event.metaKey||event.ctrlKey)||event.key.toLowerCase()!=='k')return;
      event.preventDefault();
      if(searchDialog.current?.open){searchDialog.current.close();return;}
      moreDialog.current?.close();accountDialog.current?.close();searchDialog.current?.showModal();searchInput.current?.focus();
    };
    window.addEventListener('keydown',shortcut);
    return()=>window.removeEventListener('keydown',shortcut);
  },[]);
  const format=(value:number)=>value.toLocaleString(language==='bn'?'bn-BD':'en-GB');
  const badge=(entry:CompanyAdminEntry)=>{
    const count=companyAdminBadge(entry.id,counts);
    if(count===null||count===0)return null;
    const description=entry.id==='passports'?t('passportCount'):entry.id==='receipts'?t('receiptCount'):t('leadsCount');
    return <span className={s.count} aria-label={`${format(count)} ${description}`} title={`${format(count)} ${description}`}>{format(count)}</span>;
  };
  const navLink=(entry:CompanyAdminEntry)=>{
    const Icon=icons[entry.icon];
    return <Link key={entry.id} href={entry.href} prefetch={false} className={s.navLink} aria-current={entry.id===active?'page':undefined} onClick={closeDialogs}><Icon size={19} aria-hidden="true"/><span>{entry[language]}</span>{badge(entry)}</Link>;
  };
  const coreNavigation=()=>navigation.core.map(entry=>{
    if(company!=='alislah')return navLink(entry);
    if(entry.id==='clearance')return null;
    if(entry.id!=='receipts')return navLink(entry);
    return <div key="accounts"><button type="button" className={s.navLink} aria-expanded={accountsOpen} onClick={()=>setAccountsOpen(value=>!value)}><Receipt size={19}/><span>ACCOUNTS</span><ChevronDown size={15}/></button>{accountsOpen&&<div className={s.accountsSubmenu}>{navigation.core.filter(item=>item.id==='receipts'||item.id==='clearance').map(navLink)}</div>}</div>;
  });
  const companyCard=<div className={s.companyCard}><span className={s.companyLogo}><Image src={logo} alt="" width={36} height={36}/></span><div><strong>{companyName}</strong><small>{t('admin')}</small></div></div>;
  const dialogHeader=(title:string,id:string,ref:RefObject<HTMLDialogElement|null>)=><header className={s.dialogHeader}><h2 id={id}>{title}</h2><button type="button" className={s.iconButton} aria-label={t('close')} onClick={()=>ref.current?.close()}><X size={20}/></button></header>;
  const matches=allEntries.filter(entry=>`${entry.bn} ${entry.en}`.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()));
  const identity=`${company}:${profile.id}:${profile.username??''}:${profile.role??''}`;

  return <div className={s.shell} lang={language} data-theme={theme} data-company={company}>
    <a className={s.skip} href="#command-main">{t('skip')}</a>
    <aside className={s.sidebar} aria-label={t('nav')}>
      <Link href={homeHref} prefetch={false} className={s.brand}><div><ProbashLinkBrand role="company-admin" theme={theme}/><small>{t('workspace')}</small></div></Link>
      {companyCard}
      <p className={s.caption}>{t('nav')}</p>
      <nav className={s.navigation} aria-label={t('nav')}>{coreNavigation()}</nav>
      <p className={s.caption}>{t('extra')}</p>
      <button type="button" className={`${s.navLink} ${moreActive?s.moreActive:''}`} aria-haspopup="dialog" aria-controls="company-admin-more" onClick={()=>openDialog(moreDialog)}><MoreHorizontal size={19}/><span>{t('more')}</span></button>
      <div className={s.sideBottom}><div className={s.scopeNote}><ShieldCheck size={17} aria-hidden="true"/><span>{t('scope')}</span></div><button type="button" className={s.accountButton} aria-haspopup="dialog" aria-label={t('account')} onClick={()=>openDialog(accountDialog)}><span className={s.avatar}>{profile.name?.charAt(0)||'A'}</span><span className={s.accountName}><strong>{profile.name}</strong><small>{t('admin')}</small></span><ChevronDown size={15}/></button></div>
    </aside>
    <div className={s.workspace}>
      <header className={s.topbar}>
        <button type="button" className={`${s.iconButton} ${s.mobileMenu}`} aria-label={t('menu')} aria-haspopup="dialog" aria-controls="company-admin-more" onClick={()=>openDialog(moreDialog)}><Menu size={21}/></button>
        <Link href={homeHref} prefetch={false} className={s.mobileBrand}><ProbashLinkBrand role="company-admin" theme={theme} compact/></Link>
        <div className={s.breadcrumb}><span>{companyName}</span><ChevronRight size={14} aria-hidden="true"/><strong>{current?.[language]??t('unknownPage')}</strong></div>
        <div className={s.topActions}>
          <button type="button" className={`${s.iconButton} ${s.searchTrigger}`} aria-label={t('search')} title={`${t('search')} · Ctrl / ⌘ K`} aria-haspopup="dialog" onClick={()=>openDialog(searchDialog)}><Search size={19}/></button>
          <div className={s.language} role="group" aria-label={t('language')}><button type="button" lang="bn" aria-pressed={language==='bn'} onClick={()=>setLanguage('bn')}>বাংলা</button><span aria-hidden="true">|</span><button type="button" lang="en" aria-pressed={language==='en'} onClick={()=>setLanguage('en')}>English</button></div>
          <NotificationBell company={company} identity={identity} language={language} className={s.iconButton}/>
          <button type="button" className={s.iconButton} aria-label={theme==='dark'?t('light'):t('dark')} onClick={()=>setPreference(theme==='dark'?'light':'dark')}>{theme==='dark'?<Sun size={19}/>:<Moon size={19}/>}</button>
          <button type="button" className={`${s.avatar} ${s.topAccount}`} aria-label={t('account')} aria-haspopup="dialog" onClick={()=>openDialog(accountDialog)}>{profile.name?.charAt(0)||'A'}</button>
        </div>
      </header>
      <div className={s.mobileCompany}><Building2 size={20} aria-hidden="true"/><div><strong>{companyName}</strong><small>{t('admin')}</small></div><button type="button" className={s.iconButton} aria-label={t('account')} aria-haspopup="dialog" onClick={()=>openDialog(accountDialog)}><ContactRound size={19}/></button></div>
      <main id="command-main" className={s.main} tabIndex={-1}>
        <DashboardScope key={identity} identity={identity}><CompanyAdminRuntimeProvider value={{company,profile,counts}}>{children}</CompanyAdminRuntimeProvider></DashboardScope>
      </main>
      <footer className={s.footer}><span><ShieldCheck size={14} aria-hidden="true"/>{t('scope')}</span><span>{companyName}{affiliation?` · ${affiliation}`:''}</span></footer>
      <nav className={s.mobileBottom} aria-label={t('nav')}>
        {navigation.core.filter(entry=>mobilePages.includes(entry.id)).sort((a,b)=>mobilePages.indexOf(a.id)-mobilePages.indexOf(b.id)).map(entry=>{const Icon=icons[entry.icon];return <Link key={entry.id} href={entry.href} prefetch={false} aria-current={entry.id===active?'page':undefined}><Icon size={21} aria-hidden="true"/><span>{entry.id==='leads'?t('mobileLeads'):entry.id==='passports'?t('mobilePassports'):entry[language]}</span></Link>;})}
        <button type="button" className={active&&!mobilePages.includes(active)?s.moreActive:undefined} aria-label={t('menu')} aria-haspopup="dialog" aria-controls="company-admin-more" onClick={()=>openDialog(moreDialog)}><Menu size={21}/><span>{t('more')}</span></button>
      </nav>
    </div>

    <dialog id="company-admin-more" ref={moreDialog} className={s.dialog} aria-labelledby="company-admin-more-title" onClick={event=>{if(event.target===event.currentTarget)event.currentTarget.close();}}>
      {dialogHeader(t('menu'),'company-admin-more-title',moreDialog)}
      <div className={s.dialogBody}>{companyCard}<p className={s.caption}>{t('nav')}</p><nav className={s.dialogNavigation} aria-label={t('nav')}>{coreNavigation()}</nav><p className={s.caption}>{t('extra')}</p><nav className={s.dialogNavigation} aria-label={t('extra')}>{navigation.extra.map(navLink)}</nav>{navigation.extra.some(entry=>entry.id==='staff')&&<p className={s.directoryNote}>{t('staffNote')}</p>}</div>
    </dialog>
    <dialog ref={accountDialog} className={`${s.dialog} ${s.accountDialog}`} aria-labelledby="company-admin-account-title" onClick={event=>{if(event.target===event.currentTarget)event.currentTarget.close();}}>
      {dialogHeader(t('account'),'company-admin-account-title',accountDialog)}
      <div className={s.dialogBody}><div className={s.accountIdentity}><span className={s.avatar}>{profile.name?.charAt(0)||'A'}</span><div><strong>{profile.name}</strong><small>{companyName} · {t('admin')}</small></div></div><div className={s.accountActions}>
        {profileHref&&<Link href={profileHref} prefetch={false} onClick={closeDialogs}><ContactRound size={18}/>{t('profile')}</Link>}
        {websiteHref&&<a href={websiteHref} target="_blank" rel="noopener noreferrer"><ArrowUpRight size={18}/>{t('website')}</a>}
        <button type="button" onClick={()=>setPreference(theme==='dark'?'light':'dark')}>{theme==='dark'?<Sun size={18}/>:<Moon size={18}/>} {theme==='dark'?t('light'):t('dark')}</button>
        <button type="button" onClick={()=>setPreference('system')}><Monitor size={18}/>{t('system')}</button>
        <button type="button" onClick={()=>{closeDialogs();onSignOut();}}><LogOut size={18}/>{t('signOut')}</button>
      </div></div>
    </dialog>
    <dialog ref={searchDialog} className={s.dialog} aria-labelledby="company-admin-search-title" onClick={event=>{if(event.target===event.currentTarget)event.currentTarget.close();}}>
      {dialogHeader(t('search'),'company-admin-search-title',searchDialog)}
      <div className={s.dialogBody}><label className={s.search}><Search size={19} aria-hidden="true"/><input ref={searchInput} value={search} onChange={event=>setSearch(event.target.value)} placeholder={t('searchPlaceholder')} aria-label={t('search')}/></label><nav className={s.searchResults} aria-label={t('search')}>{matches.map(navLink)}</nav>{!matches.length&&<p className={s.empty} role="status">{t('noMatches')}</p>}</div>
    </dialog>
  </div>;
}
