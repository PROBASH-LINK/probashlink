'use client';
import {useMasterHref} from '@/components/master-dashboard/MasterModuleNavigation';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import {useRef,useState} from 'react';
import {useRouter,useSearchParams} from 'next/navigation';
import {Building2,Wallet,Users,RotateCcw} from 'lucide-react';
import {Toaster} from '@/components/theme/ThemedToaster';
import {useCountry} from '@/context/CountryContext';
import CountryScopeControl,{FinanceReportCountryProvider} from './CountryScopeControl';
import {isFinanceCountry} from '@/lib/finance/country-scope';
import css from './finance-center.module.css';
const loading=()=> <div role="status" className={css.loading}>তথ্য লোড হচ্ছে…</div>;
const Commission=dynamic(()=>import('./StaffCommission'),{loading});
import Savings,{type DebtWorkspace} from './DebtSavings';
import type {CompanyPreviewReader} from '@/lib/companies/preview-reader';
const Returns=dynamic(()=>import('./MoneyReturn'),{loading});
const tabs=[{id:'commission',label:'Staff commission',description:'স্টাফের কমিশন',Icon:Users,Panel:Commission},{id:'savings',label:'সঞ্চয় ও দেনা',description:'জমা ও দেনা পরিশোধ',Icon:Wallet,Panel:Savings},{id:'returns',label:'Money return',description:'ফেরতের হিসাব',Icon:RotateCcw,Panel:Returns}] as const;
type Tab=typeof tabs[number]['id'];
type FinanceProps={activeTab:Tab;canManage:boolean;workspace?:{reader:CompanyPreviewReader;debt:DebtWorkspace}};
export default function FinanceCenter(props:FinanceProps){
 return props.workspace?<FinanceCenterContent {...props}/>:<FinanceReportCountryProvider><FinanceCenterContent {...props}/></FinanceReportCountryProvider>;
}
function FinanceCenterContent({activeTab,canManage,workspace}:FinanceProps){
 const visibleTabs=canManage?tabs:tabs.filter(tab=>tab.id==='commission');
 const masterHref=useMasterHref();
 const {selectedCountry}=useCountry(),router=useRouter(),params=useSearchParams();
 const [visited,setVisited]=useState<Tab[]>([activeTab]);const tablist=useRef<HTMLDivElement>(null);
 if(!visited.includes(activeTab))setVisited([...visited,activeTab]);
 function href(tab:Tab){if(workspace?.reader.href)return masterHref(workspace.reader.href(tab));const query=new URLSearchParams(params.toString());query.set('tab',tab);return masterHref(`/management/dashboard/finance-center?${query}`);}
 return <section className={css.workspace} aria-labelledby="finance-center-title">
 <Toaster position="top-center"/>
 {!workspace&&!isFinanceCountry(selectedCountry)&&<p role="status" className={css.scopeNote}>এই দেশে নতুন আর্থিক এন্ট্রি চালু নেই; বিদ্যমান তথ্য ও রিপোর্ট দেখা যাবে।</p>}
 <header className={css.header}><div><p><Building2 size={15}/> OPERATIONS</p><h1 id="finance-center-title">Finance Center</h1><span>স্টাফ কমিশন, সঞ্চয় ও দেনা, টাকা ফেরত — এক জায়গায়।</span>{activeTab==='savings'&&<p className={css.scopeNote}>দেনার সারাংশ: সব দেশ · Ready পাসপোর্টের সঞ্চয়: {selectedCountry}</p>}</div>{workspace?<small>{selectedCountry}</small>:<CountryScopeControl/>}</header>
 <div ref={tablist} role="tablist" aria-label="Finance Center services" className={css.tabs} onKeyDown={event=>{
 if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;event.preventDefault();
 const index=visibleTabs.findIndex(t=>t.id===activeTab);const next=event.key==='Home'?0:event.key==='End'?visibleTabs.length-1:(index+(event.key==='ArrowRight'?1:visibleTabs.length-1))%visibleTabs.length;
 tablist.current?.querySelectorAll<HTMLAnchorElement>('[role=tab]')[next]?.focus();router.push(href(visibleTabs[next].id),{scroll:false});
 }}>{visibleTabs.map(({id,label,description,Icon})=><Link key={id} role="tab" id={`service-tab-${id}`} aria-controls={`service-panel-${id}`} aria-selected={activeTab===id} tabIndex={activeTab===id?0:-1} href={href(id)} scroll={false} prefetch={false}><Icon size={21}/><span><strong>{label}</strong><small>{description}</small></span></Link>)}</div>
 {visibleTabs.map(({id,Panel})=><div role="tabpanel" id={`service-panel-${id}`} aria-labelledby={`service-tab-${id}`} key={id} hidden={activeTab!==id} className={css.panel}>{(activeTab===id||visited.includes(id))&&(workspace?(id==='savings'?<Savings workspace={workspace.debt}/>:id==='commission'?<Commission workspace={workspace.reader}/>:<Returns workspace={workspace.reader}/>):<Panel/>)}</div>)}
 </section>;
}
