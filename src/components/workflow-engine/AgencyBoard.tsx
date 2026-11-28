'use client';
import Link from 'next/link';
import {AlertTriangle,ArrowUpRight,ChevronRight} from 'lucide-react';
import type {BoardSnapshot} from '@/lib/workflow-engine/contracts';
import type {EngineMode} from '@/lib/workflow-engine/server-types';
import AgencyMark from './AgencyMark';
import LegacyBackfillPanel from './LegacyBackfillPanel';
import {kindLabels,sampleNotice,useBoardText} from './shared';
import s from './workflow-engine.module.css';

const legacyFeePages:Record<string,string>={medical:'/management/dashboard/medical-center',takamul:'/management/dashboard/takamol-center',manpower:'/management/dashboard/bmet-center'};

/** One agency: the stage rows with their counts visible at once, exceptions in red or amber, one link per row to its queue. */
export default function AgencyBoard({mode,board}:{mode:EngineMode;board:BoardSnapshot}){
 const {t,label,n,stage}=useBoardText();
 const {agency,catalog,context}=board;
 const totals=Object.values(agency.counts).reduce((sum,count)=>({open:sum.open+count.open,overdue:sum.overdue+count.overdue,done:sum.done+count.done,stuck:sum.stuck+count.stuck,expiring:sum.expiring+count.expiring}),{open:0,overdue:0,done:0,stuck:0,expiring:0});
 return <div className={s.root}>
  {mode==='sample'&&<p className={s.banner} role="status"><AlertTriangle size={16}/><span><strong>{t('নমুনা','Sample')}</strong> · {label(sampleNotice)}</span></p>}
  <section className={s.panel} aria-labelledby="agency-board-title">
   <div className={s.agencyHead}>
    <AgencyMark name={agency.name} brandColor={agency.brandColor} logoUrl={agency.logoUrl} size={40}/>
    <div className={s.rowMain}><h2 id="agency-board-title">{agency.name}</h2>
     <div className={s.meta}>
      {agency.license&&<span>{agency.license}</span>}
      <span className={s.pill} data-tone={agency.accessState==='active'&&agency.active?'green':'red'}>{agency.accessState==='suspended'?t('স্থগিত','Suspended'):agency.active?t('সক্রিয়','Active'):t('নিষ্ক্রিয়','Inactive')}</span>
      <span className={s.pill}>{context.master?t('Master দেখছেন','Viewing as Master'):context.canEdit?t('সম্পাদনা করতে পারেন','Can edit'):t('শুধু দেখা','View only')}</span>
      <Link className={s.link} href="/admin/workflow">{t('সব প্রতিষ্ঠান','All organizations')}</Link>
     </div></div>
   </div>
   <div className={s.kpis} style={{padding:'12px 16px 16px'}}>
    <div className={s.kpi}><span>{t('পাসপোর্ট','Passports')}</span><strong>{n(agency.passports)}</strong></div>
    <div className={s.kpi}><span>{t('খোলা ধাপ','Open stage items')}</span><strong>{n(totals.open)}</strong></div>
    <div className={s.kpi} data-tone={totals.overdue?'red':undefined}><span>{t('তারিখ পার','Overdue')}</span><strong>{n(totals.overdue)}</strong></div>
    <div className={s.kpi}><span>{t('সম্পন্ন','Done')}</span><strong>{n(totals.done)}</strong></div>
   </div>
   {(agency.ratesMissing.length>0||!agency.configured)&&<p className={s.status} data-tone="red">
    {!agency.configured?t('Engine config নেই: প্রভিশন আবার চালান।','No engine config: run provisioning again.'):<>{t('rate ঠিক করা হয়নি','Rates not set')}: {agency.ratesMissing.join(', ')} · <Link className={s.link} href={`/admin/central-services?company=${agency.id}`}>{t('কেন্দ্রীয় সার্ভিসে ঠিক করুন','Set them in Central services')}</Link></>}
   </p>}
  </section>
  <section className={s.panel} aria-labelledby="agency-stages-title">
   <div className={s.panelHead}><div><h2 id="agency-stages-title">{t('ধাপ','Stages')}</h2><p>{t('ক্রম ও মেয়াদ data থেকে আসে; সংখ্যা পেজ খুললেই দেখা যায়। ধাপে ক্লিক করলে তার queue খোলে, update শুধু সেখানে।','Order and validity come from data; numbers show on open. A stage opens its queue, the only place to update.')}</p></div></div>
   <div className={s.stageHead} aria-hidden="true"><span/><span>{t('ধাপ','Stage')}</span><span className={s.num}>{t('অপেক্ষমাণ','Pending')}</span><span className={s.num}>{t('নির্ধারিত','Scheduled')}</span><span className={s.num}>{t('চলছে','In progress')}</span><span className={s.num}>{t('সম্পন্ন','Done')}</span><span>{t('ব্যতিক্রম','Exceptions')}</span><span/></div>
   {catalog.filter(entry=>entry.active).map(entry=>{
    const count=agency.counts[entry.key];
    const legacyFee=agency.legacyFeeStages.includes(entry.key);
    return <Link key={entry.key} className={s.stageRow} href={`/admin/workflow/${agency.id}/${entry.key}`}>
     <span className={s.position}>{n(entry.position)}</span>
     <span className={s.stageName}><strong>{stage(entry)}</strong><small>{label(kindLabels[entry.kind])}{legacyFee?` · ${t('ফি পুরোনো পেজে','fee in legacy page')}`:''}</small></span>
     <span className={s.num}>{n(count?.pending??0)}</span>
     <span className={s.num}>{n(count?.scheduled??0)}</span>
     <span className={s.num}>{n(count?.inProgress??0)}</span>
     <span className={s.num}>{n(count?.done??0)}</span>
     <span className={s.exceptions}>
      {count?.overdue?<span className={s.pill} data-tone="red">{t('তারিখ পার','Overdue')} {n(count.overdue)}</span>:null}
      {count?.stuck?<span className={s.pill} data-tone="amber">{t('আটকে','Stuck')} {n(count.stuck)}</span>:null}
      {count?.expiring?<span className={s.pill} data-tone="amber">{t('মেয়াদ শেষের পথে','Expiring')} {n(count.expiring)}</span>:null}
      {count?.failed?<span className={s.pill} data-tone="red">{t('ব্যর্থ','Failed')} {n(count.failed)}</span>:null}
      {!count?.overdue&&!count?.stuck&&!count?.expiring&&!count?.failed&&<span className={s.quiet}>—</span>}
     </span>
     <span className={s.actions}><ChevronRight size={16}/></span>
    </Link>;
   })}
  </section>
  {mode==='live'&&context.master&&agency.id==='alislah'&&<LegacyBackfillPanel catalog={catalog} passports={agency.passports}/>}
  {agency.legacyFeeStages.length>0&&<section className={s.panel}>
   <div className={s.panelHead}><div><h2>{t('ফি-র ধাপ','Fee stages')}</h2><p>{t('এই প্রতিষ্ঠানের ফি এখনো পুরোনো পেজে চলে; status সেখান থেকে board-এ আসে।','This organization still settles these fees in its legacy pages; status flows from there to the board.')}</p></div></div>
   <div className={s.toolbar}>{agency.legacyFeeStages.map(key=>{const entry=catalog.find(c=>c.key===key);const href=legacyFeePages[key];return entry?<Link key={key} className={s.button} href={href??`/admin/central-services?company=${agency.id}`}>{stage(entry)}<ArrowUpRight size={14}/></Link>:null;})}</div>
  </section>}
 </div>;
}
