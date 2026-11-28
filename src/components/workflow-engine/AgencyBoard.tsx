'use client';
import type {ReactNode} from 'react';
import Link from 'next/link';
import {AlertTriangle,ArrowUpRight,ChevronRight} from 'lucide-react';
import type {BoardSnapshot,QueueItem} from '@/lib/workflow-engine/contracts';
import type {EngineMode} from '@/lib/workflow-engine/server-types';
import AgencyMark from './AgencyMark';
import LegacyBackfillPanel from './LegacyBackfillPanel';
import StageBar,{StageLegend} from './StageBar';
import {kindLabels,sampleNotice,useBoardText} from './shared';
import s from './workflow-engine.module.css';

const legacyFeePages:Record<string,string>={medical:'/management/dashboard/medical-center',takamul:'/management/dashboard/takamol-center',manpower:'/management/dashboard/bmet-center'};

/** A scheduled or failed row with the stage it belongs to, read on the server for the Today panel. */
export type AttentionItem=QueueItem&{stage:string};

/** One agency: what needs doing today first, then each stage as one bar of its passports, one link per row to its queue. */
export default function AgencyBoard({mode,board,attention,today}:{mode:EngineMode;board:BoardSnapshot;attention:AttentionItem[];today:string}){
 const {t,label,n,stage}=useBoardText();
 const {agency,catalog,context}=board;
 const active=catalog.filter(entry=>entry.active);
 const stageOf=(key:string)=>catalog.find(entry=>entry.key===key);
 const totals=Object.values(agency.counts).reduce((sum,count)=>({open:sum.open+count.open,overdue:sum.overdue+count.overdue,failed:sum.failed+count.failed}),{open:0,overdue:0,failed:0});
 const overdue=attention.filter(item=>item.status==='scheduled'&&item.scheduledFor!==null&&item.scheduledFor<today).sort((a,b)=>(a.scheduledFor??'').localeCompare(b.scheduledFor??''));
 const dueToday=attention.filter(item=>item.status==='scheduled'&&item.scheduledFor===today);
 const failed=attention.filter(item=>item.status==='failed');
 const days=(date:string)=>Math.round((Date.parse(today)-Date.parse(date))/86400000);
 const stagesWith=(key:'overdue'|'failed')=>active.filter(entry=>(agency.counts[entry.key]?.[key]??0)>0).map(entry=>`${stage(entry)} ${n(agency.counts[entry.key][key])}`).join(' · ');
 const firstQueue=(predicate:(entry:typeof active[number])=>boolean)=>{const entry=active.find(predicate);return entry?`/admin/workflow/${agency.id}/${entry.key}`:`/admin/workflow/${agency.id}`;};
 const before=agency.passports===0;
 const backfill=mode==='live'&&context.master&&agency.id==='alislah'?<LegacyBackfillPanel catalog={catalog} passports={agency.passports}/>:null;
 const row=(item:AttentionItem,chip:ReactNode)=>{const entry=stageOf(item.stage);return <Link key={item.stage+item.stateId} className={s.todayRow} href={`/admin/workflow/${agency.id}/${item.stage}`}>
  <span><strong>{item.candidateName}</strong><small>{item.passportNo} · {entry?stage(entry):item.stage}{item.staffName?` · ${item.staffName}`:''}</small></span>{chip}</Link>;};

 return <div className={s.root}>
  {mode==='sample'&&<p className={s.banner} role="status"><AlertTriangle size={16}/><span><strong>{t('নমুনা','Sample')}</strong> · {label(sampleNotice)}</span></p>}
  <div className={s.pageHead}>
   <AgencyMark name={agency.name} brandColor={agency.brandColor} logoUrl={agency.logoUrl} size={36}/>
   <div className={s.rowMain}><h1 id="agency-board-title">{agency.name}</h1>
    <div className={s.meta}>
     {agency.license&&<span>{agency.license}</span>}
     <span>{n(agency.passports)} {t('পাসপোর্ট','passports')}</span>
     <span className={s.pill} data-tone={agency.accessState==='active'&&agency.active?'green':'red'}>{agency.accessState==='suspended'?t('স্থগিত','Suspended'):agency.active?t('সক্রিয়','Active'):t('নিষ্ক্রিয়','Inactive')}</span>
     <span className={s.pill}>{context.master?t('Master দেখছেন','Viewing as Master'):context.canEdit?t('সম্পাদনা করতে পারেন','Can edit'):t('শুধু দেখা','View only')}</span>
     <Link className={s.link} href="/admin/workflow">{t('সব প্রতিষ্ঠান','All organizations')}</Link>
    </div></div>
  </div>
  {(agency.ratesMissing.length>0||!agency.configured)&&<p className={s.status} data-tone="red" style={{padding:0}}>
   {!agency.configured?t('সেটআপ অসম্পূর্ণ: প্রভিশন আবার চালান।','Setup incomplete: run provisioning again.'):<>{t('ফি-র হার ঠিক করা হয়নি','Fee rates not set')}: {agency.ratesMissing.join(', ')} · <Link className={s.link} href={`/admin/central-services?company=${agency.id}`}>{t('কেন্দ্রীয় সার্ভিসে ঠিক করুন','Set them in Central services')}</Link></>}
  </p>}
  {before&&backfill}
  {!before&&<div className={s.attention}>
   <Link className={s.attentionTile} data-tone={dueToday.length?'amber':undefined} href={firstQueue(entry=>(agency.counts[entry.key]?.scheduled??0)>0)}><strong>{n(dueToday.length)}</strong><span><span>{t('আজ অ্যাপয়েন্টমেন্ট','Appointments today')}</span><small>{dueToday.length?[...new Set(dueToday.map(i=>stageOf(i.stage)).filter(Boolean).map(e=>stage(e!)))].join(' · '):t('আজ কিছু নির্ধারিত নেই','Nothing scheduled today')}</small></span></Link>
   <Link className={s.attentionTile} data-tone={totals.overdue?'red':undefined} href={firstQueue(entry=>(agency.counts[entry.key]?.overdue??0)>0)}><strong>{n(totals.overdue)}</strong><span><span>{t('তারিখ পার হয়েছে','Past their date')}</span><small>{totals.overdue?stagesWith('overdue'):t('কোনো তারিখ পার হয়নি','No date has passed')}</small></span></Link>
   <Link className={s.attentionTile} data-tone={totals.failed?'red':undefined} href={firstQueue(entry=>(agency.counts[entry.key]?.failed??0)>0)}><strong>{n(totals.failed)}</strong><span><span>{t('ব্যর্থ','Failed')}</span><small>{totals.failed?stagesWith('failed'):t('কোনো ব্যর্থ নেই','None failed')}</small></span></Link>
  </div>}
  {!before&&<section className={s.panel} aria-labelledby="today-title">
   <div className={s.panelHead}><div><h2 id="today-title">{t('আজ ও পেছনে পড়া','Today and behind')}</h2></div></div>
   {overdue.length+dueToday.length+failed.length===0?<p className={s.calm}>{t('আজ কোনো অ্যাপয়েন্টমেন্ট নেই, কোনো তারিখও পার হয়নি।','No appointments today and no date has passed.')}</p>:
   <div className={s.today}>
    <div className={s.todayCol}>
     <div className={s.todayHead} data-tone={overdue.length?'red':undefined}>{t('তারিখ পার','Past their date')} · {n(overdue.length)}</div>
     {overdue.slice(0,6).map(item=>row(item,<span className={s.pill} data-tone="red">{n(days(item.scheduledFor!))} {t('দিন পার','days over')}</span>))}
     {failed.slice(0,4).map(item=>row(item,<span className={s.pill} data-tone="red">{t('ব্যর্থ','Failed')}</span>))}
    </div>
    <div className={s.todayCol}>
     <div className={s.todayHead} data-tone={dueToday.length?'amber':undefined}>{t('আজ','Today')} · {n(dueToday.length)}</div>
     {dueToday.slice(0,8).map(item=>row(item,<span className={s.pill} data-tone="amber">{t('আজ','Today')}</span>))}
     {dueToday.length===0&&<p className={s.calm}>{t('আজ কোনো অ্যাপয়েন্টমেন্ট নেই।','No appointments today.')}</p>}
    </div>
   </div>}
  </section>}
  <section className={s.panel} aria-labelledby="agency-stages-title">
   <div className={s.panelHead}><div><h2 id="agency-stages-title">{t('ধাপ','Stages')}</h2></div></div>
   <StageLegend/>
   <div className={s.barHead} aria-hidden="true"><span/><span>{t('ধাপ','Stage')}</span><span>{t('পাসপোর্টের অবস্থা','Where the passports are')}</span><span className={s.num}>{t('খোলা','Open')}</span><span className={s.num}>{t('সম্পন্ন','Done')}</span><span>{t('সতর্কতা','Alerts')}</span><span/></div>
   {active.map(entry=>{
    const count=agency.counts[entry.key];
    const legacyFee=agency.legacyFeeStages.includes(entry.key);
    return <Link key={entry.key} className={s.barRow} href={`/admin/workflow/${agency.id}/${entry.key}`}>
     <span className={s.position}>{n(entry.position)}</span>
     <span className={s.stageName}><strong>{stage(entry)}</strong><small>{label(kindLabels[entry.kind])}{legacyFee?` · ${t('ফি পুরোনো পেজে','fee on the old page')}`:''}</small></span>
     <StageBar count={count}/>
     <span className={s.num}>{n(count?.open??0)}</span>
     <span className={s.num}>{n(count?.done??0)}</span>
     <span className={s.exceptions}>
      {count?.overdue?<span className={s.pill} data-tone="red">{t('তারিখ পার','Overdue')} {n(count.overdue)}</span>:null}
      {count?.failed?<span className={s.pill} data-tone="red">{t('ব্যর্থ','Failed')} {n(count.failed)}</span>:null}
      {count?.stuck?<span className={s.pill} data-tone="amber">{t('আটকে','Stuck')} {n(count.stuck)}</span>:null}
      {count?.expiring?<span className={s.pill} data-tone="amber">{t('মেয়াদ শেষের পথে','Expiring')} {n(count.expiring)}</span>:null}
     </span>
     <span className={s.actions}><ChevronRight size={16}/></span>
    </Link>;
   })}
   {agency.legacyFeeStages.length>0&&<div className={s.toolbar} style={{paddingTop:12,borderTop:'1px solid var(--line)'}}>
    <span className={s.quiet}>{t('ফি-র ধাপ পুরোনো পেজে:','Fee stages on the old pages:')}</span>
    {agency.legacyFeeStages.map(key=>{const entry=stageOf(key);return entry?<Link key={key} className={s.button} href={legacyFeePages[key]??`/admin/central-services?company=${agency.id}`}>{stage(entry)}<ArrowUpRight size={14}/></Link>:null;})}
   </div>}
  </section>
  {!before&&backfill}
 </div>;
}
