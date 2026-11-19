'use client';
import {useMasterHref} from '@/components/master-dashboard/MasterModuleNavigation';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import {useRef,useState} from 'react';
import {useRouter,useSearchParams} from 'next/navigation';
import {Building2,Wallet,BriefcaseBusiness} from 'lucide-react';
import {Toaster} from '@/components/theme/ThemedToaster';
import {useCountry} from '@/context/CountryContext';
import type {KsaWorkspace} from '@/lib/company-finance/ksa-client';
import css from './ksa-expenses.module.css';
import {useMasterLanguage} from '@/components/master-dashboard/MasterDashboardPreferences';
const loading=()=> <div role="status" className={css.loading}>তথ্য লোড হচ্ছে…</div>;
const MasterWork=dynamic(()=>import('./MasterWorkLedger'),{loading});
const MasterVisa=dynamic(()=>import('./VisaSupplierLedger'),{loading});
const Visa=dynamic(()=>import('./VisaExpense'),{loading});
const Work=dynamic(()=>import('./WorkExpense'),{loading});
const tabs=[{id:'visa',label:'Visa expense',description:'ভিসা বিল ও পেমেন্ট',Icon:Wallet,Panel:Visa},{id:'work',label:'Work expense',description:'কাজ, কাফালা ও পেমেন্ট',Icon:BriefcaseBusiness,Panel:Work}] as const;
type Tab=typeof tabs[number]['id'];
export default function KsaExpenses({activeTab,workspace,masterAlIslah=false,canOpenMaster=false,inWorkflow=false}:{activeTab:Tab;workspace?:KsaWorkspace;masterAlIslah?:boolean;canOpenMaster?:boolean;inWorkflow?:boolean}){
 const masterHref=useMasterHref();
 const {language}=useMasterLanguage();
 const masterEnglish=masterAlIslah&&language==='en';
 const {selectedCountry}=useCountry(),router=useRouter(),params=useSearchParams();
 const [visited,setVisited]=useState<Tab[]>([activeTab]);const tablist=useRef<HTMLDivElement>(null);
 if(!visited.includes(activeTab))setVisited(previous=>[...previous,activeTab]);
 function href(tab:Tab){if(workspace)return workspace.preview?`/upgrade-preview/company-finance?company=${workspace.company}&view=ksa&tab=${tab}`:`/admin/companies/${workspace.company}/ksa?tab=${tab}`;const query=new URLSearchParams(params.toString());query.set('tab',tab);return masterHref(`/management/dashboard/ksa-expenses?${query}`);}
 return <section className={css.workspace} aria-labelledby="ksa-expenses-title">
 <Toaster position="top-center"/>
 <header className={css.header}><div><p><Building2 size={15}/> OPERATIONS</p><h1 id="ksa-expenses-title">KSA Expenses</h1><span>{masterEnglish?'Visa bills, work costs and payments.':'ভিসা ও কাজের খরচ — সব হিসাব এক জায়গায়।'}</span></div><small>{masterAlIslah||(!workspace&&activeTab==='work')?'Saudi Arabia':workspace?.name??selectedCountry}</small></header>
 {!inWorkflow&&<div ref={tablist} role="tablist" aria-label="KSA Expenses services" className={css.tabs} onKeyDown={event=>{
 if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;event.preventDefault();
 const index=tabs.findIndex(t=>t.id===activeTab);const next=event.key==='Home'?0:event.key==='End'?tabs.length-1:(index+(event.key==='ArrowRight'?1:tabs.length-1))%tabs.length;
 tablist.current?.querySelectorAll<HTMLAnchorElement>('[role=tab]')[next]?.focus();router.push(href(tabs[next].id),{scroll:false});
 }}>{tabs.map(({id,label,description,Icon})=><Link key={id} role="tab" id={`service-tab-${id}`} aria-controls={`service-panel-${id}`} aria-selected={activeTab===id} tabIndex={activeTab===id?0:-1} href={href(id)} scroll={false} prefetch={false}><Icon size={21}/><span><strong>{label}</strong><small>{masterEnglish?(id==='visa'?'Bills and payments':'Work, Kafala and payments'):description}</small></span></Link>)}</div>}
 {tabs.map(({id})=><div role="tabpanel" id={`service-panel-${id}`} aria-labelledby={inWorkflow?`workflow-tab-${id}`:`service-tab-${id}`} key={id} hidden={activeTab!==id} className={css.panel}>{(activeTab===id||visited.includes(id))&&(masterAlIslah&&id==='visa'?<MasterVisa/>:id==='visa'&&workspace&&!workspace.parties.length?<p role="status">নিজ কোম্পানির সরবরাহকারী আগে যুক্ত করুন।</p>:masterAlIslah&&id==='work'?<MasterWork/>:id==='work'?<Work key={inWorkflow?params.get('rep'):undefined} workspace={workspace} canOpenMaster={canOpenMaster} initialRepresentative={inWorkflow?params.get('rep'):null}/>:<Visa key={inWorkflow?params.get('supplier'):undefined} workspace={workspace} initialSupplier={inWorkflow?params.get('supplier'):null}/>)}</div>)}
 </section>;
}
