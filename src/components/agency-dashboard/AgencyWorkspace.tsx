'use client';

import {useState, type FormEvent} from 'react';
import {text, type Language} from '@/components/central-dashboard/central-ui';
import {RequestState} from '@/components/central-dashboard/CentralSections';
import {useCentralData, type DenialHandler} from '@/components/central-dashboard/use-central-data';
import type {AgencyMetric, AgencyWorkspace} from '@/lib/agency-dashboard/contract';
import {TaskChange, StaffMember, type MutationResult} from './AgencyControls';
import {areas, firstPage, localDate, metricName, named, readPage, recordLabel, resourceUrl, sources, statusName,
  type Area, type Assignment, type Filter, type Source} from './presentation';
import {statusTone} from '@/lib/enterprise-ui/status';
import base from '@/components/central-dashboard/central-dashboard.module.css';
import s from './agency-dashboard.module.css';

function Metrics({metrics,language}:{metrics:AgencyMetric[];language:Language}) {
  return <dl className={base.metrics}>{metrics.map(m=><div key={m.key} data-state={m.state}>
    <dt>{metricName(m.key,m.label,language)}</dt>
    <dd>{(m.state==='available'||m.state==='empty')&&m.value!==null?
      <><strong>{typeof m.value==='number'?m.value.toLocaleString(language==='bn'?'bn-BD':'en-GB'):m.value}</strong>{m.unit&&<small>{m.unit}</small>}</>:'—'}</dd>
    <dd className={base.metricState}>{statusName(m.state,language)}</dd>
    {m.source==='agency-report'&&<dd className={base.metricSource}>
      {text(language,['Agency report','এজেন্সির রিপোর্ট'])}
      {m.asOf&&Number.isFinite(Date.parse(m.asOf))?<time dateTime={m.asOf}>{localDate(m.asOf,language)} · {text(language,['Dhaka','ঢাকা'])}</time>:
        <span>{text(language,['Report time unavailable','রিপোর্টের সময় পাওয়া যায়নি'])}</span>}
    </dd>}
  </div>)}</dl>;
}
function Filters({value,apply,language}:{value:Filter;apply:(f:Filter)=>void;language:Language}) {
  const [query,setQuery]=useState(value.q), [status,setStatus]=useState(value.status);
  function submit(e:FormEvent) {e.preventDefault();apply({page:0,q:query.trim(),status:status.trim()});}
  return <form className={base.filters} onSubmit={submit}>
    <label>{text(language,['Search records','রেকর্ড খুঁজুন'])}<input type="search" maxLength={80} value={query} onChange={e=>setQuery(e.target.value)}/></label>
    <label>{text(language,['Status','অবস্থা'])}<input maxLength={40} value={status} placeholder={text(language,['All statuses','সব অবস্থা'])} onChange={e=>setStatus(e.target.value)}/></label>
    <button type="submit">{text(language,['Apply filters','ফিল্টার প্রয়োগ'])}</button>
    {(value.q||value.status)&&<button type="button" onClick={()=>{setQuery('');setStatus('');apply(firstPage);}}>{text(language,['Clear','মুছুন'])}</button>}
  </form>;
}
type PanelProps = {assignment:Assignment;language:Language;revision:number;denied:DenialHandler;refresh:()=>void;done:(r:MutationResult)=>void};
function List({data,assignment,language,revision,denied,done}:PanelProps & {data:AgencyWorkspace}) {
  const [member,setMember]=useState<string|null>(null);
  return <ul className={base.records}>{data.rows.map(row=><li key={row.id}>
    <div className={base.rowHeading}><strong>{recordLabel(row.label,language)}</strong><span data-tone={statusTone(row.status)}>{statusName(row.status,language)}</span></div>
    {row.detail&&<p>{recordLabel(row.detail,language)}</p>}{row.assignee&&<small>{text(language,['Assigned to','দায়িত্বে'])} · {recordLabel(row.assignee,language)}</small>}
    {row.updatedAt&&Number.isFinite(Date.parse(row.updatedAt))&&<small><time dateTime={row.updatedAt}>{localDate(row.updatedAt,language)} · {text(language,['Dhaka','ঢাকা'])}</time></small>}
    {data.resource==='tasks'&&assignment.permissions.includes('staff.task.edit')&&row.action&&
      <TaskChange key={row.action.revision} row={row} agencyId={assignment.agencyId} language={language} done={done}/>}
    {data.resource==='staff'&&assignment.permissions.includes('staff.view')&&/^[1-9][0-9]*$/.test(row.id)&&
      <div><button type="button" aria-expanded={member===row.id} onClick={()=>setMember(member===row.id?null:row.id)}>
        {text(language,['Staff access','কর্মীর প্রবেশাধিকার'])}</button>
        {member===row.id&&<StaffMember id={row.id} assignment={assignment} language={language} revision={revision} denied={denied} done={done}/>}</div>}
  </li>)}</ul>;
}
export type Selection = {resource:string;filter:Filter};
export const firstSelection:Selection={resource:'',filter:firstPage};
export default function AgencyWorkspace(props:PanelProps & {area:Area;selection:Selection;change:(v:Selection)=>void}) {
  const {area,assignment,language,revision,denied,refresh,selection,change}=props;
  const options=sources(area,assignment.permissions);
  const source=options.find(o=>o.resource===selection.resource)??options[0];
  const interviewSummary=source?.resource==='interviews'&&!assignment.permissions.includes('passport.view');
  const isList=!!source&&!interviewSummary&&!['overview','financeReport'].includes(source.resource);
  const filter=isList&&(!selection.resource||selection.resource===source.resource)?selection.filter:firstPage;
  const response=useCentralData(source?resourceUrl(assignment.agencyId,source,filter):null,revision,denied);
  const data=response?.status===200&&source?readPage(response.data,assignment.agencyId,source,filter.page):null;
  function setFilter(value:Filter) {change({resource:source.resource,filter:value});}
  function resourceName(opt:Source) {return named(opt.resource,opt.resource,language);}
  return <section className={base.sectionBody} aria-label={text(language,areas[area])}>
    {options.length>1&&<label className={base.resource}>{text(language,['Data source','তথ্যের উৎস'])}
      <select value={source.resource} onChange={e=>change({resource:e.target.value,filter:firstPage})}>
        {options.map(o=><option key={o.resource} value={o.resource}>{resourceName(o)}</option>)}</select></label>}
    {source?.view==='tasks'&&assignment.permissions.includes('staff.task.assign')&&
      <p className={s.muted}>{text(language,['Inquiry routing sets the assignee for each inquiry follow-up.',
        'প্রতিটি ইনকোয়ারি ফলো-আপের দায়িত্বপ্রাপ্ত কর্মী রাউটিং থেকে নির্ধারিত হয়।'])}{' '}
        {assignment.permissions.includes('staff.task.view')&&<a className="underline" href={'/workflow-center?'+new URLSearchParams({role:'agency_admin',agency:assignment.agencyId})}>
          {text(language,['Assign or reassign operational tasks','কাজ বরাদ্দ বা পুনর্বণ্টন করুন'])}</a>}</p>}
    {source&&isList&&<Filters key={source.resource} value={filter} apply={setFilter} language={language}/>}
    {!source?<RequestState state="denied" language={language}/>:!response?<RequestState state="loading" language={language}/>:
      !data?<RequestState language={language} retry={refresh} state={response.status===401?'signedOut':response.status===403?'denied':'unavailable'}/>:
      data.state==='denied'?<RequestState state="denied" language={language}/>:<>
        <p className={base.checked}>{text(language,['Checked','যাচাইকৃত'])} <time dateTime={data.asOf}>{localDate(data.asOf,language)} · {text(language,['Dhaka','ঢাকা'])}</time></p>
        {data.recordSource==='agency-receipts'&&data.recordCheckedAt&&Number.isFinite(Date.parse(data.recordCheckedAt))&&
          <p className={s.muted}>{text(language,['Agency receipt system · checked','এজেন্সির রসিদ ব্যবস্থা · যাচাই'])} <time dateTime={data.recordCheckedAt}>
            {localDate(data.recordCheckedAt,language)} · {text(language,['Dhaka','ঢাকা'])}</time></p>}
        {data.metrics.length>0&&<Metrics metrics={data.metrics} language={language}/>}
        {interviewSummary&&<p className={s.muted}>{text(language,['Individual interview records require passport viewing permission.','ইন্টারভিউয়ের পৃথক রেকর্ড দেখতে পাসপোর্ট দেখার অনুমতি প্রয়োজন।'])}</p>}
        {data.state==='unavailable'?(interviewSummary&&data.metrics.some(m=>m.state==='available'||m.state==='empty')?null:
          <RequestState state={isList?'recordsUnavailable':'unavailable'} language={language} retry={refresh}/>):
          isList&&data.rows.length>0?<List key={resourceUrl(assignment.agencyId,source,filter)} {...props} data={data}/>:
          (isList||!data.metrics.length)&&<RequestState state="empty" language={language}/>}
        {data.state!=='unavailable'&&isList&&(filter.page>0||data.hasMore)&&<div className={base.pager}>
          <button type="button" disabled={filter.page===0} onClick={()=>setFilter({...filter,page:filter.page-1})}>{text(language,['Previous','আগের পাতা'])}</button>
          <span>{text(language,['Page','পাতা'])} {filter.page+1}</span>
          <button type="button" disabled={!data.hasMore} onClick={()=>setFilter({...filter,page:filter.page+1})}>{text(language,['Next','পরের পাতা'])}</button></div>}
        {data.state==='available'&&data.rows.length>0&&source.view==='tasks'&&
          (!assignment.permissions.includes('staff.task.edit')||!data.rows.some(r=>r.action))&&
          <p className={s.muted}>{text(language,['Tasks on this page are read-only.','এই পাতার কাজগুলো শুধুমাত্র দেখার জন্য।'])}</p>}
        {data.state==='available'&&data.rows.length>0&&source.view==='settings'&&
          <p className={s.muted}>{text(language,['Read-only agency settings','এজেন্সির সেটিংস দেখার জন্য'])}</p>}
      </>}
  </section>;
}
