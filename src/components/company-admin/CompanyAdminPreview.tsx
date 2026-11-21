'use client';

import {useEffect,useRef,useState,type MouseEvent,type KeyboardEvent} from 'react';
import {useRouter} from 'next/navigation';
import {ExternalLink,FlaskConical,Settings2,X} from 'lucide-react';
import {companyLabels,isCompanyId,type CompanyId} from '@/lib/companies/catalog';
import {thawabetDashboardHref} from '@/lib/companies/dashboard-adapter';
import type {Overview} from '@/lib/dashboard/overview';
import type {NavigationCounts} from '@/components/command-center/ManagementNavigation';
import {useTheme} from '@/components/theme/ThemeProvider';
import CompanyAdminShell from './CompanyAdminShell';
import CompanyToday from './CompanyToday';
import {useCompanyAdminLanguage} from './CompanyAdminPreferences';
import s from './preview.module.css';

export type PreviewLayout='queues'|'cases';
export type PreviewScenario='normal'|'empty'|'loading'|'error'|'denied';
const companyIds:CompanyId[]=['alislah','thawabet','srp','mahmuda','ayman'];
const scenarioNames:Record<PreviewScenario,{bn:string;en:string}>={normal:{bn:'নমুনা কাজ',en:'Sample work'},empty:{bn:'খালি তালিকা',en:'Empty'},loading:{bn:'লোড হচ্ছে',en:'Loading'},error:{bn:'সংযোগ ব্যর্থ',en:'Read error'},denied:{bn:'অনুমতি নেই',en:'Access denied'}};

/** Local fixtures only: no customer, payment, credential or production records. */
function sampleOverview(company:CompanyId,empty:boolean):Overview {
  const index=companyIds.indexOf(company),n=(value:number)=>empty?0:value;
  const fresh=n(6+index),contacted=n(18+index*2),interested=n(12+index);
  return {checkedAt:'2026-10-23T04:30:00.000Z',today:'2026-10-23',passports:n(42+index*5),activePassports:n(28+index*3),interviews:n(9+index),staff:n(6+index),
    leads:fresh+contacted+interested,conversations:n(25+index*4),followupsToday:n(4+index),followupsOverdue:n(3+index),pendingReceipts:n(2+index),
    stages:[{label:'New',count:fresh},{label:'Contacted',count:contacted},{label:'Interested',count:interested}],
    processing:[{key:'medical',label:'Medical FIT',count:n(25+index)},{key:'visa',label:'Visa stamping',count:n(16+index)},{key:'manpower',label:'Manpower card',count:n(11+index)}],
    finance:{available:false,received:null,outstanding:null,anomalies:0,daily:[]},notices:[],activity:[]};
}

export default function CompanyAdminPreview({company,scenario,layout='queues',previewPath='/upgrade-preview/company-admin'}:{company:CompanyId;scenario:PreviewScenario;layout?:PreviewLayout;previewPath?:string}) {
  const router=useRouter(),{language}=useCompanyAdminLanguage(),{theme}=useTheme();
  const dialog=useRef<HTMLDialogElement>(null),timer=useRef<ReturnType<typeof setTimeout>|null>(null),lastFocus=useRef<HTMLElement|null>(null);
  const [destination,setDestination]=useState<string|null>(null),[refreshing,setRefreshing]=useState(false),[reviewed,setReviewed]=useState(false),[options,setOptions]=useState(false);
  const t=(bn:string,en:string)=>language==='bn'?bn:en;
  const sample=sampleOverview(company,scenario==='empty');
  const ready=scenario==='normal'||scenario==='empty';
  const data=ready?sample:null;
  const counts:NavigationCounts=ready?{unread:0,overdue:sample.followupsOverdue,newLeads:sample.stages[0].count,groupUnread:0,total:sample.followupsOverdue+sample.stages[0].count,passportsThisMonth:scenario==='empty'?0:8+companyIds.indexOf(company),receiptsPending:sample.pendingReceipts}:{unread:null,overdue:null,newLeads:null,groupUnread:null,total:null,passportsThisMonth:null,receiptsPending:null};
  const profile={id:`preview-${company}`,name:t('নমুনা অ্যাডমিন','Sample Admin'),username:`preview-${company}`,role:'Admin'};
  const href=(path:string)=>company==='alislah'?path:thawabetDashboardHref(path,company);
  useEffect(()=>()=>{if(timer.current)clearTimeout(timer.current);},[]);

  function navigate(nextCompany:CompanyId,nextScenario:PreviewScenario,nextLayout:PreviewLayout=layout){
    router.push(`${previewPath}?${new URLSearchParams({company:nextCompany,scenario:nextScenario,layout:nextLayout})}`,{scroll:true});
  }
  function openDestination(path:string|null){
    lastFocus.current=document.activeElement as HTMLElement|null;
    // A menu may already be modal. Close it before presenting this review dialog.
    document.querySelectorAll<HTMLDialogElement>('dialog[open]').forEach(item=>{if(item!==dialog.current)item.close();});
    setDestination(path);
    dialog.current?.showModal();
  }
  function intercept(event:MouseEvent<HTMLDivElement>){
    const anchor=(event.target as Element).closest('a[href]');
    const raw=anchor?.getAttribute('href');if(!raw||raw.startsWith('#'))return;
    const url=new URL(raw,window.location.origin);
    if(url.origin!==window.location.origin||!/^\/management(?:\/|$)/.test(url.pathname))return;
    event.preventDefault();event.stopPropagation();
    openDestination(url.pathname+url.search+url.hash);
  }
  function refresh(){
    if(refreshing)return;
    setRefreshing(true);setReviewed(false);
    timer.current=setTimeout(()=>{setRefreshing(false);setReviewed(true);},450);
  }
  function trapDialog(event:KeyboardEvent<HTMLDialogElement>){
    if(event.key!=='Tab')return;
    const elements=[...event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled),a[href],input,select,[tabindex="0"]')].filter(item=>item.getClientRects().length>0);
    const first=elements[0],last=elements.at(-1);
    if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus();}
    else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus();}
  }
  return <div className={s.preview} data-theme={theme} lang={language}>
    <aside className={s.toolbar} data-expanded={options} aria-label={t('ডিজাইন পর্যালোচনার নিয়ন্ত্রণ','Design review controls')}>
      <div className={s.notice}><FlaskConical size={20} aria-hidden="true"/><div><strong>{t('লোকাল ডিজাইন প্রিভিউ · নমুনা তথ্য','Local design preview · Sample data')}</strong><span>{t('আসল Shell ও Today ডিজাইন। কোনো live তথ্য বা পরিবর্তন নেই।','Actual Shell and Today design. No live data or changes.')}</span></div></div>
      <button type="button" className={s.settings} aria-label={t('প্রিভিউ সেটিংস','Preview settings')} aria-controls="company-preview-controls" aria-expanded={options} onClick={()=>setOptions(!options)}><Settings2 size={18}/></button>
      <div id="company-preview-controls" className={s.controls}>
        <label>{t('এজেন্সি','Agency')}<select aria-label={t('প্রিভিউ এজেন্সি','Preview agency')} value={company} onChange={event=>{if(isCompanyId(event.target.value))navigate(event.target.value,scenario);}}>{companyIds.map(id=><option key={id} value={id}>{companyLabels[id]}</option>)}</select></label>
        <label>{t('পরিস্থিতি','Scenario')}<select aria-label={t('প্রিভিউ পরিস্থিতি','Preview scenario')} value={scenario} onChange={event=>navigate(company,event.target.value as PreviewScenario)}>{Object.entries(scenarioNames).map(([id,label])=><option key={id} value={id}>{label[language]}</option>)}</select></label>
        <label>{t('লেআউট','Layout')}<select aria-label={t('প্রিভিউ লেআউট','Preview layout')} value={layout} onChange={event=>navigate(company,scenario,event.target.value as PreviewLayout)}><option value="queues">{t('আপগ্রেড করা কাজের তালিকা','Upgraded work queues')}</option><option value="cases">{t('আগের কেস মকআপ','Original case mockup')}</option></select></label>
      </div>
      {reviewed&&<p className={s.refreshNote} role="status">{t('শুধু নমুনা দৃশ্যটি আবার দেখানো হয়েছে; কোনো live তথ্য আনা হয়নি।','Only the sample state was replayed; no live data was requested.')}</p>}
    </aside>
    <div onClickCapture={intercept} onAuxClickCapture={intercept}>
      <CompanyAdminShell key={company} company={company} profile={profile} counts={counts} activePage="today" onSignOut={()=>openDestination(null)}>
        <CompanyToday key={`${company}:${scenario}:${layout}`} data={data} company={company} href={href} refreshing={refreshing||scenario==='loading'} denied={scenario==='denied'} failed={scenario==='error'} onRefresh={refresh} pendingReceipts={ready?sample.pendingReceipts:null} preview={layout==='cases'&&scenario==='normal'}/>
      </CompanyAdminShell>
    </div>
    <dialog ref={dialog} className={s.dialog} aria-labelledby="company-preview-destination" onKeyDown={trapDialog} onClose={()=>{if(lastFocus.current?.isConnected&&lastFocus.current.getClientRects().length)lastFocus.current.focus();}}>
      <header><ExternalLink size={23} aria-hidden="true"/><button type="button" autoFocus onClick={()=>dialog.current?.close()} aria-label={t('বন্ধ করুন','Close')}><X size={20}/></button></header>
      <p className={s.eyebrow}>{t('নমুনা প্রিভিউ','SAMPLE PREVIEW')}</p>
      <h2 id="company-preview-destination">{destination?t('এই পেজ এখানে লোড করা হয়নি','This page was not loaded here'):t('সাইন আউটের নমুনা নিয়ন্ত্রণ','Sample sign-out control')}</h2>
      <p>{destination?t('বাটনটি বর্তমান সিস্টেমের এই পেজে যায়। এই ডিজাইন প্রিভিউতে পেজটির আসল তথ্য লোড করা হয়নি এবং কোনো কাজ সম্পন্ন হয়নি।','This button points to the existing page below. Its actual data was not loaded in this design preview, and no action was completed.'):t('এখানে কোনো authenticated session ব্যবহার করা হয়নি। এই বাটন কোনো আসল অ্যাকাউন্ট থেকে সাইন আউট করেনি।','This preview does not use an authenticated session. This control has not signed out a real account.')}</p>
      {destination&&<code>{destination}</code>}
      <button type="button" className={s.back} onClick={()=>dialog.current?.close()}>{t('প্রিভিউতে ফিরুন','Back to preview')}</button>
    </dialog>
  </div>;
}
