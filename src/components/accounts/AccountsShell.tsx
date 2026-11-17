'use client';
import NotificationBell from '@/components/notifications/NotificationCenter';
import ProbashLinkBrand from '@/components/branding/ProbashLinkBrand';
import {companyAccountHref} from '@/lib/companies/module-access';

import Link from 'next/link';
import {usePathname,useSearchParams} from 'next/navigation';
import {useEffect,useRef,useState,type ReactNode} from 'react';
import {ArrowUpRight,ChevronDown,BookOpenCheck,Building2,ChevronRight,ContactRound,FileText,LayoutDashboard,LogOut,Menu,Moon,MoreHorizontal,Receipt,ShieldCheck,Sun,UserRound,Wallet,CalendarDays,Wrench,X,type LucideIcon} from 'lucide-react';
import {useTheme} from '@/components/theme/ThemeProvider';
import {DashboardScope} from '@/components/command-center/DashboardScope';
import type {ManagementProfile} from '@/components/command-center/ManagementNavigation';
import {companyLabels,type CompanyId} from '@/lib/companies/catalog';
import {useAccountsLanguage} from './AccountsPreferences';
import {AccountsRuntimeProvider} from './AccountsRuntime';
import {accountsNavigation} from './navigation';
import s from './accounts.module.css';

const icons:Record<string,LucideIcon>={today:LayoutDashboard,receipts:Receipt,services:Wallet,passports:ContactRound,followups:CalendarDays,reports:FileText,expenses:BookOpenCheck,settlements:ArrowUpRight,tools:Wrench};
export default function AccountsShell({company,profile,onSignOut,children,preview=false}:{company:CompanyId;profile:ManagementProfile;onSignOut:()=>void;children:ReactNode;preview?:boolean}){
 const {language,setLanguage}=useAccountsLanguage(),{theme,setPreference}=useTheme();
 const t=(bn:string,en:string)=>language==='bn'?bn:en;
 const path=usePathname(),params=useSearchParams();
 const menu=useRef<HTMLDialogElement>(null),account=useRef<HTMLDialogElement>(null);
 const [accountsOpen,setAccountsOpen]=useState(true);
 const entries=accountsNavigation(company,profile.role);
 const query=params.toString();
 const active=preview?'today':entries.filter(entry=>{
  const target=new URL(entry.href,'https://workspace.invalid');
  if(company==='alislah')return path===target.pathname||entry.id!=='today'&&path.startsWith(`${target.pathname}/`);
  return path===target.pathname&&(params.get('module')??'overview')===(target.searchParams.get('module')??'overview');
 }).sort((a,b)=>b.href.length-a.href.length)[0]?.id;
 const title=entries.find(e=>e.id===active)?.[language]??t('অ্যাকাউন্টসের কাজ','Accounts workspace');
 const core=entries.filter(e=>['today','receipts','clearance','services','passports','followups','reports'].includes(e.id));
 const mobile=entries.filter(e=>['today','receipts'].includes(e.id));
 const identity=`accounts:${company}:${profile.id}:${profile.role}`;
 useEffect(()=>{menu.current?.close();account.current?.close();},[path,query]);
 function open(ref:typeof menu){menu.current?.close();account.current?.close();ref.current?.showModal();}
 const closeLabel=t('বন্ধ করুন','Close');
 function navItem(entry:typeof entries[number],mobileItem=false){const Icon=icons[entry.icon]??Receipt;return <Link prefetch={false} key={entry.id} href={entry.href} className={mobileItem?s.mobileItem:s.navItem} data-active={entry.id===active} aria-current={entry.id===active?'page':undefined} onClick={()=>menu.current?.close()}><Icon size={20} aria-hidden="true"/><span>{entry[language]}</span></Link>;}
 function accountNavigation(items:typeof entries){return items.map(entry=>{
  if(company!=='alislah')return navItem(entry);
  if(entry.id==='clearance')return null;
  if(entry.id!=='receipts')return navItem(entry);
  return <div key="accounts"><button type="button" className={s.navItem} aria-expanded={accountsOpen} onClick={()=>setAccountsOpen(value=>!value)}><Receipt size={20}/><span>ACCOUNTS</span><ChevronDown size={15}/></button>{accountsOpen&&<div className={s.accountsSubmenu}>{entries.filter(e=>e.id==='receipts'||e.id==='clearance').map(e=>navItem(e))}</div>}</div>;
 });}
 const companyCard=<div className={s.workspaceCard}><span className={s.workspaceIcon}><Building2 size={21}/></span><div><strong>{companyLabels[company]}</strong><small>Accounts</small></div></div>;
 const dialogHeader=(text:string,ref:typeof menu)=><header className={s.dialogHeader}><h2>{text}</h2><button type="button" className={s.closeButton} aria-label={closeLabel} onClick={()=>ref.current?.close()}><X size={21}/></button></header>;
 return <div className={s.shell} data-theme={theme} data-accounts-workspace lang={language}>
  <aside className={s.sidebar} aria-label={t('অ্যাকাউন্টস মেনু','Accounts navigation')}>
   <Link className={s.brand} prefetch={false} href={entries[0]?.href??'#accounts-main'}><div><ProbashLinkBrand role="accounts" theme={theme}/><small>{t('হিসাব ব্যবস্থাপনা','ACCOUNTING WORKSPACE')}</small></div></Link>
   {companyCard}<p className={s.segmentTitle}>{t('প্রধান মেনু','YOUR WORKSPACE')}</p>
   <nav className={s.nav} aria-label={t('প্রধান মেনু','Main navigation')}>{accountNavigation(core)}<button className={s.navItem} type="button" aria-haspopup="dialog" onClick={()=>open(menu)}><MoreHorizontal size={20}/><span>{t('আরও সুবিধা','More tools')}</span></button></nav>
   <div className={s.sidebarFoot}><div className={s.notice}><ShieldCheck size={18}/><span>{t('নিজ কোম্পানির অনুমোদিত হিসাব','Your company. Your permitted records.')}</span></div><button className={s.navItem} type="button" onClick={()=>open(account)} aria-label={t('আমার অ্যাকাউন্ট','My account')}><span className={s.avatar}>{profile.name?.charAt(0)||'A'}</span><span><strong>{profile.name}</strong><small>Accounts</small></span><ChevronRight size={16}/></button></div>
  </aside>
  <div className={s.workspace}>
   <header className={s.topbar}><button className={`${s.iconButton} ${s.mobileOnly}`} type="button" aria-label={t('সব মেনু','All menus')} aria-haspopup="dialog" onClick={()=>open(menu)}><Menu size={21}/></button><span className={s.mobileBrand}><ProbashLinkBrand role="accounts" theme={theme} compact/><small>Accounts</small></span><div className={s.breadcrumb}><span>{companyLabels[company]}</span><ChevronRight size={14}/><strong>{title}</strong></div><div className={s.topActions}><div className={s.language} role="group" aria-label={t('ভাষা','Language')}><button type="button" aria-pressed={language==='bn'} onClick={()=>setLanguage('bn')}>বাংলা</button><button type="button" aria-pressed={language==='en'} onClick={()=>setLanguage('en')}>EN</button></div><NotificationBell company={company} identity={identity} language={language} preview={preview} className={s.iconButton}/><button className={s.iconButton} type="button" aria-label={theme==='dark'?t('লাইট মোড','Light mode'):t('ডার্ক মোড','Dark mode')} onClick={()=>setPreference(theme==='dark'?'light':'dark')}>{theme==='dark'?<Sun size={20}/>:<Moon size={20}/>}</button><button type="button" className={`${s.avatar} ${s.desktopOnly}`} onClick={()=>open(account)} aria-label={t('আমার অ্যাকাউন্ট','My account')}>{profile.name?.charAt(0)||'A'}</button></div></header>
   <main id="accounts-main" className={s.main}><DashboardScope key={identity} identity={identity}><AccountsRuntimeProvider value={{company,profile}}>{children}</AccountsRuntimeProvider></DashboardScope></main>
   <footer className={s.footer}><span><ShieldCheck size={14}/>{t('রসিদ, পেমেন্ট ও হিসাব — এক জায়গায়','Receipts, payments and accounts — together')}</span><span>{companyLabels[company]} · Accounts</span></footer>
  </div>
  <nav className={s.mobileBar} aria-label={t('মোবাইল মেনু','Mobile navigation')}>{mobile.map(e=>navItem(e,true))}<button className={s.mobileItem} type="button" aria-haspopup="dialog" onClick={()=>open(menu)}><Menu size={22}/><span>{t('কাজ','Work')}</span></button><button className={s.mobileItem} type="button" aria-haspopup="dialog" onClick={()=>open(account)} aria-label={t('আমার অ্যাকাউন্ট','My account')}><UserRound size={22}/><span>{t('আমি','Me')}</span></button></nav>
  <dialog ref={menu} className={s.dialog} aria-label={t('সব মেনু','All menus')}>{dialogHeader(t('সব মেনু','All menus'),menu)}{companyCard}<nav className={s.nav} aria-label={t('সব সুবিধা','All tools')}>{accountNavigation(entries)}</nav><button className={s.secondary} type="button" onClick={()=>open(account)}>{t('আমার অ্যাকাউন্ট','My account')}</button></dialog>
  <dialog ref={account} className={s.dialog} aria-label={t('আমার অ্যাকাউন্ট','My account')}>{dialogHeader(t('আমার অ্যাকাউন্ট','My account'),account)}<div className={s.detailBody}><strong>{profile.name}</strong><p>{companyLabels[company]} · Accounts</p><p className={s.hint}>{t('আপনার অনুমতি অনুযায়ী কাজ ও তথ্য দেখানো হচ্ছে।','Available work and records follow your existing permissions.')}</p>{company!=='alislah'&&<Link className={s.secondary} href={companyAccountHref(company)} prefetch={false}>{t('আমার অ্যাকাউন্ট খুলুন','Open my account')}</Link>}<button className={s.secondary} type="button" onClick={onSignOut}><LogOut size={17}/>{t('সাইন আউট','Sign out')}</button></div></dialog>
 </div>;
}
