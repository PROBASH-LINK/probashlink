'use client';
import {useEffect,useRef,useState,type MouseEvent} from 'react';
import {useRouter} from 'next/navigation';
import {ArrowLeft,ExternalLink,X} from 'lucide-react';
import MasterControlCenter from './MasterControlCenter';
import type {ReactNode} from 'react';
import {companies} from '@/lib/master-dashboard/companies';
import type {MasterSnapshot} from '@/lib/master-dashboard/model';
import type {CompanyScope,ControlView,Language} from '@/lib/master-dashboard/control-center';
import {controlLinks,isControlView,isCompanyScope} from '@/lib/master-dashboard/control-center';
import s from './master-control-preview.module.css';

// Synthetic workload counts only. No customer, payment, credential or production records.
const sample:MasterSnapshot={checkedAt:'2026-10-24T05:30:00.000Z',companies:Object.keys(companies).map((id,index)=>({
 id:id as keyof typeof companies,status:'available' as const,checkedAt:'2026-10-24T05:30:00.000Z',
 metrics:{leads:[124,82,64,96,53][index],newLeads:[72,15,18,24,12][index],passports:[360,80,96,88,61][index],staff:[12,8,6,10,7][index],conversations:[96,48,32,67,36][index],followupsToday:[3,2,1,1,3][index],followupsOverdue:[12,2,4,5,3][index]},
}))};
export default function MasterControlPreview({view,scope,scenario,leadRouting,previewPath='/upgrade-preview/master'}:{view:ControlView;scope:CompanyScope;scenario:string;leadRouting?:ReactNode;previewPath?:string}){
 const router=useRouter(),dialog=useRef<HTMLDialogElement>(null),timer=useRef<ReturnType<typeof setTimeout>|null>(null);
 const [language,setLanguage]=useState<Language>('bn'),[loading,setLoading]=useState(false),[refreshed,setRefreshed]=useState(false);
 const [destination,setDestination]=useState<{bn:string;en:string}|null>(null);
 useEffect(()=>{
  const sync=()=>{try{setLanguage(localStorage.getItem('probashlink-master-language')==='en'?'en':'bn');}catch{}};
  sync();window.addEventListener('probashlink-master-language',sync);
  return()=>{window.removeEventListener('probashlink-master-language',sync);if(timer.current)clearTimeout(timer.current);};
 },[]);
 const t=(bn:string,en:string)=>language==='bn'?bn:en;
 const snapshot:MasterSnapshot={...sample,companies:sample.companies.map(row=>scenario==='partial'&&row.id==='thawabet'?{...row,status:'unavailable',metrics:null}:scenario==='empty'?{...row,metrics:{leads:0,newLeads:0,passports:0,staff:0,conversations:0,followupsToday:0,followupsOverdue:0}}:row)};
 function navigate(nextView:ControlView,nextScope:CompanyScope){
  const params=new URLSearchParams({view:nextView,scope:nextScope});
  if(scenario!=='normal')params.set('scenario',scenario);
  const destination=new URL(previewPath,window.location.origin);
  params.forEach((value,key)=>destination.searchParams.set(key,value));
  router.push(destination.pathname+destination.search,{scroll:true});
 }
 function openDestination(value:{bn:string;en:string}){setDestination(value);dialog.current?.showModal();}
 function intercept(event:MouseEvent<HTMLDivElement>){
  const anchor=(event.target as Element).closest('a');
  const href=anchor?.getAttribute('href');if(!href||href.startsWith('#'))return;
  event.preventDefault();event.stopPropagation();
  (anchor?.closest('dialog') as HTMLDialogElement|null)?.close();
  const destinationUrl=new URL(href,window.location.origin);
  if(destinationUrl.pathname==='/admin'){
   const nextView=destinationUrl.searchParams.get('view'),nextScope=destinationUrl.searchParams.get('company');
   navigate(isControlView(nextView)?nextView:'overview',isCompanyScope(nextScope)?nextScope:'all');return;
  }
  const matched=Object.keys(companies).flatMap(id=>controlLinks(id as keyof typeof companies)).find(item=>item.href===href);
  openDestination(matched??{bn:href.includes('format=csv')?'সব এজেন্সির রিপোর্ট ডাউনলোড':'এজেন্সির পেজ',en:href.includes('format=csv')?'Export all agencies':'Agency workspace'});
 }
 function refresh(){setLoading(true);timer.current=setTimeout(()=>{setLoading(false);setRefreshed(true);},500);}
 return <div onClickCapture={intercept} onAuxClickCapture={intercept}>
  <MasterControlCenter leadRouting={leadRouting} snapshot={scenario==='error'&&!refreshed?null:snapshot} loading={loading} error={scenario==='error'&&!refreshed?'refresh':''} view={view} scope={scope} onScope={next=>navigate(view,next)} onView={next=>navigate(next,scope)} onRefresh={refresh} onSignOut={()=>openDestination({bn:'সাইন আউট',en:'Sign out'})} preview/>
  <dialog ref={dialog} className={s.dialog} aria-labelledby="preview-destination-title">
   <button className={s.close} aria-label={t('বন্ধ করুন','Close')} onClick={()=>dialog.current?.close()}><X size={20}/></button>
   <span className={s.icon}><ExternalLink size={25}/></span><p className={s.eyebrow}>{t('ইন্টারঅ্যাকটিভ প্রিভিউ','INTERACTIVE PREVIEW')}</p>
   <h2 id="preview-destination-title">{destination?.[language]}</h2>
   <p>{t('এই বাটনটি বর্তমান সিস্টেমের সংশ্লিষ্ট পেজে যাবে। এখানে নমুনা ডেটা দিয়ে Master Dashboard-এর নতুন ডিজাইন দেখানো হচ্ছে।','This action opens the corresponding page in the existing system. This preview demonstrates the redesigned Master Dashboard with sample data.')}</p>
   <button className={s.back} onClick={()=>dialog.current?.close()}><ArrowLeft size={18}/>{t('ড্যাশবোর্ডে ফিরুন','Back to dashboard')}</button>
  </dialog>
 </div>;
}
