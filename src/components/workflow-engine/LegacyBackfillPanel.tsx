'use client';
import {useState} from 'react';
import {useRouter} from 'next/navigation';
import {parseBackfill,type BackfillReport,type StageCatalogEntry} from '@/lib/workflow-engine/contracts';
import {statusLabels,type StageStatus} from '@/lib/workflow-engine/contracts';
import {describeError,EngineRequestError,postEngine,requestId,useBoardText} from './shared';
import s from './workflow-engine.module.css';

/** Phase 4 (Master only, AL ISLAH): read the legacy passport_list into the engine. The dry run is the report the
 * owner approves; apply writes passports, stage states and backfill events, and never touches the legacy row. */
export default function LegacyBackfillPanel({catalog,passports}:{catalog:StageCatalogEntry[];passports:number}){
 const {t,label,n,stage}=useBoardText();
 const router=useRouter();
 const [report,setReport]=useState<BackfillReport|null>(null);
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState<{tone:'red'|'green'|'muted';text:string}|null>(null);
 const [confirmed,setConfirmed]=useState(false);
 async function run(dryRun:boolean){
  setBusy(true);setMessage(null);
  try{
   const result=parseBackfill(await postEngine({action:'backfill',dryRun,confirmed:!dryRun&&confirmed,requestId:requestId()}));
   setReport(result);
   setMessage(dryRun?{tone:'muted',text:t('এটা শুধু report; কিছু লেখা হয়নি।','Report only; nothing was written.')}:{tone:'green',text:t('ব্যাকফিল সম্পন্ন। পাতাটি আবার লোড হচ্ছে।','Backfill done. Reloading the page.')});
   if(!dryRun)router.refresh();
  }catch(error){setMessage({tone:'red',text:error instanceof EngineRequestError?describeError(error.code,t):t('চালানো যায়নি।','Could not run.')});}
  finally{setBusy(false);}
 }
 const rows=report?catalog.filter(c=>c.active).map(entry=>({entry,counts:Object.fromEntries(Object.entries(report.byStageStatus).filter(([key])=>key.startsWith(entry.key+'.')).map(([key,value])=>[key.slice(entry.key.length+1),value]))})):[];
 const statuses:StageStatus[]=['pending','scheduled','in_progress','done','failed','not_applicable'];
 return <section className={s.panel} aria-labelledby="legacy-backfill-title">
  <div className={s.panelHead}><div><h2 id="legacy-backfill-title">{t('পুরোনো তালিকা থেকে ব্যাকফিল','Backfill from the legacy list')}</h2>
   <p>{t('Active পাসপোর্টগুলো engine-এ তোলে; পুরোনো পেজ ও column অপরিবর্তিত থাকে। আগে report দেখুন, তারপর অনুমোদন দিয়ে apply।','Brings the Active passports into the engine; the legacy pages and columns stay as they are. Read the report first, then approve and apply.')}</p></div>
   <div className={s.actions}><button className={s.button} type="button" disabled={busy} onClick={()=>run(true)}>{t('Report দেখুন (dry run)','Show report (dry run)')}</button></div>
  </div>
  {passports>0&&<p className={s.status}>{t('Engine-এ এখন','In the engine now')}: {n(passports)} {t('পাসপোর্ট। আবার apply করলে শুধু বদলানো status event হিসেবে উঠবে।','passports. Applying again only records what changed.')}</p>}
  {message&&<p className={s.status} role="status" data-tone={message.tone==='muted'?undefined:message.tone}>{message.text}</p>}
  {report&&<>
   <div className={s.toolbar}><span className={s.pill} data-tone={report.dryRun?'amber':'green'}>{report.dryRun?t('Dry run','Dry run'):t('Applied','Applied')}</span><span className={s.quiet}>{t('Active পাসপোর্ট','Active passports')}: {n(report.passports)} · {t('ব্যতিক্রম','Anomalies')}: {n(report.anomalies.length)}</span></div>
   <div className={s.tableWrap}><table className={s.table} data-compact="">
    <thead><tr><th>{t('ধাপ','Stage')}</th>{statuses.map(st=><th key={st} className={s.num}>{label(statusLabels[st])}</th>)}</tr></thead>
    <tbody>{rows.map(({entry,counts})=><tr key={entry.key}><td>{stage(entry)}</td>{statuses.map(st=><td key={st} className={s.num}>{n(counts[st]??0)}</td>)}</tr>)}</tbody>
   </table></div>
   {report.anomalies.length>0&&<div className={s.drawer}><strong>{t('ব্যতিক্রম (passport id · ধাপ · কারণ)','Anomalies (passport id · stage · reason)')}</strong>
    <ul className={s.timeline}>{report.anomalies.slice(0,100).map((a,i)=><li key={i}><span>#{a.passportId}{a.stage?` · ${stage(catalog.find(c=>c.key===a.stage)??{labelBn:a.stage,labelEn:a.stage})}`:''}</span><span className={s.quiet}>{a.note}</span></li>)}</ul>
    {report.anomalies.length>100&&<span className={s.quiet}>+{n(report.anomalies.length-100)}</span>}</div>}
   {report.dryRun&&<div className={s.editor}>
    <label className={s.meta}><input type="checkbox" checked={confirmed} onChange={event=>setConfirmed(event.target.checked)}/> {t('Report দেখেছি; Active পাসপোর্টগুলো engine-এ তুলতে অনুমোদন দিচ্ছি।','I have read the report and approve bringing the Active passports into the engine.')}</label>
    <div className={s.actions}><button className={s.primary} type="button" disabled={busy||!confirmed} onClick={()=>run(false)}>{t('Apply করুন','Apply')}</button></div>
   </div>}
  </>}
 </section>;
}
