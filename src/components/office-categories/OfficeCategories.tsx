'use client';
import {useMasterHref} from '@/components/master-dashboard/MasterModuleNavigation';
import dynamic from 'next/dynamic';
import {readerMatchesWorkspace,type CompanyReaderContext,type CompanyPreviewReader} from '@/lib/companies/preview-reader';
import Link from 'next/link';
import {useRef,useState} from 'react';
import {useRouter,useSearchParams} from 'next/navigation';
import {Building2,Tags,BriefcaseBusiness} from 'lucide-react';
import {Toaster} from '@/components/theme/ThemedToaster';
import {useCountry} from '@/context/CountryContext';
import css from './office-categories.module.css';
const loading=()=> <div role="status" className={css.loading}>তথ্য লোড হচ্ছে…</div>;
const Offices=dynamic(()=>import('./Offices'),{loading});
const Work=dynamic(()=>import('./WorkCategories'),{loading});
const Takamol=dynamic(()=>import('./TakamolCategories'),{loading});
const tabs=[{id:'offices',label:'Processing offices',description:'অফিস ও প্রসেসিং ফি',Icon:Building2,Panel:Offices},{id:'work',label:'Work categories',description:'Normal ও B2B রেট',Icon:Tags,Panel:Work},{id:'takamol',label:'Takamol categories',description:'টেস্টের ধরন ও খরচ',Icon:BriefcaseBusiness,Panel:Takamol}] as const;
type Tab=typeof tabs[number]['id'];
export default function OfficeCategories(props:CompanyReaderContext & {activeTab:Tab}){
 if(!readerMatchesWorkspace(props))return <p role="alert">এই কোম্পানির তথ্যের উৎস যাচাই করা যায়নি।</p>;
 return <Panels key={props.company} activeTab={props.activeTab} workspace={props.workspace}/>;
}
function Panels({activeTab,workspace}:{activeTab:Tab;workspace?:CompanyPreviewReader}){
 const masterHref=useMasterHref();
 const {selectedCountry}=useCountry(),router=useRouter(),params=useSearchParams();
 const [visited,setVisited]=useState<Tab[]>([activeTab]);const tablist=useRef<HTMLDivElement>(null);
 if(!visited.includes(activeTab))setVisited(previous=>[...previous,activeTab]);
 function href(tab:Tab){if(workspace?.href)return masterHref(workspace.href(tab));const query=new URLSearchParams(params.toString());query.set('tab',tab);return masterHref(`/management/dashboard/office-categories?${query}`);}
 return <section className={css.workspace} aria-labelledby="office-categories-title">
 <Toaster position="top-center"/>
 <header className={css.header}><div><p><Building2 size={15}/> OPERATIONS</p><h1 id="office-categories-title">Office & Categories</h1><span>প্রসেসিং অফিস, কাজের ক্যাটাগরি ও তাকামল রেট — এক জায়গায়।</span></div><small>{selectedCountry}</small></header>
 <div ref={tablist} role="tablist" aria-label="Office & Categories services" className={css.tabs} onKeyDown={event=>{
 if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;event.preventDefault();
 const index=tabs.findIndex(t=>t.id===activeTab);const next=event.key==='Home'?0:event.key==='End'?2:(index+(event.key==='ArrowRight'?1:2))%3;
 tablist.current?.querySelectorAll<HTMLAnchorElement>('[role=tab]')[next]?.focus();router.push(href(tabs[next].id),{scroll:false});
 }}>{tabs.map(({id,label,description,Icon})=><Link key={id} role="tab" id={`service-tab-${id}`} aria-controls={`service-panel-${id}`} aria-selected={activeTab===id} tabIndex={activeTab===id?0:-1} href={href(id)} scroll={false} prefetch={false}><Icon size={21}/><span><strong>{label}</strong><small>{description}</small></span></Link>)}</div>
 {tabs.map(({id,Panel})=><div role="tabpanel" id={`service-panel-${id}`} aria-labelledby={`service-tab-${id}`} key={id} hidden={activeTab!==id} className={css.panel}>{(activeTab===id||visited.includes(id))&&<Panel workspace={workspace}/>}</div>)}
 </section>;
}
