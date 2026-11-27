'use client';
import NotificationBell from '@/components/notifications/NotificationCenter';
import BrandLogo from '@/components/branding/BrandLogo';
import Link from 'next/link';
import {usePathname,useSearchParams} from 'next/navigation';
import {useEffect,useId,useRef,type ReactNode} from 'react';
import {Building2,CalendarClock,ChevronRight,CircleUserRound,GitBranch,Globe2,FileCheck2,Files,Home,MessageCircle,MessagesSquare,Phone,LogOut,Menu,UsersRound,Wallet,Wrench,X} from 'lucide-react';
import {useTheme} from '@/components/theme/ThemeProvider';
import {DashboardScope} from '@/components/command-center/DashboardScope';
import type {ManagementProfile} from '@/components/command-center/ManagementNavigation';
import {companyLabels,companyDetails,type CompanyId} from '@/lib/companies/catalog';
import {useStaffLanguage} from './StaffPreferences';
import {StaffRuntimeProvider} from './StaffRuntime';
import {staffDestinationLabel,staffHref,staffNavItems} from './navigation';
import type {StaffDestination} from './model';
import s from './staff.module.css';
const icons={today:Home,calls:Phone,leads:UsersRound,passports:Files,workflow:GitBranch,chat:MessageCircle,group:MessagesSquare,inbox:MessageCircle,followups:CalendarClock,services:FileCheck2,tools:Wrench,profile:CircleUserRound,commissions:Wallet};
export default function StaffShell({company,profile,onSignOut,children,preview=false,counts}:{company:CompanyId;profile:ManagementProfile;onSignOut:()=>void;children:ReactNode;preview?:boolean;counts?:{unread?:number;groupUnread?:number}}){
 const {language,setLanguage}=useStaffLanguage(),{theme}=useTheme(),path=usePathname(),params=useSearchParams();
 const t=(bn:string,en:string)=>language==='bn'?bn:en;
 const menu=useRef<HTMLDialogElement>(null),account=useRef<HTMLDivElement>(null),accountId=useId(),query=params.toString();
 const identity=`staff:${company}:${profile.id}:${profile.username??''}:${profile.role}`;
 const passportPage=path.includes('/passports')||params.get('module')==='passports';
 const workflowPage=path.endsWith('/passports/workflow')||params.get('module')==='workflow'||passportPage&&params.get('view')==='workflow';
 const requestedModule=params.get('module');
 const home=preview||path==='/management/dashboard'||path===`/management/agencies/${company}`&&(!requestedModule||requestedModule==='overview');
 const chatHref=staffHref(company,'chat',undefined,profile.username);
 const inboxPage=path==='/management/dashboard/whatsapp-chat'||params.get('module')==='leads';
 const items=staffNavItems(company,profile.username),active:StaffDestination=preview?'today':path.startsWith('/management/lead-inbox/')?'inbox':path.includes('whatsapp-calls')?'calls':path===chatHref?'chat':path.startsWith('/management/staff-chat/')?'group':workflowPage?'workflow':path.includes('profile')||params.get('module')==='account'?'profile':params.get('module')==='commissions'?'commissions':passportPage?'passports':path.includes('follow-up')||params.get('view')==='followups'||params.get('module')==='followups'?'followups':path.includes('whatsapp-chat')||params.get('module')==='leads'?(params.get('view')==='leads'?'leads':'inbox'):path.includes('paid-services')||params.get('module')==='paid-services'?'services':path.includes('tools')||params.get('module')==='tools'?'tools':'today';
 useEffect(()=>{menu.current?.close();account.current?.hidePopover?.();},[path,query,identity]);
 function openMenu(){account.current?.hidePopover?.();menu.current?.showModal();}
 function signOut(){menu.current?.close();account.current?.hidePopover?.();onSignOut();}
 const bottomControls=<div className={s.sidebarFoot}>
  <div className={s.sidebarPreferences} role="group" aria-label={t('ভাষা ও থিম','Language and theme')}>
   <button type="button" onClick={()=>setLanguage(language==='bn'?'en':'bn')} aria-label={t('Switch to English','বাংলায় পরিবর্তন করুন')}>
    <Globe2 size={18} aria-hidden="true"/><span>{t('English','বাংলা')}</span>
   </button>
  </div>
  <button type="button" className={s.sidebarLogout} onClick={signOut}><LogOut size={18} aria-hidden="true"/><span>{t('লগআউট','Logout')}</span></button>
 </div>;
 const href=(id:StaffDestination)=>preview&&id==='today'?`/upgrade-preview/staff?${new URLSearchParams({company,scenario:params.get('scenario')??'normal'})}`:staffHref(company,id,undefined,profile.username);
 function navItem(item:ReturnType<typeof staffNavItems>[number],mobile=false){const Icon=icons[item.id],target=href(item.id);return target?<Link prefetch={false} href={target} key={item.id} className={mobile?s.mobileItem:s.navItem} data-nav-item={item.id} data-active={active===item.id&&(item.id!=='today'||home)} aria-current={active===item.id&&(item.id!=='today'||home)?'page':undefined} onClick={()=>menu.current?.close()}><Icon size={20}/><span>{item.label[language]}</span>{!mobile&&item.id==='inbox'&&counts?.unread!==undefined&&counts.unread>0&&<span className={s.navCount}>{counts.unread}</span>}</Link>:null;}
 const companyCard=<div className={s.workspaceCard}><span className={s.workspaceIcon} data-logo={Boolean((companyDetails as Partial<Record<CompanyId,{logo?:string}>>)[company]?.logo)||undefined}>{(companyDetails as Partial<Record<CompanyId,{logo?:string}>>)[company]?.logo?<img src={(companyDetails as Partial<Record<CompanyId,{logo?:string}>>)[company]!.logo} alt="" width={36} height={36} decoding="async"/>:<Building2 size={20}/>}</span><div><strong>{companyLabels[company]}</strong><small>{t('আমার এজেন্সি','My agency')}</small></div></div>;
 const dialogHeader=(title:string,ref:typeof menu)=><header className={s.dialogHeader}><h2>{title}</h2><button type="button" className={s.closeButton} aria-label={t('বন্ধ করুন','Close')} onClick={()=>ref.current?.close()}><X size={20}/></button></header>;
 return <div className={s.shell} data-theme={theme} lang={language} data-staff-workspace data-staff-inbox={inboxPage||undefined} data-section={active==='today'&&!home?'module':active}>
  <aside className={s.sidebar} aria-label={t('স্টাফ ন্যাভিগেশন','Staff navigation')}><Link className={s.brand} href={href('today')??'#'} prefetch={false}><div><BrandLogo role="staff" theme={theme}/><small>STAFF WORKSPACE</small></div></Link>{companyCard}<nav className={s.nav} aria-label={t('প্রধান মেনু','Main navigation')}>{items.map(item=>navItem(item))}</nav>{bottomControls}</aside>
  <div className={s.workspace}><header data-aurora-bar="workspace" className={s.topbar}><button type="button" className={`${s.iconButton} ${s.mobileOnly}`} aria-label={t('সব মেনু','All menus')} aria-haspopup="dialog" onClick={openMenu}><Menu size={20}/></button><div className={s.mobileBrand}><BrandLogo role="staff" theme={theme} compact/><small>{companyLabels[company]}</small></div><div className={s.breadcrumb}><Home size={22}/><span>{companyLabels[company]}</span><ChevronRight size={14}/><strong>{home?<><em className={s.titleTag}>STAFF WORKSPACE</em>{t('আজকের কাজ','Today’s work')}</>:(active==='today'?undefined:staffDestinationLabel(active)?.[language])??t('স্টাফ ওয়ার্কস্পেস','Staff workspace')}</strong></div><div className={s.topActions}><NotificationBell inquiryScope="staff" company={company} identity={identity} language={language} preview={preview} className={s.iconButton} popoverClassName={s.dropdown}/><button type="button" className={`${s.avatar} ${s.desktopOnly}`} aria-label={t('আমার অ্যাকাউন্ট','My account')} popoverTarget={accountId} aria-haspopup="dialog">{profile.name?.charAt(0)||'S'}</button></div></header>
   <main id="staff-main" className={s.main}>{workflowPage&&passportPage&&!path.endsWith('/passports/workflow')&&<div className={s.workflowIntro}><h1>{t('ওয়ার্কফ্লো','Workflow')}</h1><p>{t('আপনার বরাদ্দ করা পাসপোর্টের বর্তমান স্ট্যাটাস দেখুন।','View the current status of your assigned passports.')}</p></div>}<DashboardScope identity={identity} key={identity}><StaffRuntimeProvider value={{company,profile}}>{home?children:<div data-staff-module className={inboxPage?s.inboxModule:s.module}>{children}</div>}</StaffRuntimeProvider></DashboardScope></main></div>
  <nav className={s.mobileBar} aria-label={t('মোবাইল মেনু','Mobile navigation')}>{items.filter(item=>['today','leads','inbox','followups'].includes(item.id)).map(item=>navItem(item,true))}<button type="button" className={s.mobileItem} aria-haspopup="dialog" popoverTarget={accountId}><CircleUserRound size={21}/><span>{t('আমি','Me')}</span></button></nav>
  <dialog ref={menu} className={`${s.dialog} ${s.menuDialog}`} aria-label={t('সব মেনু','All menus')}>{dialogHeader(t('সব মেনু','All menus'),menu)}{companyCard}<nav className={s.nav}>{items.map(item=>navItem(item))}</nav>{bottomControls}</dialog>
  <div id={accountId} ref={account} popover="auto" role="dialog" className={`${s.dropdown} ${s.accountDropdown}`} aria-label={t('আমার অ্যাকাউন্ট','My account')}>
   <div className={s.accountIdentity}><span className={s.avatar} aria-hidden="true">{profile.name?.charAt(0)||'S'}</span><div><strong>{profile.name}</strong><p>{companyLabels[company]} · {t('স্টাফ','Staff')}</p></div></div>
   {staffHref(company,'profile')&&<Link prefetch={false} href={staffHref(company,'profile')!} onClick={()=>account.current?.hidePopover?.()}><CircleUserRound size={18}/>{t('প্রোফাইল দেখুন','View profile')}</Link>}
   <button type="button" onClick={signOut}><LogOut size={18}/>{t('সাইন আউট','Logout')}</button>
  </div>
 </div>;
}
