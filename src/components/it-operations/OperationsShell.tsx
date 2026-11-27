'use client';
import NotificationBell from '@/components/notifications/NotificationCenter';
import BrandLogo from '@/components/branding/BrandLogo';
import {companyAccountHref} from '@/lib/companies/module-access';
import Link from 'next/link';
import {usePathname,useSearchParams} from 'next/navigation';
import {useEffect,useRef,type ReactNode} from 'react';
import {ArrowLeft,ArrowUpRight,Building2,ChevronRight,ClipboardList,FolderCheck,Home,LogOut,Menu,MessageCircle,MoreHorizontal,Settings2,ShieldCheck,Wrench,X,ChartNoAxesCombined} from 'lucide-react';
import {useTheme} from '@/components/theme/ThemeProvider';
import {DashboardScope} from '@/components/command-center/DashboardScope';
import type {ManagementProfile} from '@/components/command-center/ManagementNavigation';
import {companyLabels,type CompanyId} from '@/lib/companies/catalog';
import {useOperationsLanguage} from './OperationsPreferences';
import {OperationsRuntimeProvider} from './OperationsRuntime';
import {operationsHref,operationsSectionHref} from './navigation';
import {operationsSection} from './model';
import s from './operations.module.css';

const menuGroups=[
 {bn:'দৈনন্দিন কাজ',en:'Daily Operations',items:[
  {id:'today',bn:'আজকের কাজ',en:'Today',icon:Home},
  {id:'passports',bn:'পাসপোর্ট রেজিস্টার',en:'Passport Register',icon:ClipboardList},
  {id:'workflow',bn:'পাসপোর্টের ধাপ',en:'Passport Workflow',icon:FolderCheck},
  {id:'processing',bn:'কেস প্রসেসিং',en:'Case Processing',icon:ClipboardList},
 ]},
 {bn:'যোগাযোগ ও টুলস',en:'Communication & Tools',items:[
  {id:'channels',bn:'যোগাযোগ চ্যানেল',en:'Communication Channels',icon:MessageCircle},
  {id:'tools',bn:'আইটি ও ডকুমেন্ট',en:'IT & Documents',icon:Wrench},
  {id:'automation',bn:'অটোমেশন',en:'Automation',icon:Settings2},
  {id:'reports',bn:'অপারেশনস রিপোর্ট',en:'Operations Reports',icon:ChartNoAxesCombined},
 ]},
] as const;
const mobileItems=menuGroups[0].items.slice(0,3);
type NavigationItem=typeof menuGroups[number]['items'][number];
export default function OperationsShell({company,profile,onSignOut,children,preview=false}:{company:CompanyId;profile:ManagementProfile;onSignOut:()=>void;children:ReactNode;preview?:boolean}){
 const {language,setLanguage}=useOperationsLanguage(),{theme}=useTheme(),params=useSearchParams(),path=usePathname();
 const t=(bn:string,en:string)=>language==='bn'?bn:en;
 const section=operationsSection(params.get('ops')),menu=useRef<HTMLDialogElement>(null),account=useRef<HTMLDialogElement>(null),query=params.toString();
 const identity=`operations:${company}:${profile.id}:${profile.role}`;
 const companyHref=operationsHref(company,'company',profile.role);
 const resource=path.endsWith('/passports/workflow')||(params.get('module')==='workflow'||preview&&params.get('mode')==='workflow')?'workflow':path.endsWith('/passports')||(params.get('module')==='passports'||preview&&params.get('mode')==='passports')?'passports':null;
 useEffect(()=>{menu.current?.close();account.current?.close();},[path,query]);
 function open(ref:typeof menu){menu.current?.close();account.current?.close();ref.current?.showModal();}
 function navItem(item:NavigationItem,mobile=false){
  const Icon=item.icon,active=resource?resource===item.id:section===item.id;
  const href=item.id==='passports'||item.id==='workflow'?
   preview?`/upgrade-preview/operations-passports?company=${company}&mode=${item.id}`:operationsHref(company,item.id,profile.role):
   operationsSectionHref(company,item.id,preview,params.get('scenario')??'normal');
  if(!href)return null;
  return <Link prefetch={false} key={item.id} href={href} className={mobile?s.mobileItem:s.navItem} data-active={active} aria-current={active?'page':undefined} onClick={()=>menu.current?.close()}><Icon size={20}/><span>{item[language]}</span>{!mobile&&active&&<ChevronRight size={15}/>}</Link>;
 }
 const groupedNavigation=menuGroups.map(group=><div key={group.en} className={s.navGroup} role="group" aria-label={group[language]}><p>{group[language]}</p>{group.items.map(item=>navItem(item))}</div>);
 const companyCard=<div className={s.workspaceCard}><span className={s.workspaceIcon}><Building2 size={22}/></span><div><strong>{companyLabels[company]}</strong><small>{t('এজেন্সি ওয়ার্কস্পেস','Agency workspace')}</small></div></div>;
 const dialogHeader=(title:string,ref:typeof menu)=><header className={s.dialogHeader}><h2>{title}</h2><button className={s.closeButton} type="button" aria-label={t('বন্ধ করুন','Close')} onClick={()=>ref.current?.close()}><X size={21}/></button></header>;
 return <div className={s.shell} data-theme={theme} lang={language} data-operations-workspace>
  <aside className={s.sidebar} aria-label={t('আইটি ও অপারেশনস মেনু','IT & Operations navigation')}>
   <Link prefetch={false} href={operationsSectionHref(company,'today',preview,params.get('scenario')??'normal')} className={s.brand}><div><BrandLogo role="it-operations" theme={theme}/><small>IT & OPERATIONS</small></div></Link>
   {companyCard}<nav className={s.nav} aria-label={t('প্রধান মেনু','Main navigation')}>{groupedNavigation}</nav>
   <div className={s.sidebarFoot}><div className={s.notice}><ShieldCheck size={18}/><span>{t('কাজ ও যোগাযোগের স্পষ্ট চিত্র','A clear view of work & communication')}</span></div>{companyHref&&<Link prefetch={false} className={s.navItem} href={companyHref}><ArrowLeft size={18}/><span>Agency Admin</span></Link>}<button className={s.navItem} type="button" onClick={()=>open(account)} aria-label={t('আমার অ্যাকাউন্ট','My account')}><span className={s.avatar}>{profile.name?.charAt(0)||'A'}</span><span><strong>{profile.name}</strong><small>{profile.role==='Operations'?t('আইটি ও অপারেশনস','IT & Operations'):t('ওয়ার্কস্পেস ম্যানেজার','Workspace manager')}</small></span><ChevronRight size={16}/></button></div>
  </aside>
  <div className={s.workspace}><header data-aurora-bar="workspace" className={s.topbar}><button type="button" className={`${s.iconButton} ${s.mobileOnly}`} aria-label={t('সব মেনু','All menus')} onClick={()=>open(menu)}><Menu size={21}/></button><div className={s.mobileBrand}><BrandLogo role="it-operations" theme={theme} compact/><small>{companyLabels[company]}</small></div><div className={s.breadcrumb}><Building2 size={18}/><span>{companyLabels[company]}</span><ChevronRight size={14}/><strong>IT & Operations</strong></div><div className={s.topActions}><div className={s.language} role="group" aria-label={t('ভাষা','Language')}><button type="button" aria-pressed={language==='bn'} onClick={()=>setLanguage('bn')}>বাংলা</button><button type="button" aria-pressed={language==='en'} onClick={()=>setLanguage('en')}>EN</button></div><NotificationBell company={company} identity={identity} language={language} preview={preview} className={s.iconButton}/><button className={`${s.avatar} ${s.desktopOnly}`} type="button" aria-label={t('আমার অ্যাকাউন্ট','My account')} onClick={()=>open(account)}>{profile.name?.charAt(0)||'A'}</button></div></header>
   <main id="operations-main" className={s.main}><DashboardScope identity={identity} key={identity}><OperationsRuntimeProvider value={{company,profile}}>{children}</OperationsRuntimeProvider></DashboardScope></main>
   <footer className={s.footer}><span><ShieldCheck size={14}/>{t('প্রসেসিং, যোগাযোগ ও টুলস এক জায়গায়','Processing, communication & tools together')}</span><span>{companyLabels[company]} · IT & Operations</span></footer>
  </div>
  <nav className={s.mobileBar} aria-label={t('মোবাইল মেনু','Mobile navigation')}>{mobileItems.map(item=>navItem(item,true))}<button className={s.mobileItem} type="button" data-active={!mobileItems.some(item=>item.id===(resource??section))} aria-haspopup="dialog" onClick={()=>open(menu)}><MoreHorizontal size={22}/><span>{t('আরও','More')}</span></button></nav>
  <dialog className={s.dialog} ref={menu} aria-label={t('সব মেনু','All menus')}>{dialogHeader(t('সব মেনু','All menus'),menu)}{companyCard}<nav className={s.nav} aria-label={t('প্রধান মেনু','Main navigation')}>{groupedNavigation}</nav>{companyHref&&<Link prefetch={false} href={companyHref} className={s.secondary}>{t('এজেন্সি অ্যাডমিন','Agency Admin')} <ArrowUpRight size={17}/></Link>}<button className={s.secondary} type="button" onClick={()=>open(account)}>{t('আমার অ্যাকাউন্ট','My account')}</button></dialog>
  <dialog className={s.dialog} ref={account} aria-label={t('আমার অ্যাকাউন্ট','My account')}>{dialogHeader(t('আমার অ্যাকাউন্ট','My account'),account)}<div className={s.detailBody}><strong>{profile.name}</strong><p>{companyLabels[company]} · IT & Operations</p><p>{t('এজেন্সির অনুমোদিত কাজ ও তথ্য দেখানো হচ্ছে।','Work and records follow your existing agency permissions.')}</p><Link className={s.secondary} href={companyAccountHref(company)} prefetch={false}>{t('আমার অ্যাকাউন্ট খুলুন','Open my account')}</Link><button className={s.secondary} type="button" onClick={onSignOut}><LogOut size={17}/>{t('সাইন আউট','Sign out')}</button></div></dialog>
 </div>;
}
