'use client';

import {Fragment,useState,type FormEvent} from 'react';
import {useCentralData,type DenialHandler} from '@/components/central-dashboard/use-central-data';
import {MetricGrid, RequestState, formatMetricValue} from '@/components/central-dashboard/CentralSections';
import type {Language} from '@/components/central-dashboard/central-ui';
import {localDate} from '@/components/agency-dashboard/presentation';
import type {Outcome} from '@/components/staff-dashboard/StaffActions';
import type {MarketingAssignment,MarketingSection,MarketingWorkspace as Payload} from '@/lib/marketing-dashboard/contract';
import {copy,detailLabels,eventLabel,filterCode,firstPage,hasDetail,labelRecord,labelStatus,metricLabel,queryUrl,readWorkspace,type Filter} from './presentation';
import MarketingRecord from './MarketingRecord';
import {statusTone} from '@/lib/enterprise-ui/status';
import b from '@/components/central-dashboard/central-dashboard.module.css';
import s from './marketing-dashboard.module.css';

export function AsOf({time,language}:{time:string;language:Language}){
  return <time dateTime={time}>{localDate(time,language)} · {copy(language,['Dhaka','ঢাকা'])}</time>;
}
function Metrics({metrics,language,grouped=false}:{metrics:Payload['metrics'];language:Language;grouped?:boolean}){
  return <MetricGrid metrics={metrics} language={language} grouped={grouped} present={m=>({
    label:metricLabel(m.key,m.label,language), value:formatMetricValue(m.value,m.state,language), stateLabel:labelStatus(m.state,language),
  })}/>;
}
function Filters({filter,apply,language,section}:{filter:Filter;apply:(s:Filter)=>void;language:Language;section:MarketingSection}){
  const [q,setQuery]=useState(filter.q),[status,setStatus]=useState(filter.status);
  function submit(e:FormEvent){e.preventDefault();apply({q:q.trim(),status:filterCode(status),page:0});}
  return <form className={b.filters} onSubmit={submit}>
    <label>{copy(language,['Search records','রেকর্ড খুঁজুন'])}<input type="search" maxLength={80} value={q} onChange={e=>setQuery(e.target.value)}/></label>
    <label>{copy(language,['Status','অবস্থা'])}<input maxLength={40} value={status} onChange={e=>setStatus(e.target.value)} placeholder={copy(language,['All statuses','সব অবস্থা'])}
      list={section==='tasks'?'marketing-task-filters':undefined}/></label>
    {section==='tasks'&&<datalist id="marketing-task-filters"><option value="today">{copy(language,['Due today','আজকের কাজ'])}</option>
      <option value="overdue">{copy(language,['Overdue','মেয়াদ পেরিয়েছে'])}</option></datalist>}
    <button type="submit">{copy(language,['Apply filters','ফিল্টার প্রয়োগ'])}</button>
    {(filter.q||filter.status)&&<button type="button" onClick={()=>{setQuery('');setStatus('');apply(firstPage);}}>{copy(language,['Clear','মুছুন'])}</button>}
  </form>;
}
export type Props={assignment:MarketingAssignment;userId:string;section:MarketingSection;language:Language;revision:number;filter:Filter;
  apply:(s:Filter)=>void;denied:DenialHandler;refresh:()=>void;done:(r:Outcome)=>void};
function Records({data,...props}:Props&{data:Payload}){
  const {assignment,userId,section,language,revision,denied,done}=props;
  const [open,setOpen]=useState<string|null>(null);
  if(section==='leads'||section==='adLeads'||section==='inquiries'){
    const labels={
      record:copy(language,['Record','রেকর্ড']),status:copy(language,['Status','অবস্থা']),source:copy(language,['Source','উৎস']),
      owner:copy(language,['Assigned owner','দায়িত্বপ্রাপ্ত কর্মী']),followup:copy(language,['Follow-up','ফলো-আপ']),details:copy(language,['Details','বিস্তারিত']),
    };
    return <div className={s.tableWrap}><table className={s.table} aria-label={copy(language,['Assigned records','অর্পিত রেকর্ড'])}>
      <thead><tr>{Object.entries(labels).filter(([key])=>key!=='followup'||section!=='adLeads').map(([key,label])=><th scope="col" key={key}>{label}</th>)}</tr></thead>
      <tbody>{data.rows.map(row=><Fragment key={row.id}><tr>
        <th scope="row">{labelRecord(row.label,language)}{row.updatedAt&&<small><AsOf time={row.updatedAt} language={language}/></small>}</th>
        <td data-label={labels.status}>{labelStatus(row.status,language)}</td>
        <td data-label={labels.source}>{labelStatus(row.source??'unknown',language)}</td>
        <td data-label={labels.owner}>{row.owner==='self'||row.assignee==='self'?labelStatus('self',language):row.assignee??labelStatus('unknown',language)}</td>
        {section!=='adLeads'&&<td data-label={labels.followup}>{row.followUpAt?(/^\d{4}-\d{2}-\d{2}$/.test(row.followUpAt)?row.followUpAt:<AsOf time={row.followUpAt} language={language}/>):
          row.followUpAt===null?copy(language,['None scheduled','নির্ধারিত নেই']):labelStatus('unknown',language)}</td>}
        <td><button type="button" aria-expanded={open===row.id} onClick={()=>setOpen(open===row.id?null:row.id)}>{copy(language,detailLabels[section])}</button></td>
      </tr>{open===row.id&&<tr className={s.detailRow}><td colSpan={section==='adLeads'?5:6}>
        <MarketingRecord id={row.id} userId={userId} assignment={assignment} section={section} language={language} revision={revision} denied={denied} done={done}/>
      </td></tr>}</Fragment>)}</tbody></table></div>;
  }
  return <ul className={b.records+' '+b.recordsDense}>{data.rows.map(row=><li key={row.id}>
    <div className={b.rowHeading}><strong>{section==='activity'?eventLabel(row.label,language):section==='campaigns'?row.label:labelRecord(row.label,language)}</strong>{row.detail&&<p>{labelRecord(row.detail,language)}</p>}</div>
    <div className={b.rowMeta}>{row.assignee&&<small>{copy(language,['Assigned to','দায়িত্বে'])} · {row.assignee==='self'?labelStatus('self',language):row.assignee}</small>}
    {row.source&&<small>{copy(language,['Source','উৎস'])} · {labelStatus(row.source,language)}</small>}
    {row.followUpAt&&<small>{copy(language,['Follow-up','ফলো-আপ'])} · {/^\d{4}-\d{2}-\d{2}$/.test(row.followUpAt)?row.followUpAt:<AsOf time={row.followUpAt} language={language}/>}</small>}
    {section==='campaigns'&&Number.isSafeInteger(row.attributedInquiries)&&assignment.permissions.includes('campaign.report.view')&&assignment.permissions.includes('inquiry.view')&&
      <small>{copy(language,['Attributed inquiries','ক্যাম্পেইনের সঙ্গে যুক্ত ইনকোয়ারি'])} · {row.attributedInquiries}</small>}
    {section==='inbox'&&<div className={s.facts}>
      {row.replyWindow&&<small>{copy(language,['Local thread window','এই থ্রেডের সময়সীমা'])} · {labelStatus(row.replyWindow,language)}</small>}
      {row.preference&&<small>{copy(language,['Opt-out record','যোগাযোগ বন্ধের অনুরোধ'])} · {labelStatus(row.preference,language)}</small>}
      {row.takeover&&<small>{copy(language,['Human takeover','কর্মীর দায়িত্ব গ্রহণ'])} · {labelStatus(row.takeover,language)}</small>}
    </div>}
    {row.updatedAt&&<small><AsOf time={row.updatedAt} language={language}/></small>}</div>
    <span className={b.rowStatus} data-tone={statusTone(row.status)}>{labelStatus(row.status,language)}</span>
    {hasDetail(section)&&<div><button type="button" aria-expanded={open===row.id} onClick={()=>setOpen(open===row.id?null:row.id)}>{copy(language,detailLabels[section])}</button>
      {open===row.id&&<MarketingRecord key={row.id} id={row.id} userId={userId} assignment={assignment} section={section}
        language={language} revision={revision} denied={denied} done={done}/>}</div>}
  </li>)}</ul>;
}
export default function MarketingWorkspace(props:Props){
  const {assignment,userId,section,language,filter,revision,apply,denied,refresh}=props;
  const list=section!=='overview'&&section!=='reports';
  const criteria=list?filter:firstPage;
  const url=queryUrl(assignment.agencyId,section,criteria);
  const response=useCentralData(url,revision,denied);
  const data=response?.status===200?readWorkspace(response.data,userId,assignment,section,criteria.page):null;
  return <section className={b.sectionBody}>
    {list&&<div className={b.toolbar}><Filters key={section} section={section} filter={filter} apply={apply} language={language}/></div>}
    {!response?<RequestState state="loading" language={language}/>:!data?<RequestState state={response.status===403?'denied':response.status===401?'signedOut':'unavailable'} language={language} retry={refresh}/>:
      data.state==='denied'?<RequestState state="denied" language={language}/>:<>
        <p className={b.checked}>{copy(language,['Checked','যাচাইকৃত'])} <AsOf time={data.asOf} language={language}/></p>
        {data.metrics.length>0&&<Metrics metrics={data.metrics} language={language} grouped={section==='overview'}/>}
        {data.state==='unavailable'?<RequestState state={list?'recordsUnavailable':'unavailable'} language={language} retry={refresh}/>:
          list&&data.rows.length>0?<Records key={url} {...props} data={data}/>:((list||!data.metrics.length)&&<RequestState state="empty" language={language}/>)}
        {list&&data.state!=='unavailable'&&(filter.page>0||data.hasMore)&&<div className={b.pager}>
          <button type="button" disabled={!filter.page} onClick={()=>apply({...filter,page:filter.page-1})}>{copy(language,['Previous','আগের পাতা'])}</button>
          <span>{copy(language,['Page','পাতা'])} {filter.page+1}</span>
          <button type="button" disabled={!data.hasMore} onClick={()=>apply({...filter,page:filter.page+1})}>{copy(language,['Next','পরের পাতা'])}</button></div>}
        {section==='campaigns'&&data.rows.length>0&&<p className={s.muted}>{copy(language,['Campaign activity reflects inquiries assigned to you.','আপনাকে অর্পিত ইনকোয়ারির ভিত্তিতে ক্যাম্পেইনের কার্যক্রম দেখানো হয়েছে।'])}</p>}
        {(section==='campaigns'||section==='reports')&&<p className={s.muted}>{copy(language,['Ad spend and return on ad spend are unavailable from the routing records.','রাউটিং রেকর্ড থেকে বিজ্ঞাপনের ব্যয় ও সেই ব্যয়ের বিপরীতে আয় জানা যায় না।'])}</p>}
        {section==='inbox'&&data.rows.length>0&&<p className={s.muted}>{copy(language,['Showing recorded channel and delivery activity for your assigned conversations.','আপনার অর্পিত কথোপকথনের নথিভুক্ত চ্যানেল ও ডেলিভারি কার্যক্রম দেখানো হচ্ছে।'])}</p>}
      </>}
  </section>;
}
