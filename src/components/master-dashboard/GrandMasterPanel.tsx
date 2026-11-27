import Link from 'next/link';
import {useState} from 'react';
import {ArrowUpRight,Building2,ClipboardList,Crown,MessageCircle,ShieldCheck,WalletCards} from 'lucide-react';
import {companies} from '@/lib/master-dashboard/companies';
import {grandMasterHref,type CompanyScope,type Language} from '@/lib/master-dashboard/control-center';
import type {MasterSnapshot} from '@/lib/master-dashboard/model';
import {reportStatus,sectionSummary} from '@/lib/master-dashboard/section-model';
import s from './grand-master-panel.module.css';
import motion from './premium-dashboard-motion.module.css';

export default function GrandMasterPanel({snapshot,loading,scope,language,query,preview}: {
 snapshot:MasterSnapshot|null;loading:boolean;scope:CompanyScope;language:Language;query:string;preview:boolean;
}){
 const t=(bn:string,en:string)=>language==='bn'?bn:en;
 const [page,setPage]=useState(0);
 const needle=query.trim().toLowerCase();
 const directory=Object.values(companies).filter(company=>(scope==='all'||scope===company.id)&&
  [company.name,company.id,company.domain].some(value=>value.toLowerCase().includes(needle)));
 const reports=new Map(snapshot?.companies.map(row=>[row.id,row])??[]);
 const summary=sectionSummary(snapshot,scope);
 const receipts=snapshot?.companies.filter(row=>(scope==='all'||scope===row.id)&&row.status==='available'&&
  typeof row.moneyReceipts==='number'&&Number.isSafeInteger(row.moneyReceipts)&&row.moneyReceipts>=0)??[];
 const receiptsTotal=receipts.reduce((total,row)=>total+(row.moneyReceipts??0),0);
 const stats=[
  {label:t('লিড','Lead records'),value:summary.total?.leads,coverage:summary.available,icon:MessageCircle,view:'inbox'},
  {label:t('কথোপকথন','Conversations'),value:summary.total?.conversations,coverage:summary.available,icon:MessageCircle,view:'inbox'},
  {label:t('পাসপোর্ট','Passport records'),value:summary.total?.passports,coverage:summary.available,icon:ClipboardList,view:'operations'},
  {label:t('রসিদ','Receipt records'),value:receipts.length&&Number.isSafeInteger(receiptsTotal)?receiptsTotal:undefined,coverage:receipts.length,icon:WalletCards,view:'finance'},
 ] as const;
 const n=new Intl.NumberFormat(language==='bn'?'bn-BD':'en-GB');
 const pageSize=12;
 const currentPage=Math.min(page,Math.max(0,Math.ceil(directory.length/pageSize)-1));
 return <section className={s.panel} aria-label="Grand Master founder controls">
  <div className={s.heading}>
   <div className={s.headingCopy}><span className={s.eyebrow}><Crown size={16}/> {preview?t('প্রতিষ্ঠাতা ড্যাশবোর্ড প্রিভিউ','Founder dashboard preview'):t('প্রতিষ্ঠাতার ওয়ার্কস্পেস','Founder workspace')}</span>
    <h2>{t('পোর্টফোলিওর সারসংক্ষেপ','Portfolio overview')}</h2>
   </div>
   {!preview&&<span className={s.secure}><ShieldCheck size={16}/> {t('সার্ভারে প্রবেশাধিকার যাচাইকৃত','Server-verified access')}</span>}
  </div>
  <div className={s.quickGrid} aria-label={t('পোর্টফোলিওর হিসাব','Portfolio totals')}>
   {stats.map(({label,value,coverage,icon:Icon,view})=><Link className={`${s.quickLink} ${motion.edge}`} key={label} href={grandMasterHref(view,scope)} prefetch={false}>
    <Icon size={21} aria-hidden="true"/><span><small>{label}</small><strong className={s.kpiValue}>{value==null?'—':n.format(value)}</strong>
    <small>{n.format(coverage)} / {n.format(summary.expected)} {t('প্রতিষ্ঠানের তথ্য','organizations reporting')}</small></span><ArrowUpRight size={15} aria-hidden="true"/>
   </Link>)}
  </div>
  <div className={s.organizations}><div className={s.sectionHeader}><h3>{t('প্রতিষ্ঠানের রিপোর্ট','Organization report coverage')}</h3></div>
   {directory.length===0&&<p role="status">{t('মিলে এমন প্রতিষ্ঠান পাওয়া যায়নি।','No matching organizations.')}</p>}
   {directory.length>0&&<div className={s.tableWrap}><table className={s.directory}><thead><tr>
    <th scope="col">{t('প্রতিষ্ঠান','Organization')}</th><th scope="col">{t('রিপোর্টের অবস্থা','Reporting status')}</th><th scope="col">{t('গন্তব্য','Destinations')}</th>
   </tr></thead><tbody>{directory.slice(currentPage*pageSize,(currentPage+1)*pageSize).map(company=>{
    const status=reportStatus(reports.get(company.id),loading);
    return <tr key={company.id}><th scope="row"><Link href={grandMasterHref('companies',company.id)} prefetch={false}><Building2 size={16} aria-hidden="true"/>{company.name}</Link></th>
     <td>{status[language==='bn'?0:1]}</td><td><div>
     <Link href={'/grand-master/workspaces?'+new URLSearchParams({agency:company.id,lang:language})} prefetch={false}>{t('ওয়ার্কস্পেস','Workspace')}</Link>
     <Link href={grandMasterHref('reports',company.id)} prefetch={false}>{t('রিপোর্ট','Reports')}</Link></div></td></tr>;
   })}</tbody></table></div>}
   {directory.length>pageSize&&<div className={s.pagination}>
    <button type="button" disabled={currentPage===0} onClick={()=>setPage(currentPage-1)}>{t('আগের পাতা','Previous')}</button>
    <span role="status">{(currentPage+1).toLocaleString(language)} / {Math.ceil(directory.length/pageSize).toLocaleString(language)}</span>
    <button type="button" disabled={(currentPage+1)*pageSize>=directory.length} onClick={()=>setPage(currentPage+1)}>{t('পরের পাতা','Next')}</button>
   </div>}
  </div>
 </section>;
}
