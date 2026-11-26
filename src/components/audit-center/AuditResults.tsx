'use client';
import {useEffect,useRef,type ReactNode} from 'react';
import type {AuditEvent,AuditPage} from '@/lib/audit-center/contract';
import type {Language} from '@/components/central-dashboard/central-ui';
import {businessTime,label,metricKeys,number,text} from './presentation';
import {MetricGrid} from '@/components/central-dashboard/CentralSections';
import s from './audit-center.module.css';

export function Dialog({title,children,close,closeLabel}:{title:string;children:ReactNode;close:()=>void;closeLabel?:string}){
  const ref=useRef<HTMLDialogElement>(null),heading=useRef<HTMLHeadingElement>(null);
  const focusHeading=Boolean(closeLabel);
  useEffect(()=>{
    const d=ref.current;d?.showModal();
    if(d&&focusHeading){heading.current?.focus({preventScroll:true});d.scrollTop=0;}
    return ()=>d?.close();
  },[focusHeading]);
  return <dialog className={s.dialog} ref={ref} aria-label={title} onCancel={e=>{e.preventDefault();close();}}>
    <div className={s.scopeLine}><h2 ref={heading} tabIndex={-1}>{title}</h2>{closeLabel&&<button type="button" onClick={close}>{closeLabel}</button>}</div>{children}</dialog>;
}
export function AuditSummary({data,language}:{data:AuditPage;language:Language}){
  return <section aria-label={text(language,['Audit summary','অডিট সারসংক্ষেপ'])}>
    <div className={s.scopeLine}><h2>{text(language,['Recorded activity','নথিভুক্ত কার্যক্রম'])}</h2>
      <span data-state={data.state}>{label(data.state,language)}</span></div>
    <p className={s.muted}>{text(language,['Checked','যাচাইকৃত'])} <time dateTime={data.asOf}>{businessTime(data.asOf,language)}</time> · {text(language,['Dhaka','ঢাকা'])}</p>
    {data.state==='partial'&&<p className={s.notice} role="status">{text(language,['Counts cover the available sources. Some audit history is unavailable.','গণনা শুধু প্রাপ্ত উৎসের ওপর ভিত্তি করে। অডিটের কিছু ইতিহাস অনুপলব্ধ।'])}</p>}
    <div className={s.summaryGrid}><MetricGrid grouped language={language} metrics={metricKeys.map(k=>({key:'audit'+k[0].toUpperCase()+k.slice(1),metric:k,state:data.summary[k]===null?'unavailable' as const:'available' as const}))}
      present={m=>({label:label(m.metric==='succeeded'||m.metric==='failed'?m.metric+'_count':m.metric,language),
        value:data.summary[m.metric]===null?null:number(data.summary[m.metric]!,language),stateLabel:data.summary[m.metric]===null?label('unavailable',language):''})}/></div>
    <details className={s.group}><summary>{text(language,['Activity by agency, staff and module','এজেন্সি, কর্মী ও বিভাগভিত্তিক কার্যক্রম'])}</summary>
      <div className={s.groups}>{(['byAgency','byStaff','byModule'] as const).map((k,i)=><section key={k}><h3>{text(language,[
        ['Agency','এজেন্সি'],['Staff account','কর্মীর অ্যাকাউন্ট'],['Module','বিভাগ']][i] as [string,string])}</h3>
        {data.summary[k].length?<dl>{data.summary[k].map((r,j)=><div key={j}><dt>{k==='byModule'?label(r.key,language):r.key||label(null,language)}</dt><dd>{number(r.count,language)}</dd></div>)}</dl>:
          <p>{text(language,['No recorded breakdown available.','নথিভুক্ত বিভাজন পাওয়া যায়নি।'])}</p>}
        {data.summary.groupTruncated?.[k]&&<p>{text(language,['Showing the first 128 groups. Narrow the filters to see others.','প্রথম ১২৮টি দল দেখানো হচ্ছে। অন্যগুলো দেখতে ফিল্টার সীমিত করুন।'])}</p>}</section>)}</div>
    </details>
    <details className={s.group}><summary>{text(language,['Audit source coverage','অডিটের তথ্যসূত্র'])}</summary>
      {data.coverage.length?<ul className={s.coverage}>{data.coverage.map(c=><li key={c.source+'|'+c.module}><b>{label(c.module,language)}</b>
        <span>{label(c.source,language)}</span><span data-state={c.state}>{label(c.state,language)}</span></li>)}</ul>:
        <p>{text(language,['Source coverage is unavailable.','তথ্যসূত্রের অবস্থা জানা যায়নি।'])}</p>}</details>
  </section>;
}
const actor=(e:AuditEvent,l:Language)=>e.actorId||label(e.actorKind,l);
function EventButton({item,open,language}:{item:AuditEvent;open:(e:AuditEvent)=>void;language:Language}){
  return <button type="button" onClick={()=>open(item)}>{text(language,['Event details','ঘটনার বিস্তারিত'])}</button>;
}
export function Events({items,view,open,language}:{items:AuditEvent[];view:'timeline'|'table';open:(e:AuditEvent)=>void;language:Language}){
  if(view==='timeline')return <ol className={s.timeline}>{items.map(e=><li key={e.id}><div className={s.scopeLine}><strong>{label(e.action,language)}</strong>
    <span data-state={e.outcome}>{label(e.outcome,language)}</span></div>
    <time dateTime={e.at}>{businessTime(e.at,language)} · {text(language,['Dhaka','ঢাকা'])}</time>
    <p>{label(e.module,language)} · {e.agencyId||text(language,['No agency recorded','এজেন্সি নথিভুক্ত নেই'])} · {actor(e,language)}</p><EventButton item={e} open={open} language={language}/></li>)}</ol>;
  const headers=[text(language,['Time in Dhaka','ঢাকার সময়']),text(language,['Event type','ঘটনার ধরন']),text(language,['Agency','এজেন্সি']),
    text(language,['Actor','কার্যকারী']),text(language,['Outcome','ফলাফল']),text(language,['Details','বিস্তারিত'])];
  return <div className={s.tableWrap}><table className={s.table}><caption>{text(language,['Audit events','অডিটের ঘটনা'])}</caption><thead><tr>{headers.map(k=><th scope="col" key={k}>{k}</th>)}</tr></thead>
    <tbody>{items.map(e=><tr key={e.id}><td data-label={headers[0]}><time dateTime={e.at}>{businessTime(e.at,language)}</time></td><th scope="row">{label(e.action,language)}</th>
      <td data-label={headers[2]}>{e.agencyId||text(language,['No agency recorded','এজেন্সি নথিভুক্ত নেই'])}</td><td data-label={headers[3]}>{actor(e,language)}</td>
      <td data-label={headers[4]}>{label(e.outcome,language)}</td><td><EventButton item={e} open={open} language={language}/></td></tr>)}</tbody></table></div>;
}
export function EventDetail({item:e,close,language:l}:{item:AuditEvent;close:()=>void;language:Language}){
  const fields:[string,string|null|undefined][]=[
    [text(l,['Event ID','ঘটনার আইডি']),e.id],[text(l,['Time in Dhaka','ঢাকার সময়']),businessTime(e.at,l)],[text(l,['Event type','ঘটনার ধরন']),e.action],
    [text(l,['Module','বিভাগ']),label(e.module,l)],[text(l,['Agency','এজেন্সি']),e.agencyId],[text(l,['Actor type','কার্যকারীর ধরন']),label(e.actorKind,l)],
    [text(l,['Recorded actor ID','নথিভুক্ত কার্যকারীর আইডি']),e.actorId],[text(l,['Role at event time','ঘটনার সময়কার ভূমিকা']),label(e.actorRole,l)],
    [text(l,['Outcome','ফলাফল']),label(e.outcome,l)],[text(l,['Source','উৎস']),e.source],[text(l,['Record type','রেকর্ডের ধরন']),e.recordKind],
    [text(l,['Record reference','রেকর্ডের রেফারেন্স']),e.recordId],[text(l,['Correlation or request ID','সম্পর্কিত অনুরোধের আইডি']),e.correlation],
    [text(l,['Change summary','পরিবর্তনের বিবরণ']),label(e.summary,l)],
  ];
  return <Dialog title={text(l,['Event details','ঘটনার বিস্তারিত'])} close={close} closeLabel={text(l,['Close','বন্ধ করুন'])}><dl className={s.facts}>{fields.map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v||label(null,l)}</dd></div>)}</dl>
    {e.recordHref&&/^\/(?![\/\\])/.test(e.recordHref)&&<a href={e.recordHref}>{text(l,['Open authorized record','অনুমোদিত রেকর্ড খুলুন'])}</a>}
  </Dialog>;
}
