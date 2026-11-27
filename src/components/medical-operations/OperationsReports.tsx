import Link from 'next/link';
import {fromMinorUnits} from '@/lib/finance/money';
import type {OperationsMetric,OperationsReport} from '@/lib/medical/operations-report-types';
import b from '@/components/central-dashboard/central-dashboard.module.css';
import d from '@/components/medical-ui/dashboard.module.css';
import s from './operations.module.css';
import {useMedicalPreferences} from '@/components/medical-ui/MedicalPreferences';
import {medicalText,type MedicalLanguage} from '@/lib/medical/ui-preferences';
import {reportText} from './report-text';

export type OperationsReportProjection=Omit<OperationsReport,'signals'>;

const locale=(lang:MedicalLanguage)=>lang==='bn'?'bn-BD':'en-GB';
const numberFormats={
  bn:new Intl.NumberFormat(locale('bn'),{maximumFractionDigits:2}),
  en:new Intl.NumberFormat(locale('en'),{maximumFractionDigits:2}),
};
const currencyFormats={
  bn:new Intl.NumberFormat(locale('bn'),{style:'currency',currency:'BDT',maximumFractionDigits:2}),
  en:new Intl.NumberFormat(locale('en'),{style:'currency',currency:'BDT',maximumFractionDigits:2}),
};
export const dateLabel=(value:string|null,lang:MedicalLanguage)=>value?new Date(value).toLocaleString(locale(lang),{timeZone:'Asia/Dhaka'}):medicalText(lang)('No evidence','প্রমাণ নেই');
const number=(value:number|null,lang:MedicalLanguage)=>value===null?medicalText(lang)('No evidence','প্রমাণ নেই'):numberFormats[lang].format(value);
function amount(item:OperationsMetric,lang:MedicalLanguage){
  const bn=numberFormats[lang],bdt=currencyFormats[lang];
  if(item.value===null)return medicalText(lang)('No evidence','প্রমাণ নেই');
  if(item.unit==='ratio')return bn.format(item.value*100)+'%';
  if(item.unit==='bdt_minor')return bdt.format(Number(fromMinorUnits(BigInt(item.value))));
  return bn.format(item.value)+(item.unit==='minutes'?medicalText(lang)(' min',' মিনিট'):'');
}
export function Metrics({items}:{items:readonly OperationsMetric[]}){
  const {t,lang}=useMedicalPreferences();
  return <dl className={b.metrics+' '+d.grid}>
    {items.map(item=><div key={item.key} data-medical-tone={item.value===null?'neutral':item.unit==='ratio'?'info':'success'}><dt>{reportText(item.label,lang)}</dt>
      <dd><strong>{amount(item,lang)}</strong></dd>
      {item.unit==='ratio'&&item.value!==null&&item.value>=0&&item.value<=1&&item.denominator!==null&&
        <dd className={d.ratio}><meter min={0} max={1} value={item.value} aria-label={reportText(item.label,lang)}/></dd>}
      <dd className={b.metricSource}>
        <Link href={item.drilldown} prefetch={false}>{t('Source and related records','উৎস ও সংশ্লিষ্ট রেকর্ড')}</Link>
        <details>
          <summary>{t('Basis of calculation','হিসাবের ভিত্তি')}</summary><p>{reportText(item.definition,lang)}</p><p>{reportText(item.source,lang)} · {reportText(item.period,lang)}</p>
          {item.denominator!==null&&<p>{t('Count ','গণনা ')}{number(item.numerator,lang)} / {number(item.denominator,lang)}</p>}
        </details>
      </dd>
    </div>)}
  </dl>;
}
export function Reports({report,view}:{report:OperationsReportProjection;view:'executive'|'today'|'orders'|'finance'|'marketing'}){
  const {t,lang}=useMedicalPreferences();
  const executive=view==='executive',today=view==='today',financial=executive||view==='finance',marketing=executive||view==='marketing';
  return <>
    <p className={b.notice}>{t('Local evidence · ','লোকাল প্রমাণ · ')}{reportText(report.period,lang)} · {dateLabel(report.asOf,lang)}</p>
    {(executive||today||view==='orders')&&<section className={s.group}><h3>{t('Orders and operations','অর্ডার ও কার্যক্রম')}</h3>
      <Metrics items={today?report.metrics.slice(0,8):report.metrics}/>
      {executive&&<p className={s.target}>{t('Planning target · routine automation ','পরিকল্পনার লক্ষ্য · রুটিন অটোমেশন ')}{numberFormats[lang].format(report.targets.routineAutomation*100)}{t('% · customer satisfaction ','% · গ্রাহক সন্তুষ্টি ')}{numberFormats[lang].format(report.targets.customerSatisfaction*100)}%</p>}
    </section>}
    {financial&&<section className={s.group}><h3>{t('Medical finance review','মেডিকেল অর্থ পর্যালোচনা')}</h3>
      <Metrics items={report.finance}/>
      <p>{t('Collections, outstanding balances and recorded expenses are separate. To post accounts, use the existing approved Finance work.','আদায়, বকেয়া ও লিপিবদ্ধ ব্যয় পৃথক। হিসাব পোস্ট করতে বিদ্যমান অনুমোদিত Finance কাজ ব্যবহার করুন।')}</p>
    </section>}
    {marketing&&<section className={s.group}><h3>{t('Marketing and achievements','মার্কেটিং ও অর্জন')}</h3><Metrics items={report.marketing}/></section>}
  </>;
}
export function Partners({report}:{report:OperationsReportProjection}){
  const {t,lang}=useMedicalPreferences();
  const listed=report.geography.filter(row=>row.orders>0||row.availableSlots!==null||row.coverageGaps>0);
  return <>
    <section className={s.group}><h3>{t('Partners verified in scope','পরিসর যাচাই করা পার্টনার')}</h3>
      {!report.partners.length&&<p className={b.notice}>{t('There is no evidence of verified partners in this scope.','এই পরিসরে যাচাইকৃত পার্টনারের প্রমাণ নেই।')}</p>}
      <ul className={b.records}>{report.partners.map(row=><li className={d.record} key={row.ref}>
        <strong>{row.ref}</strong>
        <p>{row.district??t('No district evidence','জেলার প্রমাণ নেই')} · {row.available?t('Available','উপলভ্য'):t('Currently unavailable','বর্তমানে উপলভ্য নয়')}{t(' · Capacity ',' · সক্ষমতা ')}{number(row.capacity,lang)}</p>
        <p>{t('Assigned ','বরাদ্দ ')}{number(row.assigned,lang)}{t(' · Confirmed ',' · নিশ্চিত ')}{number(row.confirmed,lang)}{t(' · Completed documents ',' · সম্পন্ন নথি ')}{number(row.completed,lang)}{t(' · Rejected documents ',' · প্রত্যাখ্যাত নথি ')}{number(row.rejectedDocuments,lang)}</p>
        <small>{t('Deadlines met ','সময়সীমা মানা ')}{row.deadlineObserved>0?`${number(row.deadlineMet,lang)} / ${number(row.deadlineObserved,lang)}`:t('No evidence','প্রমাণ নেই')}{t(' · Complaints ',' · অভিযোগ ')}{number(row.complaints,lang)}</small>
        {row.payableRefs.length>0&&<small>{t('Payable references ','প্রাপ্য রেফারেন্স ')}{row.payableRefs.join(' · ')}</small>}
      </li>)}</ul>
    </section>
    <section className={s.group}><h3>{t('District coverage','জেলার কভারেজ')}</h3>
      {!listed.length&&<p className={b.notice}>{t('There is no confirmed sample evidence sufficient to calculate coverage.','কভারেজ গণনার মতো নিশ্চিত নমুনা প্রমাণ নেই।')}</p>}
      <ul className={b.records}>{listed.map(row=><li className={d.record} key={row.district}><strong>{lang==='bn'?row.districtBn:row.district}</strong>
        <p>{t('Orders ','অর্ডার ')}{number(row.orders,lang)}{t(' · Open slots ',' · খালি স্লট ')}{number(row.availableSlots,lang)}{t(' · Coverage gaps ',' · কভারেজ ঘাটতি ')}{number(row.coverageGaps,lang)}{t(' · Assignment failures ',' · বরাদ্দ ব্যর্থতা ')}{number(row.repeatedFailures,lang)}</p>
      </li>)}</ul>
      <Link href="/marketing-dashboard/medical/geography" prefetch={false}>{t('Recruitment recommendations and 64-district data','নিয়োগের সুপারিশ ও ৬৪ জেলার তথ্য')}</Link>
    </section>
  </>;
}
export function SourceAutomation({report}:{report:OperationsReportProjection}){
  const {t,lang}=useMedicalPreferences();
  return <section className={s.group}><h3>{t('Existing source automation','বিদ্যমান উৎসের অটোমেশন')}</h3>
    <ul className={b.records}>{report.automation.map(item=><li className={d.record} key={item.key}>
      <strong>{reportText(item.label,lang)}</strong><p>{item.state==='observed'?t('Event observed','ঘটনা পাওয়া গেছে'):t('No event evidence','ঘটনার প্রমাণ নেই')}{t(' · Pending ',' · অপেক্ষমাণ ')}{number(item.pending,lang)}
        {' · '}{t('Retries ','পুনঃচেষ্টা ')}{number(item.retrying,lang)}{t(' · Failed ',' · ব্যর্থ ')}{number(item.failed,lang)}</p>
      <small>{t('Last success ','শেষ সফল ')}{dateLabel(item.lastSuccess,lang)}{t(' · Last failure ',' · শেষ ব্যর্থতা ')}{dateLabel(item.lastFailure,lang)}</small>
      {item.auditRef&&<small>{t('Audit ','অডিট ')}{item.auditRef}</small>}<Link href={item.drilldown} prefetch={false}>{t('View source','উৎস দেখুন')}</Link>
    </li>)}</ul>
  </section>;
}
