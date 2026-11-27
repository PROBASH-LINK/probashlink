'use client';
import {useCollapsedRail} from '@/components/branding/AuroraNavigation';
import CompanyLogoMark from '@/components/branding/CompanyLogoMark';
import NotificationBell from '@/components/notifications/NotificationCenter';
import EnterpriseBrand from '@/components/enterprise-ui/EnterpriseBrand';
import {useCachedDisplayUser} from '@/components/session/useCachedDisplayUser';

import {useEffect,useId,useMemo,useRef,useState,type ReactNode} from 'react';
import {Crown,ArrowRight,ArrowUpRight,BookOpen,Building2,CalendarDays,Check,ChevronDown,ChevronRight,FileText,Globe2,Home,LayoutGrid,LogOut,PanelLeftClose,PanelLeftOpen,Menu,MessageCircle,MoreHorizontal,Pin,RefreshCw,Search,Settings2,ShieldCheck,SlidersHorizontal,Sparkles,Users,Workflow,X,ChartNoAxesCombined,AlertCircle,CheckCircle2,ClipboardList,ContactRound,Megaphone} from 'lucide-react';
import {companies,type CompanyId} from '@/lib/master-dashboard/companies';
import {combinedMetrics,type CompanySnapshot,type MasterSnapshot} from '@/lib/master-dashboard/model';
import {buildActions,scopeRows,controlLinks,navLabels,navGroups,navParent,type CompanyScope,type ControlView} from '@/lib/master-dashboard/control-center';
import {EnterpriseDisplayControls,useEnterpriseDisplay} from '@/components/enterprise-ui/EnterprisePreferences';
import MasterSectionDashboard from './MasterSectionDashboard';
import BrandLogo from '@/components/branding/BrandLogo';
import MasterExecutiveOverview from './MasterExecutiveOverview';
import GrandMasterPanel from './GrandMasterPanel';
import AgenciesDashboard from './AgenciesDashboard';
import {useMasterLanguage} from './MasterDashboardPreferences';
import DashboardNavDrawer from './DashboardNavDrawer';
import motion from './premium-dashboard-motion.module.css';
import s from './master-control-center.module.css';
import PriceBookPanel from './PriceBookPanel';


type Props={platformWorkspace?:boolean;grandMaster?:boolean;grandMasterEligible?:boolean;verifiedAccount?:string;leadRouting?:ReactNode;agencyRegistry?:ReactNode;agencyIntake?:'read'|'write';hasCentralRouting?:boolean;snapshot:MasterSnapshot|null;loading:boolean;error:string;view:ControlView;scope:CompanyScope;onScope:(scope:CompanyScope)=>void;onView:(view:ControlView)=>void;onRefresh:()=>void;onSignOut:()=>void;signingOut?:boolean;preview?:boolean;previewRegistry?:readonly import('./AgencyIntake').Agency[];children?:ReactNode;embeddedTitle?:string;compactStaff?:boolean};
type Filter='all'|'overdue'|'today'|'new';
type Selection={type:'action';id:string}|{type:'company';id:CompanyId}|null;
const mainGroups=[
 {bn:'প্রতিষ্ঠান ও টিম',en:'Organizations & people',views:['overview','companies','menus','staff','permissions']},
 {bn:'গ্রাহক ও কার্যক্রম',en:'Customers & operations',views:['inbox','marketing','operations','paid-services','price-book','representatives']},
 {bn:'অর্থ ও রিপোর্ট',en:'Finance & reporting',views:['finance','reports']},
 {bn:'অটোমেশন ও সিস্টেম',en:'Automation & system',views:['automation','settings']},
] as const satisfies readonly {bn:string;en:string;views:readonly ControlView[]}[];
const icons={'price-book':BookOpen,'paid-services':Workflow,overview:Home,companies:Building2,operations:ClipboardList,inbox:MessageCircle,finance:ChartNoAxesCombined,staff:Users,settings:Settings2,reports:FileText,menus:LayoutGrid,permissions:ShieldCheck,marketing:Megaphone,representatives:Globe2,automation:Sparkles};
const displayLabels={...navLabels,overview:{bn:'ড্যাশবোর্ড',en:'Overview'},companies:{bn:'প্রতিষ্ঠান পরিচালনা',en:'Organization management'},inbox:{bn:'লিড ও সিআরএম',en:'Leads & CRM'},operations:{bn:'নিয়োগ ও ভিসা প্রসেসিং',en:'Recruitment & visa'},staff:{bn:'মানবসম্পদ',en:'Human resources'},finance:{bn:'অর্থ ও হিসাব',en:'Finance & accounts'},menus:{bn:'ওয়ার্কস্পেস ডিরেক্টরি',en:'Workspace directory'},settings:{bn:'সিস্টেম সেটিংস',en:'System settings'}};
const filterNames={all:{bn:'সব',en:'All'},overdue:{bn:'সময় পেরিয়েছে',en:'Overdue'},today:{bn:'আজকের কাজ',en:'Due today'},new:{bn:'নতুন লিড',en:'New leads'}};
const actionNames={overdue:{bn:'ফলো-আপ বাকি',en:'Overdue follow-ups'},today:{bn:'আজকের ফলো-আপ',en:'Today’s follow-ups'},new:{bn:'নতুন লিডের কাজ',en:'New leads to review'}};
function unavailableDescription(reason:CompanySnapshot['reason'], language:'bn'|'en') {
 const bn=language==='bn';
 switch(reason) {
  case 'configuration': return bn?'এই এজেন্সির রিপোর্ট আনার সংযোগ সেটআপ অসম্পূর্ণ।':'The connection for this agency’s report needs configuration.';
  case 'access': return bn?'এই অ্যাকাউন্টের জন্য এজেন্সির রিপোর্ট দেখার অনুমতি মেলেনি।':'Access to this agency’s report was denied for this account.';
  case 'session': return bn?'এই এজেন্সির রিপোর্টের জন্য সাইন-ইন যাচাই করা যায়নি।':'Sign-in could not be verified for this agency’s report.';
  default: return bn?'এই এজেন্সির রিপোর্ট এখন পাওয়া যাচ্ছে না।':'This agency’s report is currently unavailable.';
 }
}
function Mark({id,large=false}:{id:CompanyId;large?:boolean}){return <span aria-hidden="true" data-company={id} className={`${s.companyMark} ${large?s.companyMarkLarge:''}`}><CompanyLogoMark company={id}/></span>;}

export default function MasterControlCenter({platformWorkspace=false,grandMaster=false,grandMasterEligible=false,verifiedAccount,leadRouting,agencyRegistry,agencyIntake,hasCentralRouting,snapshot,loading,error,view,scope,onScope,onView,onRefresh,onSignOut,signingOut=false,preview=false,previewRegistry,children,embeddedTitle,compactStaff=false}:Props){
 const {language,setLanguage:changeLanguage}=useMasterLanguage();
 const displayUser=useCachedDisplayUser();
 const accountName=preview?'Master':displayUser.user?.name?.trim()||displayUser.user?.username?.trim()||'Master';
 const accountInitial=Array.from(accountName)[0]?.toUpperCase()||'M';
 const [query,setQuery]=useState('');
 const [filter,setFilter]=useState<Filter>('all');
 const [showAllActions,setShowAllActions]=useState(false);
 const [selection,setSelection]=useState<Selection>(null);
 const [drawerOpen,setDrawerOpen]=useState(false);
 const [sidebarHidden,toggleSidebar]=useCollapsedRail('master');
 const navigationId=useId();
 const [detailOpen,setDetailOpen]=useState(false);
 const [searchOpen,setSearchOpen]=useState(false);
 const [customizeOpen,setCustomizeOpen]=useState(false);
 const [display,setDisplay]=useState({companies:true,ai:true,pins:true});
 const detail=useRef<HTMLDialogElement>(null),customize=useRef<HTMLDialogElement>(null);
 const searchInput=useRef<HTMLInputElement>(null);
 const {theme:displayTheme,resolvedTheme:theme}=useEnterpriseDisplay();
 const t=(bn:string,en:string)=>language==='bn'?bn:en;
 const number=(value:number|null|undefined)=>value==null?'—':value.toLocaleString(language==='bn'?'bn-BD':'en-GB');
 const context=`${scope}:${view}`;
 const [previousContext,setPreviousContext]=useState(context);
 if(previousContext!==context){setPreviousContext(context);setSelection(null);setQuery('');setFilter('all');setShowAllActions(false);setDetailOpen(false);}
 useEffect(()=>{const dialog=detail.current;if(detailOpen&&!dialog?.open)dialog?.showModal();else if(!detailOpen&&dialog?.open)dialog.close();},[detailOpen]);
 useEffect(()=>{const dialog=customize.current;if(customizeOpen&&!dialog?.open)dialog?.showModal();else if(!customizeOpen&&dialog?.open)dialog.close();},[customizeOpen]);
 useEffect(()=>{if(!detailOpen&&!customizeOpen)return;const old=document.body.style.overflow;document.body.style.overflow='hidden';const media=window.matchMedia('(min-width: 1180px)');const resize=()=>{if(media.matches)setDetailOpen(false);};media.addEventListener('change',resize);return()=>{document.body.style.overflow=old;media.removeEventListener('change',resize);};},[detailOpen,customizeOpen]);
 useEffect(()=>{if(searchOpen)searchInput.current?.focus();},[searchOpen]);
 useEffect(()=>{
  const keyboard=(event:KeyboardEvent)=>{
   if((event.metaKey||event.ctrlKey)&&event.key.toLowerCase()==='k'&&!document.querySelector('dialog[open]')){event.preventDefault();setSearchOpen(true);searchInput.current?.focus();}
   if(event.key==='Escape'&&!document.querySelector('dialog[open]')){setQuery('');setSearchOpen(false);}
  };
  document.addEventListener('keydown',keyboard);return()=>document.removeEventListener('keydown',keyboard);
 },[]);
 function navigate(next:ControlView){setDrawerOpen(false);onView(next);}
 function select(next:Selection){setSelection(next);if(window.matchMedia('(max-width: 1179px)').matches)setDetailOpen(true);}
 function applyFilter(next:Filter){setFilter(next);setSelection(null);setShowAllActions(false);}
 const rows=useMemo(()=>scopeRows(snapshot,scope),[snapshot,scope]);
 const actions=useMemo(()=>buildActions(snapshot,scope),[snapshot,scope]);
 const availableRows=rows.filter(row=>row.status==='available'&&row.metrics);
 // A partial portfolio is explicitly labelled. Unknown company rows remain unknown.
 const availableTotal=combinedMetrics(availableRows);
 const scopedCompanies=Object.values(companies).filter(company=>scope==='all'||company.id===scope);
 const links=scopedCompanies.flatMap(company=>controlLinks(company.id).filter(link=>link.id!=='export').map(link=>({...link,company:company.id})));
 const normalized=query.trim().toLocaleLowerCase();
 const matches=(...values:string[])=>!normalized||values.join(' ').toLocaleLowerCase().includes(normalized);
 const actionList=actions.filter(action=>(filter==='all'||action.kind===filter)&&matches(companies[action.company].name,actionNames[action.kind].bn,actionNames[action.kind].en));
 const companyList=scopedCompanies.filter(company=>matches(company.name,company.domain||''));
 const linkList=links.filter(link=>matches(companies[link.company].name,link.bn,link.en,link.descriptionBn,link.descriptionEn));
 const selectedAction=selection?.type==='company'?undefined:actionList.find(action=>selection?.type==='action'&&action.id===selection.id)??actionList[0];
 const selectedCompany=scope!=='all'?scope:selection?.type==='company'?selection.id:selectedAction?.company;
 const selectedRow=rows.find(row=>row.id===selectedCompany);
 const activeLinks=selectedCompany?controlLinks(selectedCompany):[];
 const workspaceLink=activeLinks.find(link=>link.id==='workspace');
 const counts={overdue:availableTotal?.followupsOverdue,today:availableTotal?.followupsToday,new:availableTotal?.newLeads,passports:availableTotal?.passports};
 const hasData=Boolean(snapshot),unavailable=availableRows.length<scopedCompanies.length;
 const showOverview=!children&&view==='overview';
 const aiLink=activeLinks.find(link=>link.id==='ai-workspace');
 const learningLink=activeLinks.find(link=>link.id==='learning');
 const reviewLinks=activeLinks.filter(link=>['receipts','medical-payments','hourly-assignments'].includes(link.id));
 const agencyMode=view==='companies'?'directory':view==='inbox'?'crm':view==='permissions'?'permissions':view==='settings'?'settings':null;
 function languageControls(){return <div className={s.displayControls}><EnterpriseDisplayControls compact/></div>;}

 function navigation(mobile=false){return <>
  <div className={s.brand}><BrandLogo role="master" theme={theme} mode={!mobile&&sidebarHidden?'mark':'wordmark'}/>{mobile&&<button className={s.drawerClose} onClick={()=>setDrawerOpen(false)} aria-label={t('মেনু বন্ধ করুন','Close navigation')}><X size={20}/></button>}</div>
  <p className={s.navCaption}>{t('মাস্টার অপারেশনস','MASTER OPERATIONS')}</p>{grandMasterEligible&&<nav className={s.navigation} aria-label={t('প্রতিষ্ঠাতার লিংক','Founder shortcut')}><a className={`${s.navLink} ${motion.edge}`} href="/grand-master" title={t('গ্র্যান্ড মাস্টার','Grand Master')} aria-label={t('গ্র্যান্ড মাস্টার','Grand Master')}><Crown size={18}/><span>{t('গ্র্যান্ড মাস্টার','Grand Master')}</span></a></nav>}
  <nav className={s.navigation} aria-label="Platform">{!preview&&<a href="/admin?section=overview" className={[s.navLink,platformWorkspace && s.navActive].filter(Boolean).join(' ')} aria-current={platformWorkspace?'location':undefined}><ShieldCheck size={18}/><span>{t('মাস্টার প্রশাসন','Master administration')}</span></a>}{platformWorkspace&&!preview&&<a className={s.navLink} href="/workflow-center?role=master_admin"><Workflow size={18} aria-hidden="true"/><span>{t('কাজ ও অনুমোদন','Workflows & approvals')}</span></a>}{platformWorkspace&&!preview&&<a href={'/audit-center?'+new URLSearchParams({role:'master_admin'})} className={s.navLink}><ShieldCheck size={18} aria-hidden="true"/><span>{t('অডিট কেন্দ্র','Audit Center')}</span></a>}</nav>
  {mainGroups.map(group=><section key={group.en} className={s.navGroup}><p className={s.navCaption}>{group[language]}</p>
   <nav className={s.navigation} aria-label={group[language]}>{group.views.map(item=>{const Icon=icons[item];return <button key={item} data-nav-item={item} title={displayLabels[item][language]} aria-label={displayLabels[item][language]} className={`${motion.edge} ${view===item?s.navActive:''}`} aria-current={view===item?'page':undefined} onClick={()=>navigate(item)}><Icon size={18}/><span>{displayLabels[item][language]}</span></button>;})}</nav>
  </section>)}
  <div className={s.sidebarBottom}><div className={s.owner}><span className={s.avatar}>{accountInitial}</span><div><strong>{accountName}</strong><small>{t('মাস্টার অ্যাডমিন','Master Admin')}</small>{verifiedAccount&&<small className={s.verifiedAccount}>{verifiedAccount}</small>}</div><button className={s.iconButton} disabled={signingOut} onClick={onSignOut} aria-label={t('সাইন আউট','Sign out')}><LogOut size={16}/></button></div></div>
 </>;}
 function actionQueue(){return <section className={s.panel} aria-labelledby="action-queue-title"><div className={s.panelHeading}><h2 id="action-queue-title">{t('অগ্রাধিকার কাজ','Priority work')}</h2><button className={s.textButton} onClick={()=>setShowAllActions(!showAllActions)} aria-expanded={showAllActions}>{showAllActions?t('কম দেখুন','Show less'):t('সব দেখুন','View all')}<ArrowRight size={14}/></button></div><div className={s.filters} role="group" aria-label={t('কাজের ফিল্টার','Work queue filters')}>{(['all','overdue','today','new'] as Filter[]).map(item=><button key={item} className={filter===item?s.filterActive:''} aria-pressed={filter===item} onClick={()=>applyFilter(item)}>{filterNames[item][language]}</button>)}</div>{loading&&!snapshot?<div className={s.loadingRows} role="status"><span>{t('এজেন্সির তথ্য আনা হচ্ছে…','Loading agency records…')}</span><i/><i/><i/></div>:!snapshot?<div className={s.emptyState}><AlertCircle size={28}/><strong>{t('রেকর্ড এখনো আসেনি','Records have not loaded yet')}</strong><button className={s.secondaryButton} onClick={onRefresh}>{t('আবার চেষ্টা করুন','Try again')}</button></div>:actionList.length?<div className={s.actionList}>{actionList.slice(0,showAllActions?undefined:3).map(action=><div key={action.id} className={`${s.actionRow} ${selectedAction?.id===action.id?s.actionSelected:''}`}><button className={s.actionSelect} onClick={()=>select({type:'action',id:action.id})} aria-label={`${companies[action.company].name} · ${actionNames[action.kind][language]} · ${t('বিস্তারিত','Details')}`} aria-pressed={selectedAction?.id===action.id}><span className={`${s.actionIcon} ${s[action.kind]}`}>{action.kind==='new'?<Users size={20}/>:action.kind==='today'?<CalendarDays size={20}/>:<ClipboardList size={20}/>}</span><span className={s.actionCopy}><strong>{actionNames[action.kind][language]}</strong><small>{companies[action.company].name}</small></span><span className={s.actionMeta}><span className={`${s.statusPill} ${s[action.kind]}`}>{number(action.count)} {action.kind==='new'?t('নতুন','new'):action.kind==='today'?t('আজ','today'):t('বাকি','due')}</span>{action.kind==='overdue'&&<small className={s.dangerText}>{t('সময় পেরিয়েছে','Overdue')}</small>}</span></button><a className={s.actionCta} href={action.href}>{selectedAction?.id===action.id?t('তালিকা খুলুন','Open queue'):t('খুলুন','Open')}<ArrowRight size={15}/></a></div>)}</div>:<div className={s.emptyState}>{unavailable?<AlertCircle size={28}/>:<CheckCircle2 size={28}/>}<strong>{normalized?t('মিলে এমন কাজ নেই','No matching work'):unavailable?t('সম্পূর্ণ তথ্য পাওয়া যায়নি','Records are incomplete'):t('এই তালিকায় কাজ নেই','This queue is clear')}</strong><p>{unavailable?t('কিছু এজেন্সির তথ্য এখনও পাওয়া যায়নি। আবার হালনাগাদ করুন।','Some agency records are unavailable. Refresh to check their queues.'):t('অন্য ফিল্টার বেছে নিন বা এজেন্সি খুলুন।','Choose another filter or open an agency.')}</p></div>}</section>;}
 function quickControls(){const ids=['finance','central-services','staff','reports'];return <section className={s.quickControls}><h3>{t('দ্রুত অ্যাক্সেস','Quick access')}</h3><div className={s.quickGrid}>{ids.map(id=>{const link=activeLinks.find(item=>item.id===id);if(!link)return null;const Icon=id==='finance'?ChartNoAxesCombined:id==='staff'?Users:id==='reports'?FileText:Settings2;return <a key={id} href={link.href}><Icon size={17}/><span>{id==='central-services'?t('কেন্দ্রীয় সার্ভিস','Central Services'):id==='staff'?t('স্টাফ অ্যাক্সেস','Staff Access'):id==='finance'?t('হিসাব','Finance'):t('রিপোর্ট','Reports')}</span></a>;})}</div></section>;}
 function detailContent(mobile=false){
  const metrics=selectedRow?.status==='available'?selectedRow.metrics:null;
  const destination=selectedAction?.href??workspaceLink?.href;
  let description=unavailableDescription(selectedRow?.reason,language);
  if(selectedAction)description=t('দায়িত্ব, সময় ও সর্বশেষ নোট দেখে কাজ এগিয়ে নিন।','Review owners, dates and the latest notes to take the next step.');
  else if(metrics)description=t('এজেন্সির কাজ খুলুন বা সরাসরি লিংক ব্যবহার করুন।','Open the workspace or choose a direct link.');
  else if(!selectedRow&&loading)description=t('এজেন্সির রিপোর্ট আনা হচ্ছে…','Loading agency report…');
  return <><div className={s.detailHeader}><h2>{t('পরের পদক্ষেপ','Next step')}</h2>{mobile&&<button className={s.iconButton} aria-label={t('বিস্তারিত বন্ধ করুন','Close details')} onClick={()=>setDetailOpen(false)}><X size={20}/></button>}</div>{selectedCompany?<><div className={s.detailCompany}><Mark id={selectedCompany}/><strong>{companies[selectedCompany].name}</strong></div><div className={s.detailSummary}><h3>{selectedAction?`${number(selectedAction.count)} ${actionNames[selectedAction.kind][language]}`:t('এজেন্সির বর্তমান অবস্থা','Current agency records')}</h3><p>{description}</p>
  {metrics&&selectedRow?.source==='central-company-gateway'&&<p>{t('রিপোর্টের উৎস · এজেন্সির কেন্দ্রীয় গেটওয়ে','Report source · Central agency gateway')}</p>}
  {selectedRow?.status==='unavailable'&&<button type="button" className={s.textButton} disabled={loading} onClick={onRefresh}><RefreshCw size={14}/>{loading?t('আসছে…','Updating…'):t('রিপোর্ট আবার আনুন','Retry reports')}</button>}
  </div><div className={s.detailMetrics}><div><Users size={20}/><span><small>{t('নতুন লিড','New leads')}</small><strong>{number(metrics?.newLeads)}</strong></span></div><div><ContactRound size={20}/><span><small>{t('পাসপোর্ট','Passports')}</small><strong>{number(metrics?.passports)}</strong></span></div></div>{destination&&<a className={s.primaryButton} href={destination}>{selectedAction?selectedAction.kind==='new'?t('লিডের তালিকা খুলুন','Open lead queue'):t('ফলো-আপ তালিকা খুলুন','Open follow-up queue'):t('এজেন্সি খুলুন','Open agency')}<ArrowRight size={15}/></a>}{quickControls()}</>:<p className={s.empty}>{t('বিস্তারিত দেখতে একটি এজেন্সি বেছে নিন।','Choose an agency to see its details.')}</p>}</>;}
 function aiPanel(){return selectedCompany&&aiLink?<section className={s.aiPanel} aria-label="AI & Automation"><div className={s.aiHeading}><Sparkles size={18}/><h2>AI & Automation</h2></div><div className={s.detailCompany}><Mark id={selectedCompany}/><strong>{companies[selectedCompany].name}</strong></div><h3>{t('AI ও যোগাযোগ পরিচালনা করুন','Manage AI & communication')}</h3><p>{t('উত্তর পর্যালোচনা ও শেখানোর টুলস খুলুন।','Open reply review and learning tools.')}</p><div className={s.aiLinks}><a href={aiLink.href}>AI Workspace <ArrowUpRight size={13}/></a>{learningLink&&<a href={learningLink.href}>Learning Studio <ArrowUpRight size={13}/></a>}</div><p className={s.detailNote}><ShieldCheck size={13}/>{t('এজেন্সির বর্তমান অনুমতি ও নিয়ন্ত্রণ প্রযোজ্য','Existing agency permissions and controls apply')}</p></section>:null;}
 function pinnedModules(){return <section className={s.pinnedModules} aria-label={t('পিন করা মডিউল','Pinned modules')}><span className={s.pinnedLabel}><Pin size={16}/>{t('পিন করা মডিউল','Pinned modules')}</span>{['receipts','work','learning'].map(id=>{const link=activeLinks.find(item=>item.id===id);if(!link)return null;const Icon=id==='receipts'?FileText:id==='learning'?BookOpen:Workflow;return <a className={s.pinnedLink} href={link.href} key={id} title={selectedCompany?companies[selectedCompany].name:undefined}><Icon size={16}/>{id==='work'?t('মেডিকেল · তাকামুল · BMET','Medical · Takamol · BMET'):link[language]}</a>;})}<button className={s.textButton} onClick={()=>navigate('menus')}>{t('সব মডিউল','All modules')}<ArrowRight size={14}/></button></section>;}
 return <div className={s.shell} data-enterprise-palette="" data-enterprise-theme={displayTheme} data-workspace-palette={compactStaff?undefined:"master"} data-view={view} data-theme={theme} data-compact-staff={compactStaff||undefined} data-sidebar-hidden={!compactStaff&&sidebarHidden||undefined} lang={language}>
  <a className={s.skipLink} href="#master-control-content">{t('মূল কনটেন্টে যান','Skip to content')}</a>
  <aside id={`${navigationId}-sidebar`} className={s.sidebar} data-aurora-rail={!compactStaff&&sidebarHidden?true:undefined}><div className={s.sidebarContent}>{navigation()}</div></aside>
  <div className={s.workspace}>
   <header data-aurora-bar="workspace" className={s.topbar}>
    <div className={s.topTitle}>{!compactStaff&&<button className={`${s.iconButton} ${s.sidebarToggle}`} aria-label={sidebarHidden?t('সাইডবার দেখান','Show sidebar'):t('সাইডবার লুকান','Hide sidebar')} aria-expanded={!sidebarHidden} aria-controls={`${navigationId}-sidebar`} onClick={toggleSidebar}><Menu size={20}/></button>}<button className={`${s.iconButton} ${s.mobileMenu}`} aria-label={t('মেনু খুলুন','Open navigation')} aria-expanded={drawerOpen} aria-controls={`${navigationId}-drawer`} onClick={()=>setDrawerOpen(true)}><Menu size={20}/></button><span className={s.mobileBrand}><EnterpriseBrand on={theme} width={124}/></span><div className={s.breadcrumb}><span>Master</span><span>/</span><strong>{embeddedTitle||displayLabels[view][language]}</strong></div></div>
    {!children&&<label className={s.headerSearch} data-open={searchOpen}><Search size={16}/><input ref={searchInput} value={query} onChange={event=>setQuery(event.target.value)} placeholder={t('এজেন্সি, কাজ বা মেনু খুঁজুন…','Search agencies, work or menus…')} aria-label={t('এজেন্সি, কাজ ও মেনু খুঁজুন','Search agencies, work and menus')}/>{query?<button onClick={()=>{setQuery('');searchInput.current?.focus();}} aria-label={t('সার্চ মুছুন','Clear search')}><X size={16}/></button>:<kbd className={s.searchKey}>⌘ K</kbd>}</label>}
    <div className={s.topActions}>{languageControls()}{!children&&<button className={`${s.iconButton} ${s.mobileSearch}`} aria-label={t('খুঁজুন','Open search')} aria-expanded={searchOpen} onClick={()=>setSearchOpen(!searchOpen)}><Search size={18}/></button>}<NotificationBell company={scope==='all'?undefined:scope} identity="master-notifications" language={language} preview={preview} master className={s.iconButton}/><span className={s.topAvatar} aria-label={accountName}>{accountInitial}</span></div>
   </header>
   {!platformWorkspace&&!compactStaff&&view!=='operations'&&view!=='paid-services'&&view!=='price-book'&&view!=='inbox'&&<div className={s.scopebar} data-overview={showOverview||undefined} data-company-inbox={view==='companies'||undefined}><label className={s.scopeSelector}><span className={s.selectWrap}><select aria-label={t('এজেন্সি বেছে নিন','Select workspace agency')} value={scope} onChange={event=>onScope(event.target.value as CompanyScope)}><option value="all">{t('সব এজেন্সি','All agencies')}</option>{Object.values(companies).map(company=><option value={company.id} key={company.id}>{company.name}</option>)}</select><ChevronDown size={14}/></span></label><span className={s.scopeCount}>{number(scopedCompanies.length)} {t('এজেন্সি','companies')}</span><span className={s.scopeDate}>{snapshot?new Date(snapshot.checkedAt).toLocaleDateString(language==='bn'?'bn-BD':'en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Dhaka'}):'—'}</span>{showOverview&&<div className={s.overviewTools}><button className={s.customizeButton} onClick={()=>setCustomizeOpen(true)}><SlidersHorizontal size={15}/>{t('Workspace সাজান','Customize workspace')}</button><div className={s.coverageStatus} role="status"><i data-connected={hasData&&!unavailable&&!error}/><span>{loading?t('তথ্য হালনাগাদ হচ্ছে','Updating records'):hasData?`${number(availableRows.length)}/${number(scopedCompanies.length)} ${t('এজেন্সির তথ্য পাওয়া গেছে','agencies available')}`:t('তথ্যের অপেক্ষায়','Awaiting records')}</span>{unavailable&&!loading&&<button className={s.textButton} onClick={onRefresh}>{t('আবার চেষ্টা','Retry')}</button>}</div></div>}<div className={s.mobilePreferences}>{languageControls()}</div>{!children&&<div className={s.syncState}><button aria-label={t('তথ্য হালনাগাদ করুন','Refresh records')} disabled={loading} onClick={onRefresh}><RefreshCw size={14} className={loading?s.spinning:''}/><span>{loading?t('আসছে…','Updating…'):t('হালনাগাদ','Refresh')}</span></button></div>}</div>}
   <main data-aurora-content id="master-control-content" className={s.main} data-compact={true} data-paid-services={view==='paid-services'||undefined} data-company-inbox={view==='companies'||undefined} tabIndex={-1}>
    {!platformWorkspace && <h1 className={s.pageTitle}>{embeddedTitle||(grandMaster?t('গ্র্যান্ড মাস্টার ড্যাশবোর্ড','Grand Master Dashboard'):displayLabels[view][language])}</h1>}
    {grandMaster&&<GrandMasterPanel snapshot={snapshot} loading={loading} scope={scope} language={language} query={query} preview={preview}/>}
    {error&&<div className={error==='signout'?s.errorBanner:s.staleChip} role={error==='signout'?'alert':'status'}><AlertCircle size={14}/><p>{error==='signout'?t('সাইন আউট হয়নি। আবার চেষ্টা করুন।','Could not sign out. Please try again.'):t('কিছু তথ্য পুরোনো হতে পারে','Some figures may be stale')}</p><button disabled={error==='signout'?signingOut:loading} onClick={error==='signout'?onSignOut:onRefresh}>{t('আবার চেষ্টা করুন','Try again')}</button></div>}
    {normalized&&<section className={s.searchResults} aria-label={t('সার্চের ফলাফল','Search results')}><div className={s.panelHeading}><h2>{t('মিলে যাওয়া পেজ','Matching pages')} <span className={s.countPill}>{number(linkList.length)}</span></h2><button className={s.textButton} onClick={()=>setQuery('')}>{t('সার্চ বন্ধ','Clear search')}<X size={15}/></button></div><div className={s.searchResultGrid}>{linkList.slice(0,8).map(link=><a key={`${link.company}:${link.id}`} href={link.href}><span><strong>{link[language]}</strong><small>{companies[link.company].name}</small></span><ArrowUpRight size={16}/></a>)}</div>{!linkList.length&&<p className={s.empty}>{t('মিলে এমন পেজ পাওয়া যায়নি।','No matching pages found.')}</p>}{linkList.length>8&&<p className={s.searchHint}>{t('প্রথম ৮টি পেজ দেখানো হচ্ছে। আরও নির্দিষ্ট শব্দ লিখুন।','Showing the first 8 pages. Refine your search to find more.')}</p>}</section>}
    {children?<section className={s.embedded}>{children}</section>:<>
     {showOverview&&<>
      <section className={s.kpiSection} aria-label={t('কাজের সারসংক্ষেপ','Work summary')}>{(!hasData||unavailable)&&<p className={s.kpiContext}>{hasData?unavailable?t(`${number(scopedCompanies.length)}টির মধ্যে ${number(availableRows.length)}টি এজেন্সির হিসাব · বাকি তথ্য “—”`, `Totals cover ${number(availableRows.length)} of ${number(scopedCompanies.length)} agencies · unavailable records shown as “—”`):t('সব নির্বাচিত এজেন্সির বর্তমান হিসাব','Current records for all selected agencies'):t('এজেন্সির তথ্যের অপেক্ষায়','Awaiting agency records')}</p>}<div className={s.kpiGrid}>{(['overdue','today','new','passports'] as const).map(item=>{const Icon=item==='overdue'?ClipboardList:item==='today'?CalendarDays:item==='new'?Users:ContactRound;const labels={overdue:t('বকেয়া ফলো-আপ','Overdue follow-ups'),today:t('আজকের কাজ','Due today'),new:t('নতুন লিড','New leads'),passports:t('পাসপোর্ট','Passports')};return <button key={item} className={`${s.kpiCard} ${s[item]} ${filter===item?s.kpiActive:''}`} aria-pressed={item==='passports'?undefined:filter===item} onClick={()=>item==='passports'?navigate('operations'):applyFilter(item)}><span className={s.kpiIcon}><Icon size={24}/></span><span className={s.kpiCopy}><span>{labels[item]}</span><strong className={s.kpiValue}>{number(counts[item])}</strong></span></button>;})}</div></section>
      <div className={s.controlGrid}><div className={s.primaryColumn}>{view==='overview'&&actionQueue()}{display.ai&&aiLink&&selectedCompany&&<a className={s.mobileAiShortcut} href={aiLink.href}><Sparkles size={22}/><span><strong>AI Workspace</strong><small>{companies[selectedCompany].name} · {t('AI ও যোগাযোগের নিয়ন্ত্রণ','AI & communication controls')}</small></span><ChevronRight size={16}/></a>}</div><div className={s.sideColumn}><aside className={s.detailPanel} aria-label={t('নির্বাচিত কাজের বিস্তারিত','Selected work details')}>{detailContent()}</aside>{display.ai&&aiPanel()}</div></div>{display.pins&&pinnedModules()}
      {display.companies&&<MasterExecutiveOverview key={scope} agencies={companyList} rows={rows} scope={scope}
        language={language} loading={loading} error={Boolean(error)} preview={preview}
        onAgency={id=>select({type:'company',id})} onViewAll={()=>navigate('companies')}/>}
     </>}
     {agencyMode&&<AgenciesDashboard key={`${agencyMode}:${scope}`} mode={agencyMode} snapshot={snapshot} scope={scope} query={query}
      language={language} loading={loading} error={error} onScope={onScope} onRefresh={onRefresh} onClearSearch={()=>setQuery('')}
      registry={agencyRegistry} agencyIntake={agencyIntake} routing={leadRouting} hasCentralRouting={hasCentralRouting} preview={preview} previewRegistry={previewRegistry}/>}
     {view==='price-book'&&<PriceBookPanel language={language}/>}
     {!showOverview&&view!=='price-book'&&view!=='companies'&&view!=='inbox'&&view!=='permissions'&&<MasterSectionDashboard key={`${view}:${scope}`} view={view} scope={scope} snapshot={snapshot} query={query} language={language} loading={loading} error={error} onRefresh={onRefresh} onQuery={setQuery} onLanguage={changeLanguage}/>}
     {view==='settings'&&<section className={s.accountPanel}><div className={s.sectionIcon}><ShieldCheck size={22}/></div><div><h2>{t('আপনার অ্যাকাউন্ট','Your account')}</h2><p>{t('মালিকের মাস্টার অ্যাক্সেস · এজেন্সির অ্যাক্সেস আলাদাভাবে নিয়ন্ত্রিত।','Owner access · Agency access is managed separately.')}</p></div><button className={s.secondaryButton} disabled={signingOut} onClick={onSignOut}><LogOut size={17}/>{signingOut?t('সাইন আউট হচ্ছে…','Signing out…'):t('সাইন আউট','Sign out')}</button></section>}
    </>}
    <footer className={s.footer}><span>{preview?t('ডিজাইন প্রিভিউ · নমুনা তথ্য · Desktop + Mobile','Design preview · Sample data · Desktop + Mobile'):t('এজেন্সির তথ্য ও দায়িত্ব আলাদা থাকে','Agency records and ownership stay separate')}</span><span>PROBASHLINK · Master</span></footer>
   </main>
  </div>
  <nav className={s.mobileBottom} aria-label={t('মোবাইল নেভিগেশন','Mobile navigation')}>{(['overview','operations','companies'] as ControlView[]).map(item=>{const Icon=icons[item];return <button key={item} aria-current={view===item?'page':undefined} onClick={()=>navigate(item)}><Icon size={21}/><span>{item==='overview'?t('নিয়ন্ত্রণ','Control'):navLabels[item][language]}</span></button>})}<button aria-expanded={drawerOpen} onClick={()=>setDrawerOpen(true)}><MoreHorizontal size={22}/><span>{t('আরও','More')}</span></button></nav>
  <DashboardNavDrawer id={`${navigationId}-drawer`} open={drawerOpen} onClose={()=>setDrawerOpen(false)} desktopQuery="(min-width: 768px)"
   className={s.drawerDialog} label={t('ওয়ার্কস্পেস মেনু','Workspace menu')}><div className={s.drawerInner}>{navigation(true)}</div></DashboardNavDrawer>
  <dialog ref={detail} className={s.detailDialog} aria-label={t('কাজের বিস্তারিত','Work details')} onCancel={()=>setDetailOpen(false)} onClose={()=>setDetailOpen(false)}>{detailContent(true)}</dialog>
  <dialog ref={customize} className={s.customizeDialog} aria-labelledby="customize-title" onCancel={()=>setCustomizeOpen(false)} onClose={()=>setCustomizeOpen(false)}><div className={s.detailHeader}><h2 id="customize-title">{t('Workspace সাজান','Customize workspace')}</h2><button className={s.iconButton} onClick={()=>setCustomizeOpen(false)} aria-label={t('বন্ধ করুন','Close customization')}><X size={19}/></button></div><p>{t('এই ভিউতে কোন অংশগুলো দেখবেন, বেছে নিন।','Choose which sections to show in this view.')}</p><div className={s.customizeOptions}>{(['companies','ai','pins'] as const).map(key=><label className={s.displayToggle} key={key}><input type="checkbox" checked={display[key]} onChange={event=>setDisplay({...display,[key]:event.target.checked})}/><span>{key==='companies'?t('এজেন্সির সারসংক্ষেপ','Agency summary'):key==='ai'?'AI & Automation':t('পিন করা মডিউল','Pinned modules')}</span></label>)}</div><div className={s.customizeFooter}><button className={s.secondaryButton} onClick={()=>setDisplay({companies:true,ai:true,pins:true})}>{t('সব দেখান','Restore defaults')}</button><button className={s.primaryButton} onClick={()=>setCustomizeOpen(false)}><Check size={16}/>{t('সম্পন্ন','Done')}</button></div></dialog>
 </div>;
}
