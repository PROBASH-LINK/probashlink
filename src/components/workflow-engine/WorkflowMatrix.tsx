'use client';
import {useMemo,useState,type CSSProperties} from 'react';
import {useRouter} from 'next/navigation';
import Link from 'next/link';
import {AlertTriangle,ArrowUpRight,RefreshCw} from 'lucide-react';
import type {MatrixSnapshot} from '@/lib/workflow-engine/contracts';
import type {EngineMode} from '@/lib/workflow-engine/server-types';
import AgencyMark from './AgencyMark';
import StageBar,{StageLegend} from './StageBar';
import {describeError,kindLabels,sampleNotice,useBoardText} from './shared';
import s from './workflow-engine.module.css';

/** Master landing: one row per organization, one small bar per stage, red where work is past its date or failed.
 * The Organizations view (/admin?view=companies&scope=all) keeps the cards and the new-organization form. */
export default function WorkflowMatrix({mode,snapshot,error}:{mode:EngineMode;snapshot:MatrixSnapshot|null;error?:string|null}){
 const {t,label,n,stage}=useBoardText();
 const router=useRouter();
 const [numbers,setNumbers]=useState(false);
 const agencies=useMemo(()=>snapshot?.agencies??[],[snapshot]);
 const catalog=(snapshot?.catalog??[]).filter(entry=>entry.active);
 const active=useMemo(()=>agencies.filter(a=>a.active),[agencies]);
 const totals=useMemo(()=>{
  let passports=0,scheduled=0,overdue=0,failed=0;
  for(const agency of active){passports+=agency.passports;for(const count of Object.values(agency.counts)){scheduled+=count.scheduled;overdue+=count.overdue;failed+=count.failed;}}
  return {passports,scheduled,overdue,failed};
 },[active]);
 if(!snapshot){
  return <div className={s.root}><section className={s.panel}><div className={s.empty}><AlertTriangle size={22}/><p>{error==='WORKFLOW_ENGINE_NOT_INSTALLED'?t('Engine migration Central-এ এখনো apply হয়নি।','The engine migration is not applied to Central yet.'):t('রেকর্ড এখনো লোড হয়নি।','Records have not loaded yet.')}</p>
   {error&&error!=='WORKFLOW_ENGINE_NOT_INSTALLED'&&<p className={s.quiet}>{describeError(error,t)}</p>}
   <button className={s.button} onClick={()=>router.refresh()}><RefreshCw size={14}/>{t('আবার চেষ্টা','Retry')}</button></div></section></div>;
 }
 const by=(key:'overdue'|'failed'|'scheduled')=>active.filter(a=>Object.values(a.counts).some(c=>c[key]>0)).map(a=>`${shortName(a.name)} ${n(Object.values(a.counts).reduce((sum,c)=>sum+c[key],0))}`).join(' · ');
 const grid={'--stages':catalog.length} as CSSProperties;
 return <div className={s.root}>
  {mode==='sample'&&<p className={s.banner} role="status"><AlertTriangle size={16}/><span><strong>{t('নমুনা','Sample')}</strong> · {label(sampleNotice)}</span></p>}
  <div className={s.pageHead}>
   <div className={s.rowMain}><h1>{t('ওয়ার্কফ্লো বোর্ড','Workflow board')}</h1><span className={s.quiet}>{n(active.length)} {t('টি সক্রিয় প্রতিষ্ঠান','active organizations')} · {n(totals.passports)} {t('পাসপোর্ট','passports')}</span></div>
   <span style={{flex:1}}/>
   <Link className={s.link} href="/admin?view=companies&scope=all">{t('প্রতিষ্ঠান যোগ ও ব্যবস্থাপনা','Add and manage organizations')} <ArrowUpRight size={13} style={{verticalAlign:-2}}/></Link>
  </div>
  {totals.passports>0&&<div className={s.attention}>
   <div className={s.attentionTile} data-tone={totals.scheduled?'amber':undefined}><strong>{n(totals.scheduled)}</strong><span><span>{t('নির্ধারিত','Scheduled')}</span><small>{totals.scheduled?by('scheduled'):t('কিছু নির্ধারিত নেই','Nothing scheduled')}</small></span></div>
   <div className={s.attentionTile} data-tone={totals.overdue?'red':undefined}><strong>{n(totals.overdue)}</strong><span><span>{t('তারিখ পার হয়েছে','Past their date')}</span><small>{totals.overdue?by('overdue'):t('কোনো তারিখ পার হয়নি','No date has passed')}</small></span></div>
   <div className={s.attentionTile} data-tone={totals.failed?'red':undefined}><strong>{n(totals.failed)}</strong><span><span>{t('ব্যর্থ','Failed')}</span><small>{totals.failed?by('failed'):t('কোনো ব্যর্থ নেই','None failed')}</small></span></div>
  </div>}
  <section className={s.panel} aria-labelledby="workflow-matrix-title">
   <div className={s.panelHead}><div><h2 id="workflow-matrix-title">{t('প্রতিষ্ঠান × ধাপ','Organizations × stages')}</h2></div>
    <button className={s.button} type="button" aria-pressed={numbers} onClick={()=>setNumbers(v=>!v)}>{numbers?t('bar-এ দেখুন','Show as bars'):t('সংখ্যায় দেখুন','Show as numbers')}</button></div>
   {!numbers&&<><StageLegend/>
    <div className={s.orgHead} style={grid} aria-hidden="true"><span>{t('প্রতিষ্ঠান','Organization')}</span>{catalog.map(entry=><span key={entry.key}>{stage(entry)}</span>)}<span/></div>
    {agencies.map(agency=><div key={agency.id} className={s.orgRow} style={grid}>
     <span className={s.cardTop}><AgencyMark name={agency.name} brandColor={agency.brandColor} logoUrl={agency.logoUrl} size={28}/><span className={s.rowMain}><strong>{agency.name}</strong>
      <small>{agency.license??t('লাইসেন্স দেওয়া নেই','No license on file')}{agency.passports?` · ${n(agency.passports)}`:''}</small>
      <span className={s.meta}>
       {!agency.active&&<span className={s.pill} data-tone="red">{t('নিষ্ক্রিয়','Inactive')}</span>}
       {agency.accessState==='suspended'&&<span className={s.pill} data-tone="red">{t('স্থগিত','Suspended')}</span>}
       {!agency.configured&&<span className={s.pill} data-tone="amber">{t('সেটআপ অসম্পূর্ণ','Setup incomplete')}</span>}
       {agency.ratesMissing.length>0&&<span className={s.pill} data-tone="amber">{t('ফি-র হার বাকি','Fee rates missing')}</span>}
      </span></span></span>
     {agency.passports===0?<span className={s.orgEmpty}>{t('এখনো কোনো পাসপোর্ট নেই — প্রথম পাসপোর্ট যোগ হলে এখানে ধাপগুলো দেখা যাবে।','No passports yet — stages appear here once the first passport is added.')}</span>:
      catalog.map(entry=>{const count=agency.counts[entry.key];const alert=(count?.overdue??0)+(count?.failed??0);return <Link key={entry.key} className={s.orgCell} href={`/admin/workflow/${agency.id}/${entry.key}`} title={stage(entry)}>
       <StageBar count={count} small/><small>{n(count?.open??0)}{alert?<> · <em>{n(alert)}</em></>:null}</small></Link>;})}
     <Link className={s.link} href={`/admin/workflow/${agency.id}`}>{t('বোর্ড','Board')} ›</Link>
    </div>)}
   </>}
   {numbers&&<div className={s.tableWrap}><table className={`${s.table} ${s.matrix}`} data-compact="">
    <thead><tr><th>{t('ধাপ','Stage')}</th>{active.map(agency=><th key={agency.id}><Link className={s.agencyHeadCell} href={`/admin/workflow/${agency.id}`} title={agency.name}><AgencyMark name={agency.name} brandColor={agency.brandColor} logoUrl={agency.logoUrl} size={22}/>{shortName(agency.name)}</Link></th>)}<th className={s.num}>{t('মোট','Total')}</th></tr></thead>
    <tbody>
     {catalog.map(entry=>{
      const rowOpen=active.reduce((sum,agency)=>sum+(agency.counts[entry.key]?.open??0),0);
      return <tr key={entry.key}>
       <td><div className={s.stageName}><strong>{stage(entry)}</strong><small>{label(kindLabels[entry.kind])}</small></div></td>
       {active.map(agency=>{const count=agency.counts[entry.key];return <td key={agency.id} className={s.num}>
        <Link href={`/admin/workflow/${agency.id}/${entry.key}`}>{n(count?.open??0)}{count?.overdue?<span className={s.count}>{n(count.overdue)}</span>:null}</Link></td>;})}
       <td className={s.num}><strong>{n(rowOpen)}</strong></td>
      </tr>;
     })}
     <tr><td><strong>{t('পাসপোর্ট','Passports')}</strong></td>{active.map(agency=><td key={agency.id} className={s.num}><Link href={`/admin/workflow/${agency.id}`}>{n(agency.passports)}</Link></td>)}<td className={s.num}><strong>{n(totals.passports)}</strong></td></tr>
    </tbody>
   </table></div>}
  </section>
 </div>;
}

function shortName(name:string){
 const words=name.split(/\s+/).filter(Boolean);
 return words.length<=2?name:words.slice(0,2).join(' ');
}
