import Link from 'next/link';
import {fromMinorUnits} from '@/lib/finance/money';
import type {OperationsMetric,OperationsReport} from '@/lib/medical/operations-report-types';
import b from '@/components/central-dashboard/central-dashboard.module.css';
import d from '@/components/medical-ui/dashboard.module.css';
import s from './operations.module.css';

export type OperationsReportProjection=Omit<OperationsReport,'signals'>;

const bn=new Intl.NumberFormat('bn-BD',{maximumFractionDigits:2});
const bdt=new Intl.NumberFormat('bn-BD',{style:'currency',currency:'BDT',maximumFractionDigits:2});
export const dateLabel=(value:string|null)=>value?new Date(value).toLocaleString('bn-BD',{timeZone:'Asia/Dhaka'}):'প্রমাণ নেই';
const number=(value:number|null)=>value===null?'প্রমাণ নেই':bn.format(value);
function amount(item:OperationsMetric){
  if(item.value===null)return 'প্রমাণ নেই';
  if(item.unit==='ratio')return bn.format(item.value*100)+'%';
  if(item.unit==='bdt_minor')return bdt.format(Number(fromMinorUnits(BigInt(item.value))));
  return bn.format(item.value)+(item.unit==='minutes'?' মিনিট':'');
}
export function Metrics({items}:{items:readonly OperationsMetric[]}){
  return <dl className={b.metrics+' '+d.grid}>
    {items.map(item=><div key={item.key} data-medical-tone={item.value===null?'neutral':item.unit==='ratio'?'info':'success'}><dt>{item.label}</dt>
      <dd><strong>{amount(item)}</strong></dd>
      {item.unit==='ratio'&&item.value!==null&&item.value>=0&&item.value<=1&&item.denominator!==null&&
        <dd className={d.ratio}><meter min={0} max={1} value={item.value} aria-label={item.label}/></dd>}
      <dd className={b.metricSource}>
        <Link href={item.drilldown} prefetch={false}>উৎস ও সংশ্লিষ্ট রেকর্ড</Link>
        <details>
          <summary>হিসাবের ভিত্তি</summary><p>{item.definition}</p><p>{item.source} · {item.period}</p>
          {item.denominator!==null&&<p>গণনা {number(item.numerator)} / {number(item.denominator)}</p>}
        </details>
      </dd>
    </div>)}
  </dl>;
}
export function Reports({report,view}:{report:OperationsReportProjection;view:'executive'|'today'|'orders'|'finance'|'marketing'}){
  const executive=view==='executive',today=view==='today',financial=executive||view==='finance',marketing=executive||view==='marketing';
  return <>
    <p className={b.notice}>লোকাল প্রমাণ · {report.period} · {dateLabel(report.asOf)}</p>
    {(executive||today||view==='orders')&&<section className={s.group}><h3>অর্ডার ও কার্যক্রম</h3>
      <Metrics items={today?report.metrics.slice(0,8):report.metrics}/>
      {executive&&<p className={s.target}>পরিকল্পনার লক্ষ্য · রুটিন অটোমেশন {bn.format(report.targets.routineAutomation*100)}% · গ্রাহক সন্তুষ্টি {bn.format(report.targets.customerSatisfaction*100)}%</p>}
    </section>}
    {financial&&<section className={s.group}><h3>মেডিকেল অর্থ পর্যালোচনা</h3>
      <Metrics items={report.finance}/>
      <p>আদায়, বকেয়া ও লিপিবদ্ধ ব্যয় পৃথক। হিসাব পোস্ট করতে বিদ্যমান অনুমোদিত Finance কাজ ব্যবহার করুন।</p>
    </section>}
    {marketing&&<section className={s.group}><h3>মার্কেটিং ও অর্জন</h3><Metrics items={report.marketing}/></section>}
  </>;
}
export function Partners({report}:{report:OperationsReportProjection}){
  const listed=report.geography.filter(row=>row.orders>0||row.availableSlots!==null||row.coverageGaps>0);
  return <>
    <section className={s.group}><h3>পরিসর যাচাই করা পার্টনার</h3>
      {!report.partners.length&&<p className={b.notice}>এই পরিসরে যাচাইকৃত পার্টনারের প্রমাণ নেই।</p>}
      <ul className={b.records}>{report.partners.map(row=><li className={d.record} key={row.ref}>
        <strong>{row.ref}</strong>
        <p>{row.district??'জেলার প্রমাণ নেই'} · {row.available?'উপলভ্য':'বর্তমানে উপলভ্য নয়'} · সক্ষমতা {number(row.capacity)}</p>
        <p>বরাদ্দ {number(row.assigned)} · নিশ্চিত {number(row.confirmed)} · সম্পন্ন নথি {number(row.completed)} · প্রত্যাখ্যাত নথি {number(row.rejectedDocuments)}</p>
        <small>সময়সীমা মানা {row.deadlineObserved>0?`${number(row.deadlineMet)} / ${number(row.deadlineObserved)}`:'প্রমাণ নেই'} · অভিযোগ {number(row.complaints)}</small>
        {row.payableRefs.length>0&&<small>প্রাপ্য রেফারেন্স {row.payableRefs.join(' · ')}</small>}
      </li>)}</ul>
    </section>
    <section className={s.group}><h3>জেলার কভারেজ</h3>
      {!listed.length&&<p className={b.notice}>কভারেজ গণনার মতো নিশ্চিত নমুনা প্রমাণ নেই।</p>}
      <ul className={b.records}>{listed.map(row=><li className={d.record} key={row.district}><strong>{row.districtBn}</strong>
        <p>অর্ডার {number(row.orders)} · খালি স্লট {number(row.availableSlots)} · কভারেজ ঘাটতি {number(row.coverageGaps)} · বরাদ্দ ব্যর্থতা {number(row.repeatedFailures)}</p>
      </li>)}</ul>
      <Link href="/marketing-dashboard/medical/geography" prefetch={false}>নিয়োগের সুপারিশ ও ৬৪ জেলার তথ্য</Link>
    </section>
  </>;
}
export function SourceAutomation({report}:{report:OperationsReportProjection}){
  return <section className={s.group}><h3>বিদ্যমান উৎসের অটোমেশন</h3>
    <ul className={b.records}>{report.automation.map(item=><li className={d.record} key={item.key}>
      <strong>{item.label}</strong><p>{item.state==='observed'?'ঘটনা পাওয়া গেছে':'ঘটনার প্রমাণ নেই'} · অপেক্ষমাণ {number(item.pending)}
        {' · '}পুনঃচেষ্টা {number(item.retrying)} · ব্যর্থ {number(item.failed)}</p>
      <small>শেষ সফল {dateLabel(item.lastSuccess)} · শেষ ব্যর্থতা {dateLabel(item.lastFailure)}</small>
      {item.auditRef&&<small>অডিট {item.auditRef}</small>}<Link href={item.drilldown} prefetch={false}>উৎস দেখুন</Link>
    </li>)}</ul>
  </section>;
}
