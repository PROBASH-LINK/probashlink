'use client';

import {useState,type ReactNode} from 'react';
import {
  ArrowDown,ArrowRight,ArrowUpRight,Building2,Clock3,FileText,Fingerprint,Inbox,MessagesSquare,UserCheck,Users,
} from 'lucide-react';
import CompanyLogoMark from '@/components/branding/CompanyLogoMark';
import {companies,type CompanyId} from '@/lib/master-dashboard/companies';
import {inboxHref,type CompanyScope,type Language} from '@/lib/master-dashboard/control-center';
import type {MasterSnapshot} from '@/lib/master-dashboard/model';
import {sectionCompanies,sectionSummary,type SectionCompany} from '@/lib/master-dashboard/section-model';
import AgencyAccordion,{AgencyLanguage} from './AgencyAccordion';
import {AgencyIntakeSwitch,useAgencyIntake} from './AgencyIntake';
import AgencyCommunicationKpis from './AgencyCommunicationKpis';
import AgencyManagement from './AgencyManagement';
import {managementSummaries} from './agency-management-summaries';
import AgencyAccessWidget from './AgencyAccessWidget';
import AgencyDatabaseWidget from './AgencyDatabaseWidget';
import {AgencyCommunicationContext,type CommunicationObservation} from './AgencyCommunicationObservation';
import s from './agency-dashboard.module.css';

const directory = {
  alislah:'AL ISLAH INTERNATIONAL',
  thawabet:'THAWABET RECRUITING AGENCY',
  mahmuda:'MAHMUDA GLOBAL',
  ayman:'FLY AYMAN',
  srp:'SRP INTERNATIONAL',
} satisfies Record<CompanyId,string>;
const agencyOrder = Object.keys(directory) as CompanyId[];

const steps = [
  {icon:MessagesSquare,title:['অনুসন্ধান','Inquiry'],description:['ওয়েবসাইট, WhatsApp বা Facebook থেকে অনুসন্ধান আসে।','Receive inquiries from the website, WhatsApp or Facebook.']},
  {icon:Building2,title:['এজেন্সি নির্বাচন','Agency match'],description:['গ্রাহকের পছন্দ অনুযায়ী অথবা এজেন্সিগুলোর মধ্যে পালাক্রমে।','Use the customer’s preference or rotate across agencies.']},
  {icon:Users,title:['স্টাফ বরাদ্দ','Staff assign'],description:['নির্বাচিত এজেন্সির যোগ্য স্টাফকে দায়িত্ব দেওয়া হয়।','Assign eligible staff within the selected agency.']},
  {icon:Fingerprint,title:['মালিকানা','Ownership'],description:['একটি লিড, একটি এজেন্সি, একজন দায়িত্বপ্রাপ্ত স্টাফ।','One lead, one agency, one staff owner.']},
  {icon:Clock3,title:['ফলো-আপ','Follow-up'],description:['গ্রাহকের সঙ্গে যোগাযোগ, ফলো-আপ ও সাড়ার সময়সীমা।','Manage customer replies, follow-ups and SLA.']},
] as const;

type Props = {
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
};

function AgencyMark({id}:{id:CompanyId}) {
  return <span className={s.logo} aria-hidden="true"><CompanyLogoMark company={id}/></span>;
}

function agencyLink(row:SectionCompany,id:string) {
  return row.links.find(link=>link.id===id)?.href;
}

export default function AgenciesDashboard({
  snapshot,scope,query,language,loading,error,onScope,onRefresh,onClearSearch,registry,agencyIntake,routing,hasCentralRouting,preview,
}:Props) {
  const [observation,setObservation]=useState<CommunicationObservation|null>(null);
  const liveObservation=!preview && hasCentralRouting && observation?.scope===scope?observation:null;
  const t = (bn:string,en:string) => language==='bn' ? bn : en;
  const label = (pair:readonly [string,string]) => t(...pair);
  const number = new Intl.NumberFormat(language==='bn'?'bn-BD':'en-GB');
  const count = (value:number|null|undefined) => value==null ? '—' : number.format(value);
  // Match both the existing search terms and the longer names shown on these cards.
  const matchingNames = new Set(agencyOrder.filter(id=>directory[id].toLowerCase().includes(query.trim().toLowerCase())));
  const matchingRows = new Set(sectionCompanies(snapshot,scope,query).map(row=>row.id));
  const rows = sectionCompanies(snapshot,scope)
    .filter(row=>matchingNames.has(row.id)||matchingRows.has(row.id))
    .sort((a,b)=>agencyOrder.indexOf(a.id)-agencyOrder.indexOf(b.id));
  const summary = sectionSummary(snapshot,scope);
  const intake = useAgencyIntake(Boolean(agencyIntake));
  const additional = intake.agencies.filter(agency=>!Object.hasOwn(directory,agency.id));
  const queryText = query.trim().toLowerCase();
  const otherRows = scope==='all' ? additional.filter(agency=>
    [agency.id,agency.name].some(name=>name?.toLowerCase().includes(queryText))) : [];
  const directoryCount = agencyOrder.length+additional.length;
  const intakeSwitch = (id:string,name:string) => agencyIntake && <AgencyIntakeSwitch
    agency={id} name={name} intake={intake} canEdit={agencyIntake==='write'} language={language}/>;

  return <AgencyLanguage.Provider value={language}>
    <div className={s.dashboard}>
      <AgencyCommunicationKpis scope={scope} enabled={Boolean(hasCentralRouting)&&!preview} language={language} onObservation={setObservation}/>
      {preview&&<p className={s.previewNote}>{t('লোকাল ডিজাইন প্রিভিউ · নমুনা তথ্য','Local design preview · Sample data')}</p>}
      {(loading||error||!summary.complete)&&<div className={s.dataState} role="status">
        <span><i/>{loading?t('এজেন্সির তথ্য আসছে…','Loading agency records…'):snapshot
          ? `${count(summary.available)}/${count(summary.expected)} ${t('এজেন্সির তথ্য পাওয়া গেছে','agencies available')}`
          : t('এজেন্সির তথ্য পাওয়া যাচ্ছে না','Agency records are unavailable')}
          {snapshot&&!summary.complete&&` · ${t('আংশিক হিসাব','Partial totals')}`}
          {error&&snapshot&&` · ${t('সর্বশেষ সফল আপডেট','Last successful update')}`}</span>
        {!loading&&<button type="button" onClick={onRefresh}>{t('আবার চেষ্টা','Retry')}</button>}
      </div>}
      <section className={s.agencyGrid} aria-label={t(`এজেন্সি (${count(directoryCount)})`,`Agencies (${directoryCount})`)}>
        {rows.map(row=><article key={row.id} className={s.card}>
          <div className={s.agencyHeader}>
            <AgencyMark id={row.id}/>
            <button type="button" className={s.scopeButton} onClick={()=>onScope(row.id)}
              title={t('এজেন্সি বেছে নিন','Select agency')} aria-label={`${t('এজেন্সি বেছে নিন','Select agency')}: ${directory[row.id]}`}>
              <ArrowUpRight size={16} aria-hidden="true"/>
            </button>
          </div>
          <div className={s.agencyIdentity}>
            <h3>{directory[row.id]}</h3>
            <span className={s.status} data-available={Boolean(row.metrics)}><i/>
              {companies[row.id].license&&`${companies[row.id].license} · `}
              {row.metrics?t('তথ্য পাওয়া গেছে','Available'):loading?t('আসছে…','Loading…'):t('তথ্য অনুপলব্ধ','Unavailable')}
            </span>
          </div>
          <dl className={s.cardMetrics}>
            {([
              ['passports',['পাসপোর্ট','Passports']],['leads',['লিড','Leads']],['staff',['সদস্য','Team']],
            ] as const).map(([key,copy])=><div key={key}><dt>{label(copy)}</dt><dd>{count(row.metrics?.[key])}</dd></div>)}
          </dl>
          {intakeSwitch(row.id,directory[row.id])}
          <div className={s.actions}>
            <a className={s.primary} href={agencyLink(row,'workspace')}><Building2 size={14} aria-hidden="true"/>{t('ওয়ার্কস্পেস','Workspace')}</a>
            <a className={s.secondary} href={agencyLink(row,'reports')}><FileText size={14} aria-hidden="true"/>{t('রিপোর্ট','Reports')}</a>
          </div>
        </article>)}
        {otherRows.map(agency=><article className={s.card} key={agency.id}>
          <div className={s.agencyIdentity}>
            <h3>{agency.name||agency.id}</h3>
            {typeof agency.published==='boolean'&&<span className={s.status}>
              {agency.published?t('প্রকাশিত','Published'):t('অপ্রকাশিত','Unpublished')}
            </span>}
          </div>
          {intakeSwitch(agency.id,agency.name||agency.id)}
        </article>)}
      </section>
      {!rows.length&&!otherRows.length&&<div className={s.dataState}><span>{t('মিলে যাওয়া এজেন্সি পাওয়া যায়নি।','No matching agencies.')}</span>
        <button type="button" onClick={onClearSearch}>{t('সার্চ মুছুন','Clear search')}</button></div>}

      <ol className={s.workflow} aria-label={t('লিডের ধাপ','Lead workflow')}>
        {steps.map(({icon:Icon,title,description},index)=><li key={title[1]} className={s.step}>
          <div className={s.stepHead}><span className={s.tintIcon}><Icon size={19} aria-hidden="true"/></span>
            <span className={s.stepCount}>{count(index+1)}</span></div>
          <h3>{label(title)}</h3><p>{label(description)}</p>
          {index<steps.length-1&&<span className={s.connector} aria-hidden="true"><ArrowRight size={14}/><ArrowDown size={14}/></span>}
        </li>)}
      </ol>

      <nav id="agency-inbox-directory" className={s.agencyGrid} tabIndex={-1} aria-label={t('এজেন্সির ইনবক্স','Agency inboxes')}>
        {rows.map(row=><article className={s.inboxCard} key={row.id}>
          <AgencyMark id={row.id}/><h3>{directory[row.id]}</h3>
          <a className={s.primary} href={inboxHref(row.id)}>
            <Inbox size={15} aria-hidden="true"/>{t('ইনবক্স খুলুন','Open inbox')}<ArrowUpRight size={14} aria-hidden="true"/>
          </a>
        </article>)}
      </nav>

      <AgencyCommunicationContext.Provider value={liveObservation}>
      <AgencyManagement central={Boolean(hasCentralRouting)} routing={routing}
        summaries={reportScope=>managementSummaries({workspace:scope,reportScope,language,
          snapshot:preview||loading||error?null:snapshot,observation:liveObservation,
          registry:!preview&&intake.status==='ready'?intake.agencies:null})}
        agencyDirectory={agencyIntake?{agencies:intake.agencies,status:intake.status,refresh:intake.refresh}:undefined}
        access={(action,onAction)=><AgencyAccessWidget key={scope} scope={scope} language={language} names={directory} enabled={!preview} action={action} onAction={onAction}/>}
        database={(tab,onTab)=><AgencyDatabaseWidget scope={scope} language={language} names={directory} snapshot={snapshot}
          loading={loading} stale={Boolean(error)} onRefresh={onRefresh} preview={Boolean(preview)} tab={tab} onTab={onTab}/>}
        advanced={<>{registry}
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
      </AgencyCommunicationContext.Provider>
    </div>
  </AgencyLanguage.Provider>;
}
