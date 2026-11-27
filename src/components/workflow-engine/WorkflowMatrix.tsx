'use client';
import {useMemo,useState} from 'react';
import {useRouter} from 'next/navigation';
import Link from 'next/link';
import {AlertTriangle,ArrowUpRight,RefreshCw} from 'lucide-react';
import type {AgencyCard,MatrixSnapshot} from '@/lib/workflow-engine/contracts';
import type {EngineMode} from '@/lib/workflow-engine/server-types';
import AgencyMark from './AgencyMark';
import ProvisionAgencyForm from './ProvisionAgencyForm';
import {describeError,kindLabels,sampleNotice,useBoardText} from './shared';
import s from './workflow-engine.module.css';

/** Master matrix: a row per stage, a column per agency, open counts in the cells, red where a date has passed. */
export default function WorkflowMatrix({mode,snapshot,error}:{mode:EngineMode;snapshot:MatrixSnapshot|null;error?:string|null}){
 const {t,label,n,stage}=useBoardText();
 const router=useRouter();
 const [agencies,setAgencies]=useState<AgencyCard[]>(snapshot?.agencies??[]);
 const catalog=snapshot?.catalog??[];
 const active=useMemo(()=>agencies.filter(a=>a.active),[agencies]);
 const totals=useMemo(()=>{
  let passports=0,open=0,overdue=0;
  for(const agency of active){passports+=agency.passports;for(const count of Object.values(agency.counts)){open+=count.open;overdue+=count.overdue;}}
  return {passports,open,overdue};
 },[active]);
 if(!snapshot){
  return <div className={s.root}><section className={s.panel}><div className={s.empty}><AlertTriangle size={22}/><p>{error==='WORKFLOW_ENGINE_NOT_INSTALLED'?t('Engine migration Central-এ এখনো apply হয়নি।','The engine migration is not applied to Central yet.'):t('রেকর্ড এখনো লোড হয়নি।','Records have not loaded yet.')}</p>
   {error&&error!=='WORKFLOW_ENGINE_NOT_INSTALLED'&&<p className={s.quiet}>{describeError(error,t)}</p>}
   <button className={s.button} onClick={()=>router.refresh()}><RefreshCw size={14}/>{t('আবার চেষ্টা','Retry')}</button></div></section></div>;
 }
 return <div className={s.root}>
  {mode==='sample'&&<p className={s.banner} role="status"><AlertTriangle size={16}/><span><strong>{t('নমুনা','Sample')}</strong> · {label(sampleNotice)}</span></p>}
  <div className={s.kpis}>
   <div className={s.kpi}><span>{t('সক্রিয় প্রতিষ্ঠান','Active organizations')}</span><strong>{n(active.length)}</strong></div>
   <div className={s.kpi}><span>{t('পাসপোর্ট','Passports')}</span><strong>{n(totals.passports)}</strong></div>
   <div className={s.kpi}><span>{t('খোলা ধাপ','Open stage items')}</span><strong>{n(totals.open)}</strong></div>
   <div className={s.kpi} data-tone={totals.overdue?'red':undefined}><span>{t('তারিখ পার','Overdue')}</span><strong>{n(totals.overdue)}</strong></div>
  </div>
  <section className={s.panel} aria-labelledby="workflow-matrix-title">
   <div className={s.panelHead}><div><h2 id="workflow-matrix-title">{t('ধাপ × প্রতিষ্ঠান','Stages × organizations')}</h2><p>{t('ঘরে খোলা সংখ্যা; লালে তারিখ-পার। ঘরে ক্লিক করলে সেই queue খোলে।','Open counts per cell; red is past its date. A cell opens that queue.')}</p></div></div>
   <div className={s.tableWrap}><table className={`${s.table} ${s.matrix}`} data-compact="">
    <thead><tr><th>{t('ধাপ','Stage')}</th>{active.map(agency=><th key={agency.id}><Link className={s.agencyHeadCell} href={`/admin/workflow/${agency.id}`} title={agency.name}><AgencyMark name={agency.name} brandColor={agency.brandColor} logoUrl={agency.logoUrl} size={22}/>{shortName(agency.name)}</Link></th>)}<th className={s.num}>{t('মোট','Total')}</th></tr></thead>
    <tbody>
     {catalog.filter(entry=>entry.active).map(entry=>{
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
   </table></div>
  </section>
  <section className={s.panel} aria-labelledby="workflow-agencies-title">
   <div className={s.panelHead}><div><h2 id="workflow-agencies-title">{t('প্রতিষ্ঠান','Organizations')}</h2><p>{t('Registry থেকে; যোগ হওয়ার সাথে সাথেই এখানে।','From the registry; here the moment it is added.')}</p></div></div>
   <div className={s.cards}>
    {agencies.map(agency=><article key={agency.id} className={s.card} aria-label={agency.name}>
     <div className={s.cardTop}><AgencyMark name={agency.name} brandColor={agency.brandColor} logoUrl={agency.logoUrl}/><div className={s.rowMain}><strong>{agency.name}</strong><small>{agency.license??t('লাইসেন্স দেওয়া নেই','No license on file')}</small></div></div>
     <div className={s.cardNumbers}><span><b>{n(agency.passports)}</b>{t('পাসপোর্ট','passports')}</span><span><b>{n(Object.values(agency.counts).reduce((sum,count)=>sum+count.open,0))}</b>{t('খোলা','open')}</span><span><b>{n(Object.values(agency.counts).reduce((sum,count)=>sum+count.overdue,0))}</b>{t('তারিখ পার','overdue')}</span></div>
     <div className={s.meta}>
      {!agency.active&&<span className={s.pill} data-tone="red">{t('নিষ্ক্রিয়','Inactive')}</span>}
      {agency.accessState==='suspended'&&<span className={s.pill} data-tone="red">{t('স্থগিত','Suspended')}</span>}
      {!agency.configured&&<span className={s.pill} data-tone="amber">{t('engine config নেই','No engine config')}</span>}
      {agency.ratesMissing.length>0&&<Link className={s.pill} data-tone="amber" href={`/admin/central-services?company=${agency.id}`}>{t('rate ঠিক করা হয়নি','Rates not set')}: {agency.ratesMissing.join(', ')}</Link>}
      {agency.legacyFeeStages.length>0&&<span className={s.pill}>{t('ফি পুরোনো ব্যবস্থায়','Fees in legacy pages')}: {agency.legacyFeeStages.join(', ')}</span>}
     </div>
     <div className={s.actions}><Link className={s.primary} href={`/admin/workflow/${agency.id}`}>{t('বোর্ড খুলুন','Open board')}<ArrowUpRight size={14}/></Link></div>
    </article>)}
   </div>
  </section>
  <ProvisionAgencyForm mode={mode} existing={agencies} catalogKeys={catalog.map(entry=>entry.key)} onProvisioned={agency=>setAgencies(previous=>previous.some(a=>a.id===agency.id)?previous.map(a=>a.id===agency.id?{...a,...agency}:a):[...previous,agency])}/>
 </div>;
}

function shortName(name:string){
 const words=name.split(/\s+/).filter(Boolean);
 return words.length<=2?name:words.slice(0,2).join(' ');
}
