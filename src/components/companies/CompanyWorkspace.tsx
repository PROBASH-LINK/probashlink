'use client';
import {createThawabetReceipts} from '@/lib/companies/thawabet-receipts';
import {createSrpOperations} from '@/lib/companies/srp-operations';
import {createMahmudaOperations} from '@/lib/companies/mahmuda-operations';
import {createAymanOperations} from '@/lib/companies/ayman-operations';
import {CompanyRuntime,useWorkspaceCompany} from './CompanyRuntime';
import {hasCompanyFinance,companies,companyDetails,companyLabels,type IsolatedCompanyId} from '@/lib/companies/catalog';
import {useMemo,useEffect,useState,useRef,type ReactNode} from 'react';
import dynamic from 'next/dynamic';
import {ArrowLeft,ArrowRight,RefreshCw,Search,X} from 'lucide-react';
import {companyModules,isCompanyModule,type CompanyModule,type CompanyRows} from '@/lib/companies/modules';
import {canOpenCompanySection} from '@/lib/companies/module-access';
import styles from './company-workspace.module.css';
import ThawabetShell from './ThawabetShell';
const CompanyAccount=dynamic(()=>import('./CompanyAccount'),{loading:ModuleLoading});
const FitCardTool=dynamic(()=>import('@/components/tools/FitCardTool'),{loading:ModuleLoading});
const CompanyTools=dynamic(()=>import('./CompanyTools'),{loading:ModuleLoading});
const ThawabetDashboard=dynamic(()=>import('./ThawabetDashboard'),{loading:ModuleLoading});
import ThawabetOverview from './ThawabetOverview';
import AccountsHome from '@/components/accounts/AccountsHome';
import OperationsHome from '@/components/it-operations/OperationsHome';
const LegacyPassportWorkspace=dynamic(()=>import('@/components/operations/LegacyPassportWorkspace'),{loading:ModuleLoading});
import StaffHome from '@/components/staff-dashboard/StaffHome';
import {operationsWorkspaceSelected} from '@/components/it-operations/navigation';
const ThawabetStaffDirectory=dynamic(()=>import('./ThawabetStaffDirectory'),{loading:ModuleLoading});
const ThawabetPassports=dynamic(()=>import('./ThawabetPassports'),{loading:ModuleLoading});
const ThawabetSavings=dynamic(()=>import('./ThawabetSavings'),{loading:ModuleLoading});
const ThawabetChats=dynamic(()=>import('./ThawabetChats'),{loading:ModuleLoading});
const ThawabetFollowUps=dynamic(()=>import('./ThawabetFollowUps'),{loading:ModuleLoading});
const ThawabetWorkflow=dynamic(()=>import('./ThawabetWorkflow'),{loading:ModuleLoading});
const MoneyReceiptWorkspace=dynamic(()=>import('@/components/finance-center/MoneyReceiptWorkspace'),{loading:ModuleLoading});
const PaidServicesWorkspace=dynamic(()=>import('@/components/paid-services/PaidServicesWorkspace'),{loading:ModuleLoading});
const MahmudaFinanceWorkspace=dynamic(()=>import('@/components/mahmuda-finance/MahmudaFinanceWorkspace'),{loading:ModuleLoading});
const MahmudaWorkCategories=dynamic(()=>import('./MahmudaWorkCategories'),{loading:ModuleLoading});
const AymanFinanceWorkspace=dynamic(()=>import('@/components/ayman-finance/AymanFinanceWorkspace'),{loading:ModuleLoading});
const AymanWorkCategories=dynamic(()=>import('./AymanWorkCategories'),{loading:ModuleLoading});
import {createCompanyReaders} from '@/lib/companies/preview-reader';
const WorkCenter=dynamic(()=>import('@/components/work-center/WorkCenter'),{loading:ModuleLoading});

const OfficeCategories=dynamic(()=>import('@/components/office-categories/OfficeCategories'),{loading:ModuleLoading});

import {usePathname,useSearchParams} from 'next/navigation';
import {signOut} from '@/lib/security/browser-session';
function ModuleLoading(){return <div className={styles.empty} role="status">Loading workspace…</div>;}
export type Section='account'|'fit-card'|'tools'|'overview'|'connections'|'reports'|'office-categories'|'work-center'|'paid-services'|CompanyModule;

function errorText(status:number){return status===401?'Your session has expired. Sign in again.':status===403?'Your account does not have access to this agency.':'Could not load this information. Please try again.';}
function display(value:unknown){return value===null||value===undefined||value===''?'—':typeof value==='boolean'?(value?'Yes':'No'):String(value);}
function EmbeddedWorkspace({children}:{children:ReactNode}){return <>{children}</>;}
function CompanyWorkspaceContent({initialSection='overview',profile,embedded=false,inboxReadOnly=false,assignedInboxLink,nativeWhatsAppMode,centralInquiryEnabled}:{centralInquiryEnabled?:boolean;initialSection?:Section;embedded?:boolean;inboxReadOnly?:boolean;assignedInboxLink?:ReactNode;nativeWhatsAppMode?:'native'|'read-only';profile:{id:string;name:string;username:string;role:'Staff'|'HR'|'Admin'|'Operations';authUserId?:string;identityScope?:'company'|'management'}}){
 const company=useWorkspaceCompany();const {workReader:thawabetWorkReader,officeReader:thawabetOfficeReader}=createCompanyReaders(company);const operations=useMemo(()=>company==='srp'?createSrpOperations(profile):company==='mahmuda'?createMahmudaOperations(profile):company==='ayman'?createAymanOperations(profile):createThawabetReceipts(profile),[company,profile]);const receiptAdapter=useMemo(()=>({company,profile,operations,brand:{name:companies[company].name,license:companies[company].license,...companyDetails[company]},name:companies[company].name,readOnly:!operations,load:()=>createCompanyReaders(company).readCompanyRows('receipts','module')}),[company,profile,operations]);
 const Shell=embedded?EmbeddedWorkspace:ThawabetShell;
 const section=initialSection;const financeSection=hasCompanyFinance(company)&&['work-center','commissions','costs','expenses','transactions','settlements','reports'].includes(section);const params=useSearchParams(),pathname=usePathname();const officeTab=params.get('tab');
 const operationsView=!embedded&&section==='overview'&&(profile.role==='Operations'||operationsWorkspaceSelected(company,profile.role,pathname,params));
 const[page,setPage]=useState(1),[search,setSearch]=useState(''),[draft,setDraft]=useState(''),[refresh,setRefresh]=useState(0),[result,setResult]=useState<{key:string;data?:CompanyRows;error?:string}>(),[selected,setSelected]=useState<Record<string,unknown>|null>(null);
 const key=`${company}:${section}:${page}:${search}:${refresh}`;
 const data=result?.key===key?result.data:undefined,error=result?.key===key?result.error:undefined;
 const dialog=useRef<HTMLDialogElement>(null);
 useEffect(()=>{if(selected)dialog.current?.showModal();else dialog.current?.close();},[selected]);
 useEffect(()=>{
  if(financeSection||hasCompanyFinance(company)&&section==='categories'||!isCompanyModule(section)||section==='staff'||section==='passports'||section==='workflow'||section==='receipts'||section==='leads'||section==='expenses'||section==='followups')return;
  const abort=new AbortController();
  fetch(`/api/companies/${company}/modules?${new URLSearchParams({module:section,page:String(page),search})}`,{signal:abort.signal,cache:'no-store'}).then(async response=>{
   if(!response.ok)throw Error(errorText(response.status));const value=await response.json();
   if(value.company!==company||value.module!==section||value.page!==page)throw Error('Could not verify this information. Please try again.');
   if(!abort.signal.aborted)setResult({key,data:value});
  }).catch(e=>{if(!abort.signal.aborted)setResult({key,error:e instanceof Error?e.message:'Could not load this information.'});});
  return()=>abort.abort();
 },[company,section,page,search,key,financeSection]);

 const FinanceWorkspace=company==='ayman'?AymanFinanceWorkspace:MahmudaFinanceWorkspace;
 const WorkCategories=company==='ayman'?AymanWorkCategories:MahmudaWorkCategories;
 if(profile.role==='Operations'&&['passports','workflow'].includes(section))return <Shell profile={profile} onSignOut={()=>{void signOut();}}><LegacyPassportWorkspace key={`${company}:${profile.id}:${section}`} company={company} profile={profile} workflow={section==='workflow'}/></Shell>;
 if(section==='account')return <Shell profile={profile} onSignOut={()=>{void signOut();}}>{profile.identityScope==='management'?<section className={styles.moduleContent}><h1>My account · আমার অ্যাকাউন্ট</h1><p>Your Master account uses your own profile across agencies.</p><a href="/management/dashboard/profile">Open my profile · নিজের প্রোফাইল খুলুন</a></section>:<CompanyAccount company={company}/>}</Shell>;
 if(section==='fit-card')return <Shell profile={profile} onSignOut={()=>{void signOut();}}><FitCardTool key={`${company}:${profile.authUserId??profile.id}`} company={company}/></Shell>;
 if(section==='tools')return <Shell profile={profile} onSignOut={()=>{void signOut();}}><CompanyTools company={company} role={profile.role}/></Shell>;
 if(financeSection)return <Shell profile={profile} onSignOut={()=>{void signOut();}}><FinanceWorkspace masterView={embedded} initialPassportId={params.get('passport_id')??''} initialTab={section==='commissions'?'commissions':section==='settlements'||section==='transactions'?'settlements':section==='paid-services'||section==='work-center'?'services':section==='costs'&&embedded?'private':section==='costs'||section==='expenses'?'office':'overview'}/></Shell>;
 if(hasCompanyFinance(company)&&section==='categories')return <Shell profile={profile} onSignOut={()=>{void signOut();}}><WorkCategories/></Shell>;
 if(section==='leads'){
  const inbox=<ThawabetChats embedded={embedded} centralInquiryEnabled={centralInquiryEnabled} profile={profile} inboxReadOnly={inboxReadOnly} assignedInboxLink={assignedInboxLink} nativeWhatsAppMode={nativeWhatsAppMode}/>;
  return profile.role==='Staff'&&!embedded?<Shell profile={profile} onSignOut={()=>{void signOut();}}>{inbox}</Shell>:inbox;
 }
 if(section==='paid-services'&&hasCompanyFinance(company))return <Shell profile={profile} onSignOut={()=>{void signOut();}}><FinanceWorkspace masterView={embedded} initialTab="services" servicesOnly/></Shell>;
 if(section==='paid-services')return <Shell profile={profile} onSignOut={()=>{void signOut();}}><PaidServicesWorkspace key={company} company={company}/></Shell>;
 const spec=isCompanyModule(section)?companyModules[section]:null;
 return <Shell profile={profile} onSignOut={()=>{void signOut();}}>
   {section==='followups'?<ThawabetFollowUps teamView={profile.role==='Admin'}/>:section==='expenses'?<ThawabetSavings/>:section==='work-center'?<WorkCenter company={company} activeTab={officeTab==='takamol'||officeTab==='bmet'?officeTab:'medical'} workspace={thawabetWorkReader}/>:section==='receipts'?<MoneyReceiptWorkspace company={company} workspace={receiptAdapter}/>:section==='office-categories'?<OfficeCategories company={company} activeTab={officeTab==='work'||officeTab==='takamol'?officeTab:'offices'} workspace={thawabetOfficeReader}/>:section==='workflow'?<ThawabetWorkflow profile={profile}/>:section==='passports'?<ThawabetPassports profile={profile}/>:section==='staff'?<ThawabetStaffDirectory/>:<div className={styles.moduleContent}>{section!=='overview'&&<div className={styles.heading}><div><p>{companyLabels[company]}</p><h1>{spec?.title??(section==='reports'?'CRM & operations report':'Agency connections')}</h1></div>{spec&&<button className={styles.iconButton} aria-label="Refresh records" onClick={()=>setRefresh(n=>n+1)}><RefreshCw size={18}/></button>}</div>}
   {section==='overview'?(operationsView||profile.role==='Operations'?<OperationsHome/>:!embedded&&profile.role==='HR'?<AccountsHome hrHome/>:!embedded&&profile.role==='Staff'?<StaffHome/>:<ThawabetOverview role={profile.role} companyAdmin={!embedded&&profile.role==='Admin'}/>):section==='reports'?<ThawabetDashboard reportsOnly/>:section==='connections'?<div className={styles.connections}><article><h2>Agency connections</h2><strong>{companyLabels[company]}</strong>{embedded?<a href={`/admin/ai/control?company=${company}`}>Manage in Master Dashboard <ArrowRight size={15}/></a>:<p>Connections are managed by the Master account.</p>}</article></div>:spec?<>
    <nav className={styles.moduleTabs} aria-label="Related agency modules">{(['receipts','expenses','costs','commissions','transactions','settlements'].includes(section)?['receipts','expenses','costs','commissions','transactions','settlements']:[]).filter(id=>canOpenCompanySection(company,profile.role,id)).map(id=><a key={id} href={`/management/agencies/${company}?module=${id}`} aria-current={section===id?'page':undefined}>{companyModules[id as CompanyModule].title}</a>)}</nav>
    <div className={styles.toolbar}>{spec.search.length>0&&<form onSubmit={e=>{e.preventDefault();setSearch(draft.trim());setPage(1);setSelected(null);}}><Search size={17}/><input aria-label={`Search ${spec.title}`} placeholder={`Search ${spec.title.toLowerCase()}…`} maxLength={80} value={draft} onChange={e=>setDraft(e.target.value)}/><button type="submit">Search</button></form>}<span>{data?`${data.total.toLocaleString('en-US')} records`:'Loading records…'}</span></div>
    {error?<div className={styles.empty} role="alert"><p>{error}</p><button onClick={()=>setRefresh(n=>n+1)}>Try again</button></div>:!data?<div className={styles.empty} role="status">Loading {spec.title.toLowerCase()}…</div>:!data.rows.length?<div className={styles.empty}>No records found.</div>:<div className={styles.tableWrap}><table><thead><tr>{Object.entries(spec.columns).map(([field,label])=><th key={field}>{label}</th>)}</tr></thead><tbody>{data.rows.map((row,index)=><tr key={String(row.id??index)}>{Object.keys(spec.columns).map((field,i)=><td key={field}>{i===0?<button className={styles.record} onClick={()=>setSelected(row)} aria-label={`View record ${row.id}`}>{display(row[field])}</button>:field==='status'?<span className={styles.status}>{display(row[field])}</span>:display(row[field])}</td>)}</tr>)}</tbody></table></div>}
    {data&&<div className={styles.pagination}><span>Page {page} of {Math.max(1,Math.ceil(data.total/data.pageSize))}</span><button disabled={page===1} onClick={()=>{setSelected(null);setPage(n=>n-1);}}><ArrowLeft size={15}/>Previous</button><button disabled={page*data.pageSize>=data.total} onClick={()=>{setSelected(null);setPage(n=>n+1);}}>Next<ArrowRight size={15}/></button></div>}
   </>:null}</div>}
  <dialog ref={dialog} className={styles.detail} aria-label="Record details" onCancel={()=>setSelected(null)} onClose={()=>setSelected(null)}>{selected&&spec&&<><header><h2>{spec.title} · #{display(selected.id)}</h2><button autoFocus aria-label="Close record details" onClick={()=>setSelected(null)}><X size={20}/></button></header><dl>{Object.entries(selected).map(([k,v])=><div key={k}><dt>{(spec.columns as Record<string,string>)[k]??k.replaceAll('_',' ')}</dt><dd>{display(v)}</dd></div>)}</dl></>}</dialog>
 </Shell>;
}

export default function CompanyWorkspace(props:Parameters<typeof CompanyWorkspaceContent>[0]&{company:IsolatedCompanyId}){
 const {company,...rest}=props;
 const {authUserId,identityScope,id,username,role}=rest.profile;
 const identity=JSON.stringify([company,authUserId,identityScope,id,username,role]);
 return <CompanyRuntime key={identity} company={company}><CompanyWorkspaceContent {...rest}/></CompanyRuntime>;
}
