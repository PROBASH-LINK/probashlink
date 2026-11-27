'use client';

import Link from 'next/link';
import {useEffect,useId,useState,type ReactNode} from 'react';
import {useRouter} from 'next/navigation';
import {Building2,ClipboardList,Crown,FileClock,Globe2,LayoutGrid,LockKeyhole,Megaphone,PanelLeftClose,PanelLeftOpen,Menu,MessageCircle,Settings2,ShieldCheck,Sparkles,Users,WalletCards,Workflow,X} from 'lucide-react';
import {useCollapsedRail} from '@/components/branding/AuroraNavigation';
import BrandLogo from '@/components/branding/BrandLogo';
import {companies} from '@/lib/master-dashboard/companies';
import {grandMasterHref,isCompanyScope,isControlView,isMasterSnapshot,type CompanyScope,type FounderView} from '@/lib/master-dashboard/control-center';
import type {MasterSnapshot} from '@/lib/master-dashboard/model';
import {ReadFailure,readJsonWithRetry} from '@/lib/dashboard/read-json';
import {createClient} from '@/utils/supabase/client';
import {useMasterLanguage} from './MasterDashboardPreferences';
import GrandMasterPanel from './GrandMasterPanel';
import AgenciesDashboard from './AgenciesDashboard';
import MasterSectionDashboard from './MasterSectionDashboard';
import FounderGovernance from './FounderGovernance';
import DashboardNavDrawer from './DashboardNavDrawer';
import type {Agency} from './AgencyIntake';
import s from './grand-master-dashboard.module.css';
import motion from './premium-dashboard-motion.module.css';

const navigation=[
 {id:'overview',bn:'পোর্টফোলিও',en:'Portfolio',icon:LayoutGrid},
 {id:'companies',bn:'প্রতিষ্ঠান',en:'Organizations',icon:Building2},
 {id:'menus',bn:'ওয়ার্কস্পেস ডিরেক্টরি',en:'Workspace directory',icon:LayoutGrid},
 {id:'inbox',bn:'লিড ও সিআরএম',en:'Leads & CRM',icon:MessageCircle},
 {id:'marketing',bn:'মার্কেটিং',en:'Marketing',icon:Megaphone},
 {id:'operations',bn:'নিয়োগ ও ভিসা',en:'Recruitment & visa',icon:ClipboardList},
 {id:'paid-services',bn:'পেইড সার্ভিস',en:'Paid services',icon:Workflow},
 {id:'representatives',bn:'আন্তর্জাতিক প্রতিনিধি',en:'International representatives',icon:Globe2},
 {id:'automation',bn:'AI ও অটোমেশন',en:'AI & automation',icon:Sparkles},
 {id:'staff',bn:'জনবল ও ভূমিকা',en:'People & roles',icon:Users},
 {id:'permissions',bn:'প্রতিষ্ঠানের অনুমতি',en:'Organization permissions',icon:ShieldCheck},
 {id:'delegation',bn:'Master অনুমতি',en:'Master delegation',icon:Users},
 {id:'finance',bn:'সমন্বিত অর্থ',en:'Global finance',icon:WalletCards},
 {id:'reports',bn:'পোর্টফোলিও রিপোর্ট',en:'Portfolio reports',icon:FileClock},
 {id:'security',bn:'নিরাপত্তা',en:'Security',icon:ShieldCheck},
 {id:'audit',bn:'অডিট',en:'Audit',icon:LockKeyhole},
 {id:'settings',bn:'সিস্টেম সেটিংস',en:'System settings',icon:Settings2},
] as const;
const navGroups=[
 {bn:'পোর্টফোলিও',en:'Portfolio',views:['overview','companies','menus','finance','reports']},
 {bn:'কার্যক্রম',en:'Operations',views:['inbox','marketing','operations','paid-services','representatives','automation']},
 {bn:'শাসন ও নিয়ন্ত্রণ',en:'Governance',views:['staff','permissions','delegation','security','audit','settings']},
] as const satisfies readonly {bn:string;en:string;views:readonly FounderView[]}[];

type Preview={snapshot:MasterSnapshot|null;loading:boolean;error:string;registry?:readonly Agency[];refresh:()=>void;navigate:(view:FounderView,scope:CompanyScope)=>void};
type Props={children?:ReactNode;directoryLanguage?:'bn'|'en';directoryLanguageHref?:string;view:FounderView;scope:CompanyScope;centralRegistry?:boolean;agencyRegistry?:ReactNode;hasCentralRouting?:boolean;leadRouting?:ReactNode;preview?:Preview};

export default function GrandMasterDashboard({view,scope,centralRegistry,agencyRegistry,hasCentralRouting,leadRouting,preview,children,directoryLanguage,directoryLanguageHref}:Props){
 const router=useRouter();
 const {language:preferredLanguage,setLanguage}=useMasterLanguage();
 const language=directoryLanguage??preferredLanguage;
 const searchScope=`${view}:${scope}`;
 const [search,setSearch]=useState({scope:searchScope,value:''});
 const query=search.scope===searchScope?search.value:'';
 const setQuery=(value:string)=>setSearch({scope:searchScope,value});
 const [revision,setRevision]=useState(0);
 const [signingOut,setSigningOut]=useState(false);
 const [signOutError,setSignOutError]=useState(false);
 const [navCollapsed,toggleRail]=useCollapsedRail('founder');
 const [drawerOpen,setDrawerOpen]=useState(false);
 const navigationId=useId();
 const [result,setResult]=useState<{revision:number;snapshot:MasterSnapshot|null;error:string}>({revision:-1,snapshot:null,error:''});
 const dataView=view==='overview'||view==='companies'||view==='finance'||view==='reports'||view==='staff';
 const isPreview=Boolean(preview);
 useEffect(()=>{
  if(isPreview||!dataView)return;
  const controller=new AbortController();
  void readJsonWithRetry('/api/admin/overview?workspace=grand-master',controller.signal).then((data:unknown)=>{
   if(!isMasterSnapshot(data))throw Error('INVALID_SNAPSHOT');
   if(!controller.signal.aborted)setResult({revision,snapshot:data,error:''});
  }).catch(error=>{
   if(controller.signal.aborted)return;
   if(error instanceof ReadFailure&&[401,403].includes(error.status)){
    setResult({revision,snapshot:null,error:'refresh'});
    if(error.status===401)window.location.replace('/login?workspace=grand-master');
    else window.location.reload();
    return;
   }
   setResult(previous=>({revision,snapshot:previous.snapshot,error:'refresh'}));
  });
  return ()=>controller.abort();
 },[revision,dataView,isPreview]);
 const snapshot=preview?preview.snapshot:result.snapshot;
 const loading=preview?preview.loading:dataView&&result.revision!==revision;
 const error=preview?preview.error:result.error;
 const t=(bn:string,en:string)=>language==='bn'?bn:en;
 const page=navigation.find(item=>item.id===view);
 const agencyMode=view==='companies'?'directory':view==='inbox'?'crm':view==='permissions'?'permissions':null;
 const companyFilter=isControlView(view)&&view!=='settings';
 function navigate(nextView:FounderView,nextScope:CompanyScope){
  if(preview)preview.navigate(nextView,nextScope);
  else router.push(grandMasterHref(nextView,nextScope));
 }
 function refresh(){
  if(preview){preview.refresh();return;}
  if(view==='companies')window.dispatchEvent(new Event('probashlink:refresh-agency-intake'));
  setRevision(value=>value+1);
 }
 async function signOut(){
  setSigningOut(true);setSignOutError(false);
  try{
   const {error}=await (await createClient()).auth.signOut({scope:'local'});
   if(error)throw error;
   window.location.replace('/login?workspace=grand-master');
  }catch{setSigningOut(false);setSignOutError(true);}
 }
 const receiptCount=new Map(snapshot?.companies.filter(row=>row.status==='available').map(row=>[row.id,row.moneyReceipts])??[]);
 const sectionProps={snapshot,scope,query,language,loading,error,onRefresh:refresh,onQuery:setQuery,onLanguage:setLanguage};
 function renderNavigation(closeMobile=false){
  return <nav className={s.navigation} aria-label={t('Founder নেভিগেশন','Founder navigation')}>
   {navGroups.map(group=><div className={s.navGroup} key={group.en}><p>{group[language]}</p>
    {navigation.filter(item=>(group.views as readonly FounderView[]).includes(item.id)).map(({id,icon:Icon,...label})=>
     <Link key={id} data-nav-item={id} title={label[language]} aria-label={label[language]} href={grandMasterHref(id,scope)} prefetch={false} aria-current={view===id?'page':undefined} className={motion.edge}
      onClick={closeMobile?event=>{if(!event.ctrlKey&&!event.metaKey&&!event.shiftKey&&!event.altKey)setDrawerOpen(false);}:undefined}>
      <Icon size={17} aria-hidden="true"/><span>{label[language]}</span>
     </Link>)}</div>)}
  </nav>;
 }
 return <div className={s.workspace} data-role="founder" data-workspace-palette="" lang={language}>
  <div className={s.dashboardLayout} data-nav-collapsed={navCollapsed||undefined}>
  <aside id={`${navigationId}-rail`} className={s.sidebar} data-aurora-rail={navCollapsed||undefined}><div className={s.sidebarContent}><div className={s.railBrand}><BrandLogo role="master" theme="dark" mode={navCollapsed?'mark':'wordmark'}/></div>{renderNavigation()}</div></aside>
  <div className={s.dashboardContent}>
  <header data-aurora-bar="workspace" className={s.header}>
   <div className={s.brand}><button type="button" className={s.navToggle} aria-label={navCollapsed?t('মেনু খুলুন','Show navigation'):t('মেনু লুকান','Hide navigation')}
    aria-controls={`${navigationId}-rail`} aria-expanded={!navCollapsed} onClick={toggleRail}>{navCollapsed?<PanelLeftOpen size={20}/>:<PanelLeftClose size={20}/>}</button>
    <button type="button" className={s.mobileToggle} aria-label={t('মেনু খুলুন','Open navigation')} aria-controls={`${navigationId}-drawer`}
     aria-expanded={drawerOpen} onClick={()=>setDrawerOpen(true)}><Menu size={20} aria-hidden="true"/></button>

    <span className={s.mobileBrand}><BrandLogo role="master" theme="dark" compact/></span>
    <div><Crown size={22} aria-hidden="true"/><h1>{t('গ্র্যান্ড মাস্টার ড্যাশবোর্ড','Grand Master Dashboard')}</h1></div></div>
   <div className={s.headerActions}>
    <button type="button" onClick={()=>{setLanguage(language==='bn'?'en':'bn');if(directoryLanguageHref)router.push(directoryLanguageHref);}} aria-label={t('ইংরেজি বেছে নিন','Switch to Bangla')}>{language==='bn'?'EN':'বাংলা'}</button>
    {!preview&&<><Link href={`/grand-master/workspaces?${new URLSearchParams({lang:language,...(scope==='all'?{}:{agency:scope})})}`} prefetch={false}>{t('প্রতিষ্ঠানের ওয়ার্কস্পেস','Organization workspaces')}</Link><Link href="/admin" prefetch={false}>{t('Master অপারেশনস','Master Operations')}</Link><button type="button" disabled={signingOut} onClick={()=>void signOut()}>{t('সাইন আউট','Sign out')}</button></>}
   </div>
  </header>
  <main className={s.main} data-aurora-content>
   {preview&&<p className={s.notice}>{t('ডিজাইন প্রিভিউ · নমুনা তথ্য','Design preview · Sample data')}</p>}
   {signOutError&&<p role="alert">{t('সাইন আউট করা যায়নি।','Could not sign out.')}</p>}
   {children?<><h2 className={s.viewTitle}>{t('প্রতিষ্ঠানের ওয়ার্কস্পেস','Organization workspaces')}</h2>{children}</>:<>
   {page&&view!=='overview'&&<h2 className={s.viewTitle}>{page[language]}</h2>}
   {companyFilter&&<div className={s.filters}>
    <label>{t('প্রতিষ্ঠান','Organization')}<select value={scope} onChange={event=>{
     if(isCompanyScope(event.target.value))navigate(view,event.target.value);
    }}>
     <option value="all">{t('সব প্রতিষ্ঠান','All organizations')}</option>
     {Object.values(companies).map(company=><option value={company.id} key={company.id}>{company.name}</option>)}
    </select></label>
    <label>{t('খুঁজুন','Search')}<input type="search" value={query} onChange={event=>setQuery(event.target.value)}/></label>
    {dataView&&<button type="button" onClick={refresh} disabled={loading}>{t('হালনাগাদ করুন','Refresh')}</button>}
   </div>}
   {view==='overview'&&error&&<p className={s.notice} role="status">{t('পোর্টফোলিও হালনাগাদ করা যায়নি।','The portfolio could not be refreshed.')}</p>}
   {view==='overview'&&<GrandMasterPanel key={`${scope}:${query}`} snapshot={snapshot} loading={loading} scope={scope} language={language} query={query} preview={isPreview}/>}
   {agencyMode&&<AgenciesDashboard key={`${agencyMode}:${scope}`} mode={agencyMode} {...sectionProps} registry={agencyRegistry} agencyIntake={centralRegistry?'read':undefined}
    hasCentralRouting={hasCentralRouting} routing={leadRouting}
    onScope={next=>navigate(view,next)} onClearSearch={()=>setQuery('')} preview={isPreview} previewRegistry={preview?.registry}/>}
   {view==='finance'&&<section className={s.governance}>
    <h3>{t('প্রতিষ্ঠানভিত্তিক রসিদের সংখ্যা','Receipt coverage by organization')}</h3>
    {error&&<p role="status">{t('রসিদের তথ্য হালনাগাদ করা যায়নি।','Receipt coverage could not be refreshed.')}</p>}
    <dl>{Object.values(companies).filter(company=>(scope==='all'||company.id===scope)&&
     company.name.toLowerCase().includes(query.trim().toLowerCase())).map(company=><div key={company.id}>
     <dt>{company.name}</dt><dd>{receiptCount.get(company.id)?.toLocaleString(language)??t('তথ্য অনুপলব্ধ','Unavailable')}</dd>
    </div>)}</dl>
   </section>}
   {isControlView(view)&&view!=='overview'&&view!=='companies'&&view!=='settings'&&view!=='permissions'&&view!=='inbox'&&
    <MasterSectionDashboard key={`${view}:${scope}`} view={view} {...sectionProps} grandMaster/>}
   {!preview&&view==='delegation'&&<FounderGovernance key="delegation" view="people" language={language}/>}
   {view==='security'&&<section className={s.governance}><h3>{t('প্রবেশাধিকার যাচাই','Access verification')}</h3>
    <p>{preview?t('নমুনা সেশন','Sample session'):t('Founder পরিচয় এবং Master অনুমতি সার্ভারে যাচাই করা হয়েছে।','The server verified Founder identity and Master access.')}</p>
    {!preview&&<div className="flex flex-wrap gap-4"><Link href={grandMasterHref('delegation',scope)}>{t('প্রবেশাধিকার পরিচালনা','Manage access')}</Link><Link href={grandMasterHref('audit',scope)}>{t('অডিট দেখুন','Review audit')}</Link></div>}
   </section>}
   {!preview&&view==='audit'&&<FounderGovernance key="audit" view="audit" language={language}/>}
   {view==='settings'&&<section className={s.governance}><h3>{t('সার্ভারের বর্তমান কনফিগারেশন','Current server configuration')}</h3>
    {preview?<p>{t('নমুনা পরিবেশ','Sample environment')}</p>:<dl>
     <div><dt>{t('Central রেজিস্ট্রি','Central registry')}</dt><dd>{centralRegistry?t('সক্রিয়','Enabled'):t('বন্ধ','Disabled')}</dd></div>
     <div><dt>{t('প্রতিষ্ঠান নিবন্ধন','Organization registration')}</dt><dd>{agencyRegistry?t('সক্রিয়','Enabled'):t('বন্ধ','Disabled')}</dd></div>
    </dl>}
   </section>}
   {!preview&&view==='settings'&&<FounderGovernance key="settings" view="settings" language={language}/>}
   </>}
  </main>
  </div>
  </div>
  <DashboardNavDrawer id={`${navigationId}-drawer`} open={drawerOpen} onClose={()=>setDrawerOpen(false)}
   desktopQuery="(min-width: 901px)" className={s.mobileDrawer} label={t('ওয়ার্কস্পেস মেনু','Workspace navigation')}>
   <div className={s.drawerBody}><div className={s.drawerHeading}><BrandLogo role="master" theme="dark" compact/><strong>{t('গ্র্যান্ড মাস্টার','Grand Master')}</strong>
    <button type="button" aria-label={t('মেনু বন্ধ করুন','Close navigation')} onClick={()=>setDrawerOpen(false)}><X size={20} aria-hidden="true"/></button></div>
   {renderNavigation(true)}</div>
  </DashboardNavDrawer>
 </div>;
}
