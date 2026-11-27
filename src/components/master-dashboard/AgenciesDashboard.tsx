'use client';

import {useState,type ReactNode} from 'react';
import {
  ArrowRight,ArrowUpRight,Building2,FileText,Inbox,UserCheck,Users,
} from 'lucide-react';
import CompanyLogoMark from '@/components/branding/CompanyLogoMark';
import {companies,type CompanyId} from '@/lib/master-dashboard/companies';
import {inboxHref,type CompanyScope,type Language} from '@/lib/master-dashboard/control-center';
import type {MasterSnapshot} from '@/lib/master-dashboard/model';
import {reportStatus,sectionCompanies,sectionCompanyStatus,sectionSummary,type SectionCompany} from '@/lib/master-dashboard/section-model';
import AgencyAccordion,{AgencyLanguage} from './AgencyAccordion';
import {AgencyIntakeSwitch,useAgencyIntake,type Agency} from './AgencyIntake';
import AgencyCommunicationKpis from './AgencyCommunicationKpis';
import AgencyManagement from './AgencyManagement';
import OrganizationLifecycle from './OrganizationLifecycle';
import {managementSummaries} from './agency-management-summaries';
import AgencyAccessWidget from './AgencyAccessWidget';
import AgencyDatabaseWidget from './AgencyDatabaseWidget';
import {AgencyCommunicationContext,type CommunicationObservation} from './AgencyCommunicationObservation';
import type {AccessTab,DatabaseTab} from './AgencyPremiumPanels';
import s from './agency-dashboard.module.css';
import motion from './premium-dashboard-motion.module.css';

const directory = {
  alislah:'AL ISLAH INTERNATIONAL',
  thawabet:'THAWABET RECRUITING AGENCY',
  mahmuda:'MAHMUDA GLOBAL',
  ayman:'FLY AYMAN',
  srp:'SRP INTERNATIONAL',
} satisfies Record<CompanyId,string>;
const agencyOrder = Object.keys(directory) as CompanyId[];

const crmViews=[
  ['inbox','সমন্বিত ইনবক্স','Unified inbox'],['leads','লিড','Leads'],['followups','ফলো-আপ','Follow-ups'],
  ['routing','রাউটিং ও পর্যালোচনা','Routing & review'],['performance','কার্যক্রমের হিসাব','Performance'],
] as const;
type CrmView=typeof crmViews[number][0];

type Props = {
  mode?:'directory'|'crm'|'permissions'|'settings';
  snapshot:MasterSnapshot|null;
  scope:CompanyScope;
  query:string;
  language:Language;
  loading:boolean;
  error:string;
  onScope:(scope:CompanyScope)=>void;
  onRefresh:()=>void;
  onClearSearch:()=>void;
  registry?:ReactNode;
  agencyIntake?:'read'|'write';
  routing?:ReactNode;
  hasCentralRouting?:boolean;
  preview?:boolean;
  previewRegistry?:readonly Agency[];
};

const registryPageSize=12;

function AgencyMark({id}:{id:CompanyId}) {
  return <span className={s.logo} aria-hidden="true"><CompanyLogoMark company={id}/></span>;
}

function agencyLink(row:SectionCompany,id:string) {
  return row.links.find(link=>link.id===id)?.href;
}

export default function AgenciesDashboard({
  mode='directory',snapshot,scope,query,language,loading,error,onScope,onRefresh,onClearSearch,registry,agencyIntake,routing,hasCentralRouting,preview,previewRegistry,
}:Props) {
  const [crmView,setCrmView]=useState<CrmView>('inbox');
  const [observation,setObservation]=useState<CommunicationObservation|null>(null);
  const [approval,setApproval]=useState('all');
  const [page,setPage]=useState({query:'',number:1});
  const [directoryView,setDirectoryView]=useState<'cards'|'table'>('table');
  const [coverage,setCoverage]=useState('all');
  const [profileId,setProfileId]=useState<string|null>(null);
  const [accessTab,setAccessTab]=useState<AccessTab>('users');
  const [databaseTab,setDatabaseTab]=useState<DatabaseTab>('health');
  const liveObservation=!preview && hasCentralRouting && observation?.scope===scope?observation:null;
  const t = (bn:string,en:string) => language==='bn' ? bn : en;
  const label = (pair:readonly [string,string]) => t(...pair);
  const number = new Intl.NumberFormat(language==='bn'?'bn-BD':'en-GB');
  const count = (value:number|null|undefined) => value==null ? '—' : number.format(value);
  const queryText = query.trim().toLowerCase();
  const matchingNames = new Set(agencyOrder.filter(id=>
    [directory[id],id,companies[id].name,companies[id].license,companies[id].domain].some(value=>value?.toLowerCase().includes(queryText))));
  const matchingRows = new Set(sectionCompanies(snapshot,scope,query).map(row=>row.id));
  const rows = sectionCompanies(snapshot,scope)
    .filter(row=>(matchingNames.has(row.id)||(mode!=='directory'&&matchingRows.has(row.id)))&&
      (mode!=='directory'||coverage==='all'||(coverage==='available')===Boolean(row.metrics)))
    .sort((a,b)=>agencyOrder.indexOf(a.id)-agencyOrder.indexOf(b.id));
  const summary = sectionSummary(snapshot,scope);
  const intake = useAgencyIntake(Boolean(agencyIntake)&&(mode==='directory'||mode==='crm'&&Boolean(hasCentralRouting)));
  const registryFixture=preview?previewRegistry:undefined;
  const registryStatus=registryFixture?'ready':intake.status;
  const additional = (registryFixture??intake.agencies).filter(agency=>!Object.hasOwn(directory,agency.id));
  const otherRows = additional.filter(agency=>
    [agency.id,agency.name].some(name=>name?.toLowerCase().includes(queryText)) &&
    (approval==='all' || approval===String(agency.approved)));
  const pageCount=Math.max(1,Math.ceil(otherRows.length/registryPageSize));
  const currentPage=Math.min(page.query===query?page.number:1,pageCount);
  const profile=otherRows.find(agency=>agency.id===profileId);
  const intakeSwitch = (id:string,name:string) => agencyIntake && <AgencyIntakeSwitch
    agency={id} name={name} intake={intake} canEdit={agencyIntake==='write'} language={language}/>;

  return <AgencyLanguage.Provider value={language}>
    <div className={s.dashboard}>
      {mode==='permissions'&&<AgencyAccessWidget key={scope} scope={scope} language={language} names={directory} enabled={!preview} action={accessTab} onAction={setAccessTab}/>}
      {mode==='settings'&&<AgencyDatabaseWidget scope={scope} language={language} names={directory} snapshot={snapshot}
        loading={loading} stale={Boolean(error)} onRefresh={onRefresh} preview={Boolean(preview)} tab={databaseTab} onTab={setDatabaseTab}/>}

      {preview&&<p className={s.previewNote}>{t('লোকাল ডিজাইন প্রিভিউ · নমুনা তথ্য','Local design preview · Sample data')}</p>}
      {mode==='directory'&&<>
      {(loading||error||!summary.complete)&&<div className={s.dataState} role="status">
        <span><i/>{loading?t('এজেন্সির তথ্য আসছে…','Loading agency records…'):snapshot
          ? `${count(summary.available)}/${count(summary.expected)} ${t('এজেন্সির তথ্য পাওয়া গেছে','agencies available')}`
          : t('এজেন্সির তথ্য এখনো আসেনি','Agency records have not loaded yet')}
          {snapshot&&!summary.complete&&` · ${t('আংশিক হিসাব','Partial totals')}`}
          {error&&snapshot&&` · ${t('সর্বশেষ সফল আপডেট','Last successful update')}`}</span>
        {!loading&&<button type="button" onClick={onRefresh}>{t('আবার চেষ্টা','Retry')}</button>}
      </div>}
      <div className={s.directoryToolbar}>
        <h2>{t('সংযুক্ত প্রতিষ্ঠান','Connected organizations')}</h2>
        {!preview&&<a className={s.secondary} href={'/admin/workspaces?'+new URLSearchParams({lang:language,...(scope==='all'?{}:{agency:scope})})}><Users size={16} aria-hidden="true"/>{t('ভূমিকা অনুযায়ী ওয়ার্কস্পেস','Role workspaces')}</a>}
        <label>{t('রিপোর্টের অবস্থা','Report status')} <select value={coverage} onChange={event=>setCoverage(event.target.value)}>
          <option value="all">{t('সব অবস্থা','All statuses')}</option><option value="available">{t('রিপোর্ট পাওয়া গেছে','Available')}</option><option value="unavailable">{t('রিপোর্ট অনুপলব্ধ','Unavailable')}</option>
        </select></label>
        <div className={s.directoryViews} role="group" aria-label={t('তালিকার ধরন','Directory layout')}>
          <button type="button" aria-pressed={directoryView==='table'} onClick={()=>setDirectoryView('table')}>{t('টেবিল','Table')}</button>
          <button type="button" aria-pressed={directoryView==='cards'} onClick={()=>setDirectoryView('cards')}>{t('কার্ড','Cards')}</button>
        </div>
      </div>
      {directoryView==='table'&&scope==='all'?<div className={s.directoryTable}><table>
        <caption className="sr-only">{t('সংযুক্ত প্রতিষ্ঠান','Connected organizations')}</caption>
        <thead><tr><th scope="col">{t('প্রতিষ্ঠান','Organization')}</th><th scope="col">{t('রিপোর্টের অবস্থা','Report status')}</th><th scope="col">{t('পাসপোর্ট','Passports')}</th><th scope="col">{t('লিড','Leads')}</th></tr></thead>
        <tbody>{rows.map(row=><tr key={row.id}>
          <th scope="row"><button className={s.directoryName} onClick={()=>onScope(row.id)}><AgencyMark id={row.id}/><span>{directory[row.id]}<small>{companies[row.id].license}</small></span><ArrowUpRight size={14} aria-hidden="true"/></button></th>
          <td><span className={s.status} data-available={Boolean(row.metrics)}><i/>{label(reportStatus(row,loading))}</span></td>
          <td>{count(row.metrics?.passports)}</td><td>{count(row.metrics?.leads)}</td>
        </tr>)}</tbody>
      </table></div>:<section className={s.agencyGrid} aria-label={t('সংযুক্ত এজেন্সি','Connected agencies')}>
        {rows.map(row=><article key={row.id} className={`${s.card} ${motion.edge}`}>
          <div className={s.agencyHeader}>
            <AgencyMark id={row.id}/>
            {scope==='all'&&<button type="button" className={s.scopeButton} onClick={()=>onScope(row.id)}
              title={t('এজেন্সি বেছে নিন','Select agency')} aria-label={`${t('এজেন্সি বেছে নিন','Select agency')}: ${directory[row.id]}`}>
              <ArrowUpRight size={16} aria-hidden="true"/>
            </button>}
          </div>
          <div className={s.agencyIdentity}>
            <h3>{directory[row.id]}</h3>
            <span className={s.status} data-available={Boolean(row.metrics)}><i/>
              {companies[row.id].license&&`${companies[row.id].license} · `}
              {label(sectionCompanyStatus(row,loading))}
            </span>
          </div>
          <dl className={s.cardMetrics}>
            {([
              ['passports',['পাসপোর্ট','Passports']],['leads',['লিড','Leads']],['staff',['সদস্য','Team']],
            ] as const).map(([key,copy])=><div key={key}><dt>{label(copy)}</dt><dd>{count(row.metrics?.[key])}</dd></div>)}
          </dl>
          {scope===row.id&&intakeSwitch(row.id,directory[row.id])}
          {scope===row.id&&<div className={s.actions}>
            <a className={s.primary} href={agencyLink(row,'workspace')}><Building2 size={14} aria-hidden="true"/>{t('ওয়ার্কস্পেস','Workspace')}</a>
            <a className={s.secondary} href={agencyLink(row,'reports')}><FileText size={14} aria-hidden="true"/>{t('রিপোর্ট','Reports')}</a>
            <a className={s.secondary} href={agencyLink(row,'staff')}><Users size={14} aria-hidden="true"/>{t('স্টাফ ও প্রবেশাধিকার','Staff access')}</a>
          </div>}
        </article>)}
      </section>}
      {scope==='all'&&(agencyIntake||registry||registryFixture)&&<section className={s.registryReview} aria-labelledby="organization-registry-title">
        <h2 id="organization-registry-title">{t('প্রতিষ্ঠান নিবন্ধন ও পর্যালোচনা','Organization registration and review')}</h2>
        {registry}
        {registryStatus!=='ready'?<div className={s.dataState} role="status">
          <span>{registryStatus==='loading'?t('রেজিস্ট্রি লোড হচ্ছে…','Loading registry…'):t('রেজিস্ট্রি যাচাই করা যায়নি।','Could not verify the registry.')}</span>
          {registryStatus==='unavailable'&&<button type="button" onClick={intake.refresh}>{t('আবার চেষ্টা','Retry')}</button>}
        </div>:<div className={s.dataState}>
          <label>{t('লিড রাউটিং অনুমোদন','Lead routing approval')} <select value={approval} onChange={event=>{
            setApproval(event.target.value);setPage({query,number:1});setProfileId(null);
          }}>
            <option value="all">{t('সব','All')}</option>
            <option value="false">{t('অনুমোদন বাকি','Approval pending')}</option>
            <option value="true">{t('অনুমোদিত','Approved')}</option>
            <option value="null">{t('যাচাই হয়নি','Unconfirmed')}</option>
          </select></label>
          <span role="status">{count(otherRows.length)} / {count(additional.length)} {t('রেজিস্ট্রি রেকর্ড','registry records')}</span>
        </div>}
        {registryStatus==='ready'&&otherRows.length===0&&<p className={s.sectionCopy}>{t('মিলে যাওয়া রেজিস্ট্রি রেকর্ড নেই।','No matching registry records.')}</p>}
        {registryStatus==='ready'&&otherRows.length>0&&<div className={s.directoryTable}><table>
          <caption className="sr-only">{t('প্রতিষ্ঠানের রেজিস্ট্রি','Organization registry')}</caption>
          <thead><tr><th scope="col">{t('প্রতিষ্ঠান','Organization')}</th><th scope="col">{t('লিড রাউটিং','Lead routing')}</th><th scope="col">{t('প্রকাশনা','Publication')}</th></tr></thead>
          <tbody>{otherRows.slice((currentPage-1)*registryPageSize,currentPage*registryPageSize).map(agency=><tr key={agency.id}>
            <th scope="row"><button type="button" className={s.directoryName} aria-expanded={profileId===agency.id} onClick={()=>setProfileId(profileId===agency.id?null:agency.id)}>{agency.name||agency.id}<ArrowUpRight size={14} aria-hidden="true"/></button></th>
            <td>{agency.approved===true?t('অনুমোদিত','Approved'):agency.approved===false?t('অনুমোদন বাকি','Pending'):t('যাচাই হয়নি','Unconfirmed')}</td>
            <td>{agency.published===true?t('প্রকাশিত','Published'):agency.published===false?t('অপ্রকাশিত','Unpublished'):'—'}</td>
          </tr>)}</tbody>
        </table></div>}
        {registryStatus==='ready'&&pageCount>1&&<nav className={s.registryPages} aria-label={t('রেজিস্ট্রি পৃষ্ঠা','Registry pages')}>
          <button className={s.secondary} type="button" disabled={currentPage===1} onClick={()=>{setPage({query,number:currentPage-1});setProfileId(null);}}>{t('আগের পৃষ্ঠা','Previous page')}</button>
          <span role="status">{count(currentPage)} / {count(pageCount)}</span>
          <button className={s.secondary} type="button" disabled={currentPage===pageCount} onClick={()=>{setPage({query,number:currentPage+1});setProfileId(null);}}>{t('পরের পৃষ্ঠা','Next page')}</button>
        </nav>}
        {registryStatus==='ready'&&profile&&<article className={s.card} key={profile.id} aria-label={profile.name||profile.id}>
          <h3>{profile.name||profile.id}</h3><p className={s.sectionCopy}>{profile.id}</p>
          {intakeSwitch(profile.id,profile.name||profile.id)}
          {!preview&&<OrganizationLifecycle agency={profile.id} master writable={Boolean(registry)} language={language}/>}
        </article>}
      </section>}
      {!rows.length&&<div className={s.dataState}><span>{t('মিলে যাওয়া সংযুক্ত এজেন্সি নেই।','No matching connected agencies.')}</span>
        <button type="button" onClick={()=>{setCoverage('all');onClearSearch();}}>{t('ফিল্টার মুছুন','Clear filters')}</button></div>}
      </>}

      {mode==='crm'&&<>
      <nav className={s.crmViews} aria-label={t('লিড ও সিআরএম','Leads & CRM')}>
        {crmViews.map(([id,bn,en])=><button key={id} type="button" aria-pressed={crmView===id} onClick={()=>setCrmView(id)}>{t(bn,en)}</button>)}
      </nav>
      {['inbox','leads','followups'].includes(crmView)&&<div className={s.crmDirectory} id="agency-inbox-directory" tabIndex={-1}>
        {rows.map(row=><article className={s.crmRow} key={row.id}><AgencyMark id={row.id}/><h3>{directory[row.id]}</h3>
          <a className={s.primary} href={inboxHref(row.id,crmView==='leads'?'leads':crmView==='followups'?'followups':undefined)}>
            <Inbox size={15} aria-hidden="true"/>{crmView==='leads'?t('লিড দেখুন','Open leads'):crmView==='followups'?t('ফলো-আপ দেখুন','Open follow-ups'):t('ইনবক্স খুলুন','Open inbox')}<ArrowUpRight size={14} aria-hidden="true"/>
          </a></article>)}
        {!rows.length&&<p role="status">{t('কোনো প্রতিষ্ঠান পাওয়া যায়নি।','No matching organizations.')}</p>}
      </div>}
      <div hidden={crmView!=='performance'}>
        {hasCentralRouting?<AgencyCommunicationKpis scope={scope} enabled={!preview} language={language} onObservation={setObservation}/>:
         <p className={s.dataState}>{t('কেন্দ্রীয় রিপোর্ট সংযোগ সক্রিয় নেই।','Central reporting is disabled in this environment.')}</p>}
      </div>
      <div hidden={crmView!=='routing'}>
      <a className={s.secondary} href="/admin/meta-triage">{t('অমীমাংসিত Meta বার্তা পর্যালোচনা','Review unassigned Meta messages')}<ArrowUpRight size={14}/></a>
      {!hasCentralRouting&&<p className={s.dataState}>{t('কেন্দ্রীয় রাউটিং সক্রিয় নেই।','Central routing is disabled in this environment.')}</p>}
      {hasCentralRouting&&<AgencyCommunicationContext.Provider value={liveObservation}>
      <AgencyManagement central onInbox={()=>setCrmView('inbox')} routing={routing} visibleCards={['channel','sla','topics','logs']}
        summaries={reportScope=>managementSummaries({workspace:scope,reportScope,language,
          snapshot:preview||loading||error?null:snapshot,observation:liveObservation,
          registry:!preview&&intake.status==='ready'?intake.agencies:null})}
        agencyDirectory={agencyIntake?{agencies:intake.agencies,status:intake.status,refresh:intake.refresh}:undefined}
        access={(action,onAction)=><AgencyAccessWidget key={scope} scope={scope} language={language} names={directory} enabled={!preview} action={action} onAction={onAction}/>}
        database={(tab,onTab)=><AgencyDatabaseWidget scope={scope} language={language} names={directory} snapshot={snapshot}
          loading={loading} stale={Boolean(error)} onRefresh={onRefresh} preview={Boolean(preview)} tab={tab} onTab={onTab}/>}
        advanced={<>
          <AgencyAccordion id="agency-customer-consent" icon={UserCheck} label={['গ্রাহকের সম্মতি','Customer consent']}>
            <p className={s.sectionCopy}>{t(
              'গ্রাহকের পছন্দের এজেন্সিতে বরাদ্দ সম্ভব না হলে, অন্য এজেন্সিতে পাঠানোর আগে গ্রাহকের সম্মতি প্রয়োজন।',
              'When the preferred agency cannot take an inquiry, the customer’s consent is required before routing it to another agency.',
            )}</p>
            {hasCentralRouting&&<a className={s.secondary} href="#agency-routing-assignments"
              onClick={()=>{
                let node=document.getElementById('agency-routing-assignments');
                while(node){if(node instanceof HTMLDetailsElement)node.open=true;node=node.parentElement;}
              }}>
              {t('বরাদ্দের রেকর্ড দেখুন','View routing records')}<ArrowRight size={14} aria-hidden="true"/>
            </a>}
          </AgencyAccordion>

        </>}/>
      </AgencyCommunicationContext.Provider>}
      </div></>}
    </div>
  </AgencyLanguage.Provider>;
}
