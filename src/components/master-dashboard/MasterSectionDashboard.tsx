'use client';
import CentralStaffDirectory from '@/components/master-staff/CentralStaffDirectory';
import CompanyLogoMark from '@/components/branding/CompanyLogoMark';

import {useMemo,useState} from 'react';
import {ArrowDownToLine,ArrowUpRight,CalendarDays,ChartNoAxesCombined,Check,ChevronRight,ClipboardList,ContactRound,Globe2,MessageCircle,Search,Settings2,ShieldCheck,Users,Wallet,Workflow, type LucideIcon} from 'lucide-react';
import {companies,type CompanyId} from '@/lib/master-dashboard/companies';
import {inboxHref,type CompanyScope,type ControlView,type Language} from '@/lib/master-dashboard/control-center';
import {type MasterSnapshot} from '@/lib/master-dashboard/model';
import {groupedSectionLinks,sectionCompanies,sectionCompanyStatus,sectionSummary,sortSectionCompanies,type SectionCompany,type SectionMetric} from '@/lib/master-dashboard/section-model';
import s from './master-sections.module.css';

type Props={view:ControlView;snapshot:MasterSnapshot|null;scope:CompanyScope;query:string;language:Language;loading:boolean;error?:string;onRefresh:()=>void;onQuery:(value:string)=>void;onLanguage:(value:Language)=>void};
const metricLabels:Record<SectionMetric,[string,string]>={leads:['মোট লিড','Lead records'],newLeads:['নতুন লিড','New leads'],passports:['পাসপোর্ট','Passports'],staff:['টিমের সদস্য','Team members'],conversations:['কথোপকথন','Conversations'],followupsToday:['আজকের ফলো-আপ','Due today'],followupsOverdue:['বকেয়া ফলো-আপ','Overdue follow-ups']};
const groupLabels={all:['সব মডিউল','All modules'],work:['কাজ ও প্রসেসিং','Work & processing'],inbox:['যোগাযোগ ও লিড','Conversations & leads'],finance:['অর্থ ও হিসাব','Finance'],people:['টিম ও অ্যাক্সেস','People & access'],setup:['সেটআপ ও AI','Setup & AI'],reports:['রিপোর্ট','Reports']} as const;
const groupIcons:Record<string,LucideIcon>={work:Workflow,inbox:MessageCircle,finance:Wallet,people:Users,setup:Settings2,reports:ChartNoAxesCombined};

export default function MasterSectionDashboard({view,snapshot,scope,query,language,loading,error,onRefresh,onQuery,onLanguage}:Props){
 const t=(bn:string,en:string)=>language==='bn'?bn:en;
 const label=(text:readonly [string,string])=>text[language==='bn'?0:1];
 const n=(value:number|null|undefined)=>value==null?'—':value.toLocaleString(language==='bn'?'bn-BD':'en-GB');
 const rows=useMemo(()=>sectionCompanies(snapshot,scope,query),[snapshot,scope,query]);
 const summary=useMemo(()=>sectionSummary(snapshot,scope),[snapshot,scope]);
 const [metric,setMetric]=useState<SectionMetric>('leads');
 const [group,setGroup]=useState<keyof typeof groupLabels>('all');
 const sorted=sortSectionCompanies(rows,view==='reports'?metric:'followupsOverdue');
 const allGroups=groupedSectionLinks(rows,query);
 const link=(row:SectionCompany,id:string)=>row.links.find(item=>item.id===id);
 const metricsForView:Partial<Record<ControlView,SectionMetric[]>>={staff:['staff','followupsToday','followupsOverdue'],reports:['leads','passports','conversations','followupsOverdue']};
 const icons:Record<SectionMetric,LucideIcon>={leads:Users,newLeads:Users,passports:ContactRound,staff:ShieldCheck,conversations:MessageCircle,followupsToday:CalendarDays,followupsOverdue:ClipboardList};
 function mark(id:CompanyId){return <span className={s.mark} data-company={id} aria-hidden="true"><CompanyLogoMark company={id}/></span>;}
 function status(row:SectionCompany){return <span className={s.status} data-available={Boolean(row.metrics)}><i/>{label(sectionCompanyStatus(row,loading))}</span>;}
 function empty(){return <div className={s.empty}><Search size={25}/><h3>{t('এই ফিল্টারে কিছু পাওয়া যায়নি','No results for this filter')}</h3><p>{t('অন্য এজেন্সি বা ফিল্টার বেছে নিন।','Choose another agency or filter.')}</p><button onClick={()=>{onQuery('');setGroup('all');}}>{t('ফিল্টার মুছুন','Clear filters')}</button></div>;}
 function action(row:SectionCompany,id:string,primary=false,text?:[string,string]){const item=link(row,id);return item?<a className={primary?s.primary:s.action} href={item.href} title={row.name}>{text?label(text):item[language]}<ArrowUpRight size={14}/></a>:null;}
 function heading(title:[string,string],subtitle?:[string,string],extra?:React.ReactNode){return <div className={s.panelHead}><div><h2>{label(title)}</h2>{subtitle&&<p>{label(subtitle)}</p>}</div>{extra}</div>;}
 function catalog(allowed:string[],title:[string,string],shortcutsFor?:'inbox'){
  const shortcuts=shortcutsFor?[
   {id:'chat',bn:'সরাসরি ইনবক্স',en:'Open an inbox',descriptionBn:'এজেন্সি বেছে সরাসরি তার ইনবক্সে যান।',descriptionEn:'Choose an agency to open its inbox directly.'},
  ].flatMap(shortcut=>{const entry=allGroups.find(item=>item.link.id===shortcut.id);return entry?[{...entry,link:{...entry.link,...shortcut,id:`shortcut-${shortcut.id}`}}]:[];}):[];
  const compactCatalog=view==='operations'||view==='finance';
  const entries=[...shortcuts,...allGroups.filter(entry=>allowed.includes(entry.link.group)&&(view!=='finance'||entry.link.id!=='ksa')&&(view!=='operations'||!['rider','tools','fit-card','central-services'].includes(entry.link.id))&&(view!=='inbox'||!['chat','leads','followups'].includes(entry.link.id)))];
  if(view==='finance'){
   const order=['receipts','medical-payments','takamol-payments','paid-services','finance','owner-finance'];
   entries.sort((a,b)=>order.indexOf(a.link.id)-order.indexOf(b.link.id));
  }
  return <section className={s.panel}>
   {heading(title,compactCatalog?undefined:['একটি কাজ বেছে সঠিক এজেন্সির পেজ খুলুন।','Choose a task, then open the right agency.'])}
   <div className={`${s.moduleGrid} ${compactCatalog?s.paidServicesGrid:''}`}>
    {entries.map(({link:entry,destinations})=>{
     const Icon=entry.id==='shortcut-followups'?ClipboardList:groupIcons[entry.group];
     return <article className={s.moduleCard} key={entry.id}>
      <div className={s.moduleTitle}><span className={s.icon}><Icon size={18}/></span><h3>{entry[language]}</h3></div>
      {!compactCatalog&&<p>{language==='bn'?entry.descriptionBn:entry.descriptionEn}</p>}
      <div className={s.destinations}>{destinations.map(destination=><a key={destination.company} href={destination.href}>{mark(destination.company)}<span>{destination.name}</span><ChevronRight size={14}/></a>)}</div>
     </article>;
    })}
   </div>
   {!entries.length&&empty()}
  </section>;
 }
 /** Finance as one table (owner review, 27 Nov 2026): a row per agency, a column per finance module, receipts first. */
 function financeTable(){
  const order=['receipts','medical-payments','takamol-payments','paid-services','finance','owner-finance'];
  const columns=allGroups.filter(entry=>entry.link.group==='finance'&&entry.link.id!=='ksa').sort((a,b)=>order.indexOf(a.link.id)-order.indexOf(b.link.id));
  const visible=rows.filter(row=>!query.trim()||row.name.toLowerCase().includes(query.trim().toLowerCase())||columns.some(c=>c.destinations.some(d=>d.company===row.id)));
  return <section className={s.panel} aria-label={t('অর্থ ও হিসাব','Finance & accounts')}>
   {heading(['অর্থ ও হিসাব','Finance & accounts'],['এজেন্সি ধরে সারি, মডিউল ধরে কলাম; ঘরে ক্লিক করলে সেই এজেন্সির পেজ খোলে।','One row per agency, one column per module; a cell opens that agency’s page.'])}
   <div className={s.financeWrap}><table className={s.financeTable}>
    <thead><tr><th scope="col">{t('এজেন্সি','Agency')}</th><th scope="col" className={s.num}>{t('রসিদ','Receipts')}</th>{columns.map(c=><th key={c.link.id} scope="col">{c.link[language]}</th>)}</tr></thead>
    <tbody>{visible.map(row=><tr key={row.id}>
     <th scope="row"><span className={s.financeAgency}>{mark(row.id)}<span>{row.name}</span></span></th>
     <td className={s.num}>{row.moneyReceipts===undefined?'—':n(row.moneyReceipts)}</td>
     {columns.map(c=>{const d=c.destinations.find(x=>x.company===row.id);return <td key={c.link.id}>{d?<a href={d.href} aria-label={`${c.link[language]} · ${row.name}`}><ArrowUpRight size={15}/><span>{t('খুলুন','Open')}</span></a>:<span className={s.financeNone} aria-hidden="true">·</span>}</td>;})}
    </tr>)}</tbody>
   </table></div>
   {!visible.length&&empty()}
  </section>;
 }
 const kpis=metricsForView[view];
 return <div className={s.sections} data-section={view}>
  {view!=='paid-services'&&view!=='operations'&&view!=='inbox'&&(loading||error||!summary.complete)&&(<div className={s.dataBar} role="status"><span><i data-complete={summary.complete&&!error}/>{loading?t('তথ্য হালনাগাদ হচ্ছে…','Updating records…'):snapshot?`${n(summary.available)}/${n(summary.expected)} ${t('এজেন্সির তথ্য','agencies available')}`:t('তথ্যের অপেক্ষায়','Awaiting records')}{!summary.complete&&snapshot&&<b>{t('· আংশিক হিসাব','· Partial totals')}</b>}{error&&snapshot&&<b>{t('· আগের সফল আপডেট','· Last successful update')}</b>}</span><span>{snapshot&&<time dateTime={snapshot.checkedAt}>{new Date(snapshot.checkedAt).toLocaleTimeString(language==='bn'?'bn-BD':'en-GB',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Dhaka'})} · {t('ঢাকা','Dhaka')}</time>}{!summary.complete&&<button disabled={loading} onClick={onRefresh}>{t('আবার চেষ্টা','Retry')}</button>}</span></div>)}
  {kpis&&<div className={s.stats}>{kpis.map(key=>{const Icon=icons[key];return <div className={s.stat} key={key} data-metric={key}><span className={s.icon}><Icon size={20}/></span><div><span>{label(metricLabels[key])}</span><strong>{n(summary.total?.[key])}</strong></div></div>;})}</div>}
  {view==='operations'&&catalog(['work'],['প্রসেসিং ও টুলস','Processing & tools'])}
  {(view==='paid-services'||view==='operations')&&<section className={s.panel} aria-label={t('পেইড সার্ভিস','Paid Services')}>
   {view==='operations'&&heading(['পেইড সার্ভিস','Paid Services'])}
   <div className={`${s.moduleGrid} ${s.paidServicesGrid}`}>{[
    {id:'medical',bn:'মেডিকেল',en:'Medical'},
    {id:'takamul',bn:'তাকামোল',en:'Takamol'},
    {id:'manpower',bn:'ম্যানপাওয়ার / BMET Clearance',en:'Manpower / BMET Clearance'},
    {id:'mofa-finger',bn:'MOFA & Finger',en:'MOFA & Finger'},
   ].filter(service=>!query.trim()||`${service.bn} ${service.en}`.toLowerCase().includes(query.trim().toLowerCase())).map(service=><article className={s.moduleCard} key={service.id}>
    <div className={s.moduleTitle}><span className={s.icon}><Workflow size={18}/></span><h3>{service[language]}</h3></div>
    <div className={s.destinations}>{Object.values(companies).map(company=><a key={company.id} href={`/admin/services/${service.id}?company=${company.id}`}>{mark(company.id)}<span>{company.name}</span><ChevronRight size={14}/></a>)}</div>
   </article>)}</div>
  </section>}
  {view==='inbox'&&<section className={s.panel}>{heading(['ইনবক্স','Inbox'])}<div className={`${s.moduleGrid} ${s.inboxGrid}`}>{Object.values(companies).filter(company=>!query.trim()||company.name.toLowerCase().includes(query.trim().toLowerCase())).map(company=><article className={`${s.moduleCard} ${s.inboxCard}`} key={company.id}><div className={s.moduleTitle}>{mark(company.id)}<h3>{company.name}</h3></div><a className={s.primary} href={inboxHref(company.id)}><MessageCircle size={17}/>{t('ইনবক্স খুলুন','Open inbox')}<ArrowUpRight size={15}/></a></article>)}</div></section>}
  {view==='finance'&&financeTable()}
  {view==='staff'&&scope==='all'&&<CentralStaffDirectory language={language}/>}
  {view==='staff'&&<section className={s.panel}>{heading(['প্রতিটি এজেন্সির টিম','Teams by agency'],['দায়িত্ব ও প্রবেশাধিকার পরিচালনার জন্য এজেন্সি খুলুন।','Open an agency to manage responsibilities and access.'])}<div className={s.peopleGrid}>{rows.map(row=><article key={row.id}><div className={s.cardHead}>{mark(row.id)}<div><h3>{row.name}</h3>{status(row)}</div></div><div className={s.peopleCount}><strong>{n(row.metrics?.staff)}</strong><span>{t('টিমের সদস্য','team members')}</span></div><dl className={s.miniMetrics}><div><dt>{t('আজকের ফলো-আপ','Due today')}</dt><dd>{n(row.metrics?.followupsToday)}</dd></div><div><dt>{t('বকেয়া ফলো-আপ','Overdue')}</dt><dd>{n(row.metrics?.followupsOverdue)}</dd></div></dl>{action(row,'staff',true,[t('টিম ও অ্যাক্সেস খুলুন','Manage team & access'),'Manage team & access'])}</article>)}</div>{!rows.length&&empty()}<p className={s.note}><ShieldCheck size={14}/>{t('সদস্য সংখ্যা এজেন্সিভিত্তিক; একই ব্যক্তি একাধিক এজেন্সিতে থাকতে পারেন। অ্যাক্সেস পরিবর্তন সংশ্লিষ্ট টিম পেজে হবে।','Membership counts are per agency; a person may belong to more than one agency. Access changes are handled on the team page.')}</p></section>}
  {view==='reports'&&<>
   <section className={s.panel}>{heading(['দৈনিক স্টাফ বরাদ্দ','Daily staff assignments'],['প্রতিদিনের স্টাফের চ্যাট বরাদ্দ, স্টাফের উত্তর ও উত্তর বাকি—এজেন্সি অনুযায়ী দেখুন।','See chat assignments, staff replies and chats awaiting reply by agency and day.'],<a className={s.primary} href={`/admin/reports/hourly?company=${scope}`}>{t('দিনের রিপোর্ট খুলুন','Open daily report')}<ArrowUpRight size={15}/></a>)}</section>
   <section className={s.panel}>{heading(['এজেন্সির তুলনামূলক চিত্র','Agency comparison'],['বর্তমান রেকর্ডের সংখ্যা; সময়ভিত্তিক বৃদ্ধির হার নয়।','Current record counts, not a historical growth rate.'],<label className={s.select}><span>{t('মাপকাঠি','Metric')}</span><select aria-label={t('তুলনার মাপকাঠি','Comparison metric')} value={metric} onChange={event=>setMetric(event.target.value as SectionMetric)}>{Object.entries(metricLabels).map(([key,value])=><option key={key} value={key}>{label(value)}</option>)}</select></label>)}<div className={s.comparison}>{sorted.map(row=>{const max=Math.max(1,...rows.map(item=>item.metrics?.[metric]??0));return <div key={row.id}><span>{mark(row.id)}<strong>{row.name}</strong></span><span className={s.track}><i style={{width:row.metrics?`${row.metrics[metric]/max*100}%`:'0%'}}/></span><b>{n(row.metrics?.[metric])}</b>{action(row,'reports',false,[t('রিপোর্ট','Report'),'Report'])}</div>;})}</div>{!rows.length&&empty()}</section>
   <section className={s.panel}>{heading(['সম্পূর্ণ রেকর্ড টেবিল','Record details'],['প্রতিটি এজেন্সির রেকর্ড আলাদাভাবে গণনা করা হয়।','Records are counted separately for each agency.'],scope==='all'?summary.complete&&!loading&&!error?<a className={s.action} href="/api/admin/overview?format=csv" download><ArrowDownToLine size={15}/>{t('সব এজেন্সির CSV','Full portfolio CSV')}</a>:<button className={s.action} disabled title={t('সব এজেন্সির বর্তমান তথ্য আসার পর ডাউনলোড করুন।','Refresh all agencies before downloading.')}><ArrowDownToLine size={15}/>{t('সম্পূর্ণ তথ্যের অপেক্ষায়','Awaiting complete data')}</button>:undefined)}<div className={s.tableWrap}><table><caption>{t('নির্বাচিত এজেন্সির বর্তমান রেকর্ড','Current records for selected agencies')}</caption><thead><tr><th>{t('এজেন্সি','Agency')}</th>{Object.values(metricLabels).map(value=><th key={value[1]}>{label(value)}</th>)}</tr></thead><tbody>{sorted.map(row=><tr key={row.id}><th><a href={link(row,'reports')?.href}>{row.name}</a></th>{(Object.keys(metricLabels) as SectionMetric[]).map(key=><td key={key}>{n(row.metrics?.[key])}</td>)}</tr>)}</tbody></table></div><div className={s.mobileReports}>{sorted.map(row=><article key={row.id}><h3>{mark(row.id)}{row.name}</h3><dl>{(Object.keys(metricLabels) as SectionMetric[]).map(key=><div key={key}><dt>{label(metricLabels[key])}</dt><dd>{n(row.metrics?.[key])}</dd></div>)}</dl>{action(row,'reports')}</article>)}</div><p className={s.note}>{t('একই গ্রাহক একাধিক এজেন্সিতে থাকতে পারেন। অনুপস্থিত তথ্য “—” হিসেবে দেখানো হয়। CSV সব এজেন্সির নতুন তথ্য সংগ্রহ করে তৈরি হয়।','A customer may appear in more than one agency. Unavailable values remain “—”. The CSV collects a fresh snapshot of all agencies.')}</p></section>
  </>}
  {view==='settings'&&<>
   <div className={s.preferences}><section className={s.panel}>{heading(['ভাষা ও চেহারা','Language & appearance'],['এই ডিভাইসে আপনার কাজের পছন্দ।','Your workspace preferences on this device.'])}<div className={s.preferenceRow}><span><Globe2 size={19}/><strong>{t('ড্যাশবোর্ডের ভাষা','Dashboard language')}</strong></span><div className={s.segments}><button aria-pressed={language==='bn'} onClick={()=>onLanguage('bn')}>বাংলা</button><button aria-pressed={language==='en'} onClick={()=>onLanguage('en')}>English</button></div></div><div className={s.preferenceRow}><span><ShieldCheck size={19}/><strong>{t('ডার্ক ব্র্যান্ড থিম সক্রিয়','Dark brand theme active')}</strong></span></div></section><aside className={s.preferenceNote}><ShieldCheck size={25}/><h2>{t('একটি Master, পৃথক এজেন্সি','One Master, separate agencies')}</h2><p>{t('এজেন্সির পরিচিতি, টিম ও AI-এর সেটিংস নিচের সংশ্লিষ্ট পেজে পরিচালনা করুন।','Manage each agency’s identity, team and AI settings from the relevant pages below.')}</p><span><Check size={14}/>{t('মালিকের ওয়ার্কস্পেস','Owner workspace')}</span></aside></div>
   {catalog(['setup','people'],['এজেন্সির সেটিংস','Agency settings'])}
  </>}
  {view==='menus'&&<>
   <div className={s.toolbar}><div className={s.chips} role="group" aria-label={t('মডিউলের বিভাগ','Module category')}>{Object.entries(groupLabels).map(([key,value])=><button key={key} aria-pressed={group===key} onClick={()=>setGroup(key as typeof group)}>{label(value)}</button>)}</div><span className={s.note}>{n(allGroups.length)} {t('ধরনের মডিউল','module types')}</span></div>{catalog(group==='all'?Object.keys(groupIcons):[group],['মডিউল লাইব্রেরি','Module library'])}
  </>}
 </div>;
}
