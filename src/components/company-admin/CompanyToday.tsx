'use client';

import Link from 'next/link';
import {useState} from 'react';
import {ArrowRight, CalendarDays, ChevronRight, CircleAlert, Clock3, FileText, GitBranch, MessageSquare, RefreshCw, Search, WalletCards, X} from 'lucide-react';
import {type CompanyId} from '@/lib/companies/catalog';
import type {Overview} from '@/lib/dashboard/overview';
import {useCompanyAdminLanguage} from './CompanyAdminPreferences';
import styles from './today.module.css';
import CompanyWorkBoard from './CompanyWorkBoard';
import AgencyInquiryQueues from './AgencyInquiryQueues';

type Language='bn'|'en';
type CountKey='new'|'today'|'overdue'|'receipts';
type Filter='all'|'followups'|'receipts'|'new';
export type TodayCounts=Record<CountKey,number|null>;
export type CompanyTodayProps={data:Overview|null;company:CompanyId;href:(path:string)=>string;refreshing:boolean;denied:boolean;failed:boolean;onRefresh:()=>void;pendingReceipts?:number|null;preview?:boolean; showInquiries?:boolean};
const root='/management/dashboard';
const routes={leads:`${root}/whatsapp-chat?view=leads`,followups:`${root}/whatsapp-chat?view=followups`,inbox:`${root}/whatsapp-chat`,passports:`${root}/passports`,workflow:`${root}/passports/workflow`,receipts:`${root}/money-receipt`};
const icons={new:MessageSquare,today:CalendarDays,overdue:Clock3,receipts:WalletCards};
const count=(value:unknown):number|null=>typeof value==='number'&&Number.isSafeInteger(value)&&value>=0?value:null;

/** Missing or malformed counts remain unavailable instead of becoming zero. */
export function todayCounts(data:Overview|null,pendingReceipts?:number|null):TodayCounts {
  const stages=data&&Array.isArray(data.stages)?data.stages:null;
  const fresh=stages?.find(stage=>stage.label==='New');
  return {new:stages?count(fresh?fresh.count:0):null,today:count(data?.followupsToday),overdue:count(data?.followupsOverdue),receipts:data?count(pendingReceipts===undefined?data.pendingReceipts:pendingReceipts):null};
}
export function todayActions(counts:TodayCounts):Array<{key:CountKey;count:number;path:string}> {
  return (['overdue','new','today','receipts'] as const).flatMap(key=>{
    const value=count(counts[key]);
    return value!==null&&value>0?[{key,count:value,path:key==='receipts'?routes.receipts:key==='new'?routes.leads:routes.followups}]:[];
  });
}

const copy={
  bn:{eyebrow:'নিজ এজেন্সির কাজ, এক জায়গায়',title:'আজকের কাজ, সহজভাবে।',subtitle:'যা জরুরি, আগে দেখুন। সঠিক তালিকা থেকে কাজ এগিয়ে নিন।',passports:'পাসপোর্ট তালিকা',inbox:'ইনবক্স খুলুন',updated:'সর্বশেষ আপডেট',refresh:'আবার দেখুন',refreshing:'আপডেট হচ্ছে…',loading:'আপনার এজেন্সির বর্তমান তথ্য আনা হচ্ছে…',failed:'বর্তমান তথ্য লোড হয়নি। আবার চেষ্টা করুন।',denied:'আপনার লগইন ও অনুমতি আবার যাচাই করুন।',stale:'আগের সফল আপডেটটি দেখানো হচ্ছে।',unavailable:'তথ্য পাওয়া যায়নি',new:'নতুন লিড',today:'আজকের ফলো-আপ',overdue:'সময় পেরিয়েছে',receipts:'রসিদ যাচাই বাকি',newNote:'বর্তমান New status',todayNote:'আজ নির্ধারিত যোগাযোগ',overdueNote:'নির্ধারিত তারিখ পেরিয়েছে',receiptsNote:'Pending রসিদ',receiptShortcut:'রসিদের তালিকা খুলুন',next:'পরের কাজগুলো',aggregate:'বর্তমান সংখ্যার সারাংশ',all:'সব',followups:'ফলো-আপ',receiptTab:'রসিদ',newTab:'নতুন লিড',reviewOverdue:'সময় পেরোনো ফলো-আপ দেখুন',reviewToday:'আজকের ফলো-আপ দেখুন',reviewReceipts:'অপেক্ষায় থাকা রসিদ দেখুন',reviewNew:'নতুন লিড দেখুন',followupHint:'তালিকায় প্রয়োজনীয় সময়ের ফিল্টার বেছে যোগাযোগের তথ্য দেখুন।',receiptHint:'রসিদের তথ্য ও বর্তমান অবস্থা দেখে পরের পদক্ষেপ নিন।',newHint:'লিড তালিকায় দায়িত্বপ্রাপ্ত স্টাফ ও যোগাযোগের তথ্য দেখুন।',open:'তালিকা খুলুন',empty:'এই বিভাগে কোনো অগ্রাধিকার পাওয়া যায়নি।',emptyNote:'নির্ধারিত সংখ্যার ভিত্তিতে দেখানো হচ্ছে। বিস্তারিত তালিকাও দেখতে পারেন।',partial:'কিছু সংখ্যা পাওয়া যায়নি। সংশ্লিষ্ট তালিকা খুলে বর্তমান তথ্য দেখুন।',actionFoot:'ফলো-আপের তারিখ ও লিডের অবস্থা পরিবর্তন হলে এই সংখ্যা বদলাবে।',processing:'প্রসেসিংয়ের সারাংশ',registered:'মোট পাসপোর্ট',active:'চলমান পাসপোর্ট',medical:'মেডিকেল FIT',visa:'ভিসা স্ট্যাম্পিং',manpower:'ম্যানপাওয়ার',processingNote:'নথিভুক্ত বর্তমান অবস্থার সংখ্যা। একই পাসপোর্ট একাধিক ধাপে থাকতে পারে; এই সংখ্যাগুলো নির্দিষ্ট সময়ে সম্পন্ন হওয়ার ইতিহাস নয়।',allStages:'ওয়ার্কফ্লো খুলুন',quick:'দ্রুত খুলুন',followList:'ফলো-আপ তালিকা',receiptList:'রসিদের তালিকা',serviceList:'পেইড সার্ভিস',leadSummary:'লিডের বর্তমান অবস্থা',allTime:'সব সময়ের নথিভুক্ত লিড',leadTotal:'মোট লিড',leadList:'লিড তালিকা খুলুন',stage:'অবস্থা',records:'সংখ্যা',noLeads:'এখনো কোনো লিডের সংখ্যা পাওয়া যায়নি।',notices:'অফিসের নোটিশ',scopeNote:'এই এজেন্সিতে আপনার অনুমোদিত তথ্যের সারাংশ। তালিকার দেশ বা সময়ের ফিল্টারে সংখ্যা ভিন্ন হতে পারে।',passportAccess:'এই পাতার পাসপোর্ট তালিকা থেকে রেকর্ড দেখা যায়। পুলিশ ক্লিয়ারেন্স ও রসিদের কাজ আপনার অনুমতি অনুযায়ী সংশ্লিষ্ট পাতায় পাওয়া যাবে।',previewAccess:'প্রিভিউতে পাসপোর্ট, ওয়ার্কফ্লো ও রসিদ শুধু দেখা যায়।',missingDate:'আপডেটের সময় পাওয়া যায়নি'},
  en:{eyebrow:'YOUR AGENCY, IN ONE PLACE',title:'Keep today’s work moving.',subtitle:'See what needs attention. Open the right list to take the next step.',passports:'Passport list',inbox:'Open inbox',updated:'Last updated',refresh:'Refresh',refreshing:'Updating…',loading:'Loading your agency’s current data…',failed:'Current data could not be loaded. Please try again.',denied:'Please check your sign-in and access again.',stale:'Showing the last successful update.',unavailable:'Unavailable',new:'New leads',today:'Follow-ups today',overdue:'Overdue follow-ups',receipts:'Pending receipts',newNote:'Currently marked New',todayNote:'Scheduled for today',overdueNote:'Scheduled date has passed',receiptsNote:'Receipts marked Pending',receiptShortcut:'Open receipt list',next:'Next actions',aggregate:'Current record totals',all:'All',followups:'Follow-ups',receiptTab:'Receipts',newTab:'New leads',reviewOverdue:'Review overdue follow-ups',reviewToday:'Review today’s follow-ups',reviewReceipts:'Review pending receipts',reviewNew:'Review new leads',followupHint:'Choose the relevant date filter in the list to review each contact.',receiptHint:'Check each receipt and its current status before taking the next step.',newHint:'Open the lead list to review the assigned staff and contact details.',open:'Open list',empty:'No priority items in this group.',emptyNote:'Based on the available counts. You can also check the detailed lists.',partial:'Some counts are unavailable. Open the relevant list to check its current data.',actionFoot:'Counts change as follow-up dates and lead statuses are updated.',processing:'Processing summary',registered:'Total passports',active:'Active passports',medical:'Medical FIT',visa:'Visa stamping',manpower:'Manpower',processingNote:'Counts reflect recorded current statuses. One passport can appear in more than one stage. These are not completion totals for a date range.',allStages:'Open workflow',quick:'Quick access',followList:'Follow-up list',receiptList:'Receipt list',serviceList:'Paid services',leadSummary:'Current lead status',allTime:'All recorded leads · all time',leadTotal:'Total leads',leadList:'Open lead list',stage:'Status',records:'Count',noLeads:'No lead status counts are available yet.',notices:'Office notices',scopeNote:'Summary of the agency data you can access. Country or date filters in individual lists may show different counts.',passportAccess:'Use the passport list to view records. Police clearance and receipt actions depend on your access in their respective pages.',previewAccess:'Passport, workflow and receipt pages are read-only in preview.',missingDate:'Update time unavailable'}
} as const;
const stageNames:Record<string,{bn:string;en:string}>={'New':{bn:'নতুন',en:'New'},'Contacted':{bn:'যোগাযোগ হয়েছে',en:'Contacted'},'Interested':{bn:'আগ্রহী',en:'Interested'},'Will Visit Office':{bn:'অফিসে আসবেন',en:'Will visit office'},'Verified':{bn:'যাচাইকৃত',en:'Verified'},'Not Interested':{bn:'আগ্রহী নন',en:'Not interested'},'Recycled':{bn:'রিসাইকেল',en:'Recycled'}};

export default function CompanyToday({data:incoming,company,href,refreshing,denied,failed,onRefresh,pendingReceipts,preview=false,showInquiries=false}:CompanyTodayProps) {
  const {language}=useCompanyAdminLanguage();
  const lang:Language=language==='en'?'en':'bn',t=copy[lang];
  const [filter,setFilter]=useState<Filter>('all');
  const [queueSearch,setQueueSearch]=useState('');
  const data=denied?null:incoming;
  const counts=todayCounts(data,pendingReceipts);
  const format=(value:number|null)=>value===null?'—':value.toLocaleString(lang==='bn'?'bn-BD':'en-US');
  const allActions=todayActions(counts);
  const actions=allActions.filter(item=>(filter==='all'||(filter==='followups'?item.key==='overdue'||item.key==='today':item.key===filter))&&`${copy.bn[item.key]} ${copy.en[item.key]}`.toLocaleLowerCase().includes(queueSearch.trim().toLocaleLowerCase()));
  const validDate=data&&Number.isFinite(Date.parse(data.checkedAt));
  const updated=validDate?new Date(data.checkedAt).toLocaleString(lang==='bn'?'bn-BD':'en-GB',{timeZone:'Asia/Dhaka',dateStyle:'medium',timeStyle:'short'}):t.missingDate;
  const serviceHref=company==='alislah'?`${root}/paid-services`:`/management/companies/${company}?module=paid-services`;
  const notes={new:t.newNote,today:t.todayNote,overdue:t.overdueNote,receipts:t.receiptsNote};
  const filters:Array<{key:Filter;label:string}>=[{key:'all',label:t.all},{key:'followups',label:t.followups},{key:'receipts',label:t.receiptTab},{key:'new',label:t.newTab}];
  const stages=data&&Array.isArray(data.stages)?data.stages:[];
  return <div className={styles.today}>
    <h1 className={styles.pageTitle}>{t.title}</h1>
    <div className={`${styles.updateLine} ${styles.utilityBar}`}>
      <p role="status">{refreshing?(data?t.refreshing:t.loading):data&&(failed||!validDate)?`${t.updated}: ${updated}`:''}</p>
      <div className={styles.utilityActions}>
        <Link className={styles.primary} href={href(routes.inbox)}><MessageSquare size={17}/>{t.inbox}<ArrowRight size={16}/></Link>
        <button type="button" onClick={onRefresh} disabled={refreshing} title={data?`${t.updated}: ${updated}`:undefined}><RefreshCw size={14} aria-hidden="true"/>{refreshing?t.refreshing:t.refresh}</button>
      </div>
    </div>
    {(denied||failed)&&<div role="alert" className={styles.error}><CircleAlert size={19}/><div><strong>{denied?t.denied:t.failed}</strong>{data&&<p>{t.stale}</p>}</div></div>}
    {showInquiries && !denied && <AgencyInquiryQueues key={company} agency={company} language={lang} refreshKey={data?.checkedAt}/>}
    {company==='thawabet'&&<p className={styles.readOnly}>{preview?t.previewAccess:t.passportAccess}</p>}
    {!data?<section className={styles.loading} role="status" aria-label={denied||failed?t.unavailable:t.loading}><p>{denied||failed?t.unavailable:t.loading}</p>{!denied&&!failed&&<div className={styles.skeletons} aria-hidden="true">{[0,1,2,3].map(key=><span key={key}/>)}</div>}</section>:<>
      <section className={styles.metrics} aria-label={t.aggregate}>{(['overdue','new','today','receipts'] as const).map(key=>{const Icon=icons[key];return <Link key={key} href={href(key==='receipts'?routes.receipts:key==='new'?routes.leads:routes.followups)} className={styles.metric} data-tone={key}>
        <span className={styles.metricIcon}><Icon size={21}/></span><div><span className={styles.metricLabel}>{t[key]}</span><strong aria-label={counts[key]===null?t.unavailable:undefined}>{format(counts[key])}</strong><small>{key==='receipts'&&counts[key]===null?t.receiptShortcut:notes[key]}</small></div>
      </Link>;})}</section>
      {!preview&&<div className={styles.queueToolbar}><div className={styles.filters} role="group" aria-label={t.next}>{filters.map(item=><button key={item.key} type="button" aria-pressed={filter===item.key} onClick={()=>setFilter(item.key)}>{item.label}<span>{format(allActions.filter(action=>item.key==='all'||(item.key==='followups'?action.key==='overdue'||action.key==='today':action.key===item.key)).length)}</span></button>)}</div><label className={styles.queueSearch}><Search size={15}/><input aria-label={lang==='bn'?'কাজের ধরন খুঁজুন':'Search work queues'} placeholder={lang==='bn'?'কাজের ধরন খুঁজুন…':'Find a work queue…'} value={queueSearch} onChange={event=>setQueueSearch(event.target.value)}/>{queueSearch&&<button type="button" aria-label={lang==='bn'?'খোঁজা মুছুন':'Clear queue search'} onClick={()=>setQueueSearch('')}><X size={14}/></button>}</label>{(filter!=='all'||queueSearch)&&<button className={styles.resetFilter} type="button" onClick={()=>{setFilter('all');setQueueSearch('');}}>{lang==='bn'?'সব দেখুন':'Reset view'}</button>}</div>}
      {!preview&&Object.values(counts).some(value=>value===null)&&<p className={styles.partialNotice}><CircleAlert size={16}/>{t.partial}</p>}
      <CompanyWorkBoard key={`${company}:${filter}:${queueSearch}`} data={data} company={company} actions={actions} href={href} preview={preview} filter={filter} filtered={Boolean(queueSearch||filter!=='all')} incomplete={Object.values(counts).some(value=>value===null)}/>
      <div className={styles.mainGrid}>
        <div className={styles.mainColumn}>
          <section className={styles.panel} aria-labelledby="company-lead-summary"><div className={styles.panelHeading}><div><h2 id="company-lead-summary">{t.leadSummary}</h2><p>{t.allTime}</p></div><Link href={href(routes.leads)} className={styles.textLink}>{t.leadList}<ArrowRight size={16}/></Link></div>
            <div className={styles.leadTotal}><span>{t.leadTotal}</span><strong>{format(count(data.leads))}</strong></div>
            <dl className={styles.leadStages}>{stages.map((stage,index)=><div key={`${stage.label}-${index}`}><dt><span className={styles.stageDot} data-stage={index%4}/>{stageNames[stage.label]?.[lang]??stage.label}</dt><dd>{format(count(stage.count))}</dd></div>)}</dl>{!stages.length&&<p className={styles.empty}>{t.noLeads}</p>}
          </section>
        </div><aside className={styles.sideColumn}>
          <section className={styles.panel} aria-labelledby="company-quick-access"><div className={styles.panelHeading}><h2 id="company-quick-access">{t.quick}</h2></div><nav className={styles.quickLinks} aria-label={t.quick}>{[{label:t.followList,url:href(routes.followups),Icon:CalendarDays},{label:t.passports,url:href(routes.passports),Icon:FileText},{label:t.receiptList,url:href(routes.receipts),Icon:WalletCards},{label:t.serviceList,url:serviceHref,Icon:GitBranch}].map(({label,url,Icon})=><Link key={url} href={url}><Icon size={18}/><span>{label}</span><ChevronRight size={15}/></Link>)}</nav></section>
        </aside>
      </div>
      {Array.isArray(data.notices)&&data.notices.length>0&&<section className={`${styles.panel} ${styles.notices}`} aria-labelledby="company-office-notices"><h2 id="company-office-notices">{t.notices}</h2>{data.notices.map(notice=><article key={notice.id}><h3>{notice.title}</h3><p>{notice.message}</p></article>)}</section>}
      <p className={styles.scopeNote}>{t.processingNote} {t.scopeNote}</p>
    </>}
  </div>;
}
