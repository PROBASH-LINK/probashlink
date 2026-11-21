'use client';

import {Activity,ArrowUpRight,ChartNoAxesCombined,CheckCheck,Database,FileStack,HardDrive,Network,RefreshCw} from 'lucide-react';
import CompanyLogoMark from '@/components/branding/CompanyLogoMark';
import type {CompanyId} from '@/lib/companies/catalog';
import {controlLinks,type CompanyScope,type Language} from '@/lib/master-dashboard/control-center';
import type {MasterSnapshot} from '@/lib/master-dashboard/model';
import {sectionSummary} from '@/lib/master-dashboard/section-model';
import {useAgencyCommunicationObservation} from './AgencyCommunicationObservation';
import {PremiumDonut,PremiumKpis,PremiumPanel,PremiumTabs,type DatabaseTab} from './AgencyPremiumPanels';
import shared from './agency-dashboard.module.css';
import s from './agency-record-widgets.module.css';

const metrics=[
  ['leads','লিড রেকর্ড','Lead records'],['passports','পাসপোর্ট','Passports'],['staff','টিমের সদস্য','Team members'],
  ['followupsOverdue','বকেয়া ফলো-আপ','Overdue follow-ups'],['conversations','কথোপকথন','Conversations'],
] as const;

type Props={
  scope:CompanyScope;names:Record<CompanyId,string>;snapshot:MasterSnapshot|null;language:Language;preview:boolean;
  loading:boolean;stale:boolean;onRefresh:()=>void;tab:DatabaseTab;onTab:(tab:DatabaseTab)=>void;
};
export default function AgencyDatabaseWidget({scope,names,snapshot,language,preview,loading,stale,onRefresh,tab,onTab}:Props) {
  const t=(bn:string,en:string)=>language==='bn'?bn:en;
  const locale=language==='bn'?'bn-BD':'en-GB';
  const fmt=new Intl.NumberFormat(locale);
  const time=new Intl.DateTimeFormat(locale,{dateStyle:'short',timeStyle:'short',timeZone:'Asia/Dhaka'});
  const when=(value?:string)=>value&&Number.isFinite(Date.parse(value))?time.format(new Date(value)):null;
  const count=(n?:number|null)=>n==null?'—':fmt.format(n);
  const sharedReport=useAgencyCommunicationObservation();
  const report=!preview&&sharedReport?.scope===scope?sharedReport:null;
  const summary=sectionSummary(snapshot,scope);
  const ids=(Object.keys(names) as CompanyId[]).filter(id=>scope==='all'||id===scope);
  const rows=ids.map(id=>({
    id,name:names[id],record:snapshot?.companies.find(row=>row.id===id),routing:report?.agencies.get(id),
    reportsHref:controlLinks(id).find(link=>link.id==='reports')?.href,
  }));
  const verified=rows.filter(row=>row.routing?.verified===true).length;
  const unverified=rows.filter(row=>row.routing?.verified===false).length;
  const known=verified+unverified;
  const unknown=rows.length-known;
  const unknownLabel=t('তথ্য নেই','Unavailable');
  const percentage=(n:number,d:number)=>d?new Intl.NumberFormat(locale,{style:'percent',maximumFractionDigits:0}).format(n/d):'—';
  const checkedAt=when(scope==='all'?snapshot?.checkedAt:rows[0]?.record?.checkedAt);
  const segments=known?[
    {label:t('যাচাইকৃত','Verified'),value:verified,color:'var(--agency-green)'},
    {label:t('যাচাই হয়নি','Unverified'),value:unverified,color:'var(--agency-warning)'},
    {label:unknownLabel,value:unknown,color:'var(--agency-line)'},
  ].filter(seg=>seg.value>0):[];
  const tabs=[
    {id:'mappings',label:t('এজেন্সি ম্যাপিং','Agency Mapping'),icon:Network},
    {id:'totals',label:t('রেকর্ডের সারাংশ','Record summary'),icon:FileStack},
    {id:'health',label:t('সংযোগের অবস্থা','Connection health'),icon:Activity},
    {id:'backup',label:t('ব্যাকআপ ও পুনরুদ্ধার','Backup & recovery'),icon:HardDrive},
  ] as const;
  const routingStatus=(verified?:boolean|null)=>verified===true?t('যাচাইকৃত','Verified'):
    verified===false?t('যাচাই হয়নি','Unverified'):unknownLabel;
  const recordStatus=(reason?:string)=>reason==='access'||reason==='session'?t('অনুমতি অনুপলব্ধ','Access unavailable'):
    reason==='configuration'?t('কনফিগার করা নেই','Not configured'):unknownLabel;
  const matched=rows.filter(row=>row.routing!=null).length;
  const mapped=matched===rows.length&&matched>0?count(matched):matched?count(matched)+'/'+count(rows.length):'—';
  const statusNote=preview?t('নমুনা রেকর্ড','Sample records'):
    loading?t('রেকর্ড হালনাগাদ হচ্ছে…','Refreshing records…'):
    stale?t('হালনাগাদ ব্যর্থ। সর্বশেষ প্রাপ্ত রেকর্ড দেখানো হচ্ছে।','Refresh failed. Showing the last available records.'):null;

  return <div className={s.widget}>
    <PremiumKpis items={[
      {label:t('রেকর্ডের হিসাব','Record totals'),value:count(summary.total?.leads),icon:Database,hint:t('প্রাপ্ত রিপোর্টের লিড','Leads in available reports'),onClick:()=>onTab('totals')},
      {label:t('এজেন্সি ম্যাপিং','Agency mappings'),value:mapped,icon:Network,hint:t('রাউটিং রেজিস্ট্রিতে মিলেছে','Matched to routing registry'),onClick:()=>onTab('mappings')},
      {label:t('সংযোগের অবস্থা','Connection health'),value:known?count(verified)+'/'+count(known):'—',icon:CheckCheck,hint:t('যাচাইকৃত / রিপোর্টকৃত রাউটিং সংযোগ','Verified / reported connections'),onClick:()=>onTab('health')},
      {label:t('ব্যাকআপের অবস্থা','Backup status'),value:unknownLabel,icon:HardDrive,hint:t('রিকভারি পয়েন্ট অপ্রকাশিত','Recovery point unreported'),onClick:()=>onTab('backup')},
    ]}/>
    {statusNote&&<p role="status" className={s.muted}>{statusNote}</p>}
    <div className={s.analytics}>
      <PremiumPanel title={t('রাউটিং সংযোগের অবস্থা','Routing connection health')} icon={Network}>
        <PremiumDonut segments={segments} value={known===rows.length&&known>0?percentage(verified,known):'—'}
          caption={t('যাচাইকৃত','Verified')} emptyLabel={t('রাউটিং যাচাই পাওয়া যায়নি','Routing verification unavailable')}
          legend={<ul className={s.legend}>{rows.map(({id,name,routing})=><li key={id}>
            <i aria-hidden="true" style={{backgroundColor:routing?.verified===true?'var(--agency-green)':routing?.verified===false?'var(--agency-warning)':'var(--agency-line)'}}/>
            <span>{name}</span><strong>{routingStatus(routing?.verified)}</strong>
          </li>)}</ul>}/>
      </PremiumPanel>
      <PremiumPanel title={t('রেকর্ডের প্রবণতা','Record Trend')} icon={ChartNoAxesCombined}>
        <div className={s.emptyChart}><ChartNoAxesCombined size={28} aria-hidden="true"/>
          <strong>{t('ইতিহাস পাওয়া যায়নি','History unavailable')}</strong>
          <span>{t('রিপোর্টে শুধু সর্বশেষ পরীক্ষার তথ্য আছে।','The report provides the latest check only.')}</span>
          {checkedAt&&<small>{t('সর্বশেষ পরীক্ষা','Last checked')} · {checkedAt} ({t('ঢাকা','Dhaka')})</small>}
        </div>
      </PremiumPanel>
    </div>
    <PremiumTabs tabs={tabs} value={tab} onChange={onTab} label={t('ডেটাবেসের বিবরণ','Database details')} idPrefix="agency-db"/>
    <section id={'agency-db-panel-'+tab} role="tabpanel" aria-labelledby={'agency-db-tab-'+tab} tabIndex={0} className={s.section}>
      {tab==='mappings'&&<>
        <h4>{t('এজেন্সি ডেটাবেস ম্যাপিং','Agency database mapping')}</h4>
        <div className={s.scroll}><table className={s.table+' '+s.mapping}><thead><tr>
          {[t('এজেন্সি','Agency'),t('ডেটার উৎস','Data source'),t('লিড রেকর্ড','Lead records'),t('ম্যাপিং','Mapping'),
            t('রাউটিং সংযোগ','Routing connection'),t('শেষ সিঙ্ক','Last sync'),t('রিপোর্ট','Report')].map(title=><th scope="col" key={title}>{title}</th>)}</tr></thead>
          <tbody>{rows.map(({id,name,record,routing,reportsHref})=>{
            const read=record?.status==='available'&&record.metrics;
            const source=preview?t('নমুনা','Sample'):record?.source==='central-company-gateway'?t('কেন্দ্রীয় এজেন্সি গেটওয়ে','Central agency gateway'):
              read?t('এজেন্সি রিপোর্ট','Agency report'):unknownLabel;
            return <tr key={id}><th scope="row"><span className={s.identity}><span className={s.avatar}><CompanyLogoMark company={id}/></span>{name}</span></th>
              <td>{source}</td><td>{count(read?read.leads:null)}</td><td>{routing?t('মিলেছে','Mapped'):unknownLabel}
                {routing?.roster!=null&&<small>{t('স্টাফ','Staff')} · {count(routing.roster)}</small>}</td>
              <td><span className={s.badge} data-tone={routing?.verified===true?'green':routing?.verified===false?'amber':'neutral'}>{routingStatus(routing?.verified)}</span></td>
              <td>—{record?.checkedAt&&<small>{t('যাচাই · ঢাকা','Checked · Dhaka')} · {when(record.checkedAt)}</small>}</td><td>{!preview&&reportsHref?<a className={s.tableAction} href={reportsHref}
                aria-label={name+' · '+t('রিপোর্ট খুলুন','Open report')}><ArrowUpRight size={15} aria-hidden="true"/></a>:'—'}</td>
            </tr>;
          })}</tbody></table></div>
        <p className={s.muted}>{t('স্টাফ ম্যাপিং কেন্দ্রীয় রাউটিং রোস্টার থেকে। রিপোর্ট পরীক্ষার সময় পাওয়া যায়, সিঙ্কের সময় পাওয়া যায় না।',
          'Staff mappings come from the central routing roster. Last check records the report attempt. Sync timestamps are unavailable.')}</p>
      </>}
      {tab==='totals'&&<>
        <h4>{t('এজেন্সি অনুযায়ী রেকর্ড','Records by agency')}</h4>
        <div className={s.scroll}><table className={s.table}><thead><tr><th scope="col">{t('এজেন্সি','Agency')}</th>
          {metrics.map(([id,bn,en])=><th scope="col" key={id}>{t(bn,en)}</th>)}</tr></thead><tbody>
          {rows.map(({id,name,record})=><tr key={id}><th scope="row">{name}</th>{metrics.map(([key])=><td key={key}>{count(record?.status==='available'?record.metrics?.[key]:null)}</td>)}</tr>)}
          </tbody><tfoot><tr><th scope="row">{t('প্রাপ্ত মোট','Reported total')}</th>{metrics.map(([key])=><td key={key}>{count(summary.total?.[key])}</td>)}</tr></tfoot></table></div>
        <p className={s.muted}>{t('প্রাপ্ত এজেন্সি রিপোর্ট','Reporting agencies')} · {count(summary.available)} / {count(summary.expected)}. {t('একই ব্যক্তি একাধিক এজেন্সির টিমে থাকতে পারেন।','Team totals can include the same person in multiple agencies.')}</p>
      </>}
      {tab==='health'&&<>
        <h4>{t('সংযোগ ও ডেটা প্রাপ্যতা','Connection and data availability')}</h4>
        <p className={s.muted}>{t('কেন্দ্রীয় রাউটিং রিপোর্ট','Central routing report')} · {report?when(report.at)+' ('+t('ঢাকা','Dhaka')+')':unknownLabel}</p>
        <div className={s.scroll}><table className={s.table}><thead><tr><th>{t('এজেন্সি','Agency')}</th><th>{t('রেকর্ড পড়া','Record read')}</th>
          <th>{t('রাউটিং যাচাই','Routing verification')}</th></tr></thead><tbody>
          {rows.map(({id,name,record,routing})=><tr key={id}><th scope="row">{name}</th><td>{preview?t('নমুনা','Sample'):
            record?.status==='available'&&record.metrics?t('রেকর্ড পড়া গেছে','Records read'):recordStatus(record?.reason)}</td><td>{routingStatus(routing?.verified)}</td></tr>)}
        </tbody></table></div>
      </>}
      {tab==='backup'&&<>
        <h4>{t('ব্যাকআপ ও পুনরুদ্ধার','Backup and recovery')}</h4>
        <p className={s.muted}>{t('এই রিপোর্টে যাচাইকৃত ব্যাকআপের সময় বা রিকভারি পয়েন্ট প্রকাশিত হয় না।','The report does not publish a verified backup time or recovery point.')}</p>
      </>}
      {!preview&&(tab==='health'||tab==='totals')&&<div className={s.controls}><button type="button" className={shared.secondary} disabled={loading}
        onClick={onRefresh}><RefreshCw size={14} aria-hidden="true"/>{t('রেকর্ড হালনাগাদ','Refresh records')}</button></div>}
    </section>
  </div>;
}
