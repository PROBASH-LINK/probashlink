'use client';

import {useState,type FormEvent} from 'react';
import {useCentralData,type DenialHandler} from '@/components/central-dashboard/use-central-data';
import {text,type Language} from '@/components/central-dashboard/central-ui';
import {RequestState} from '@/components/central-dashboard/CentralSections';
import {localDate} from '@/components/agency-dashboard/presentation';
import type {StaffAssignment,StaffMetric,StaffRow,StaffSection} from '@/lib/staff-dashboard/contract';
import {firstPage,metricLabel,readWorkspace,rowText,statusLabel,workspaceUrl,type Filter} from './presentation';
import {TaskChange,FollowUp,type Outcome} from './StaffActions';
import ReceiptCreation from './ReceiptCreation';
import ProcessingUpdate from './ProcessingUpdate';
import {statusTone} from '@/lib/enterprise-ui/status';
import base from '@/components/central-dashboard/central-dashboard.module.css';
import s from './staff-dashboard.module.css';

function Timestamp({value,language}:{value:string;language:Language}) {
  return <time dateTime={value}>{localDate(value,language)} · {text(language,['Dhaka','ঢাকা'])}</time>;
}
function Metrics({items,language}:{items:StaffMetric[];language:Language}) {
  return <dl className={base.metrics}>{items.map(m=><div key={m.key} data-state={m.state}>
    <dt>{metricLabel(m.key,m.label,language)}</dt><dd>{(m.state==='available'||m.state==='empty')&&m.value!==null?
      <><strong>{typeof m.value==='number'?m.value.toLocaleString(language==='bn'?'bn-BD':'en-GB'):m.value}</strong>{m.unit&&<small>{m.unit}</small>}</>:'—'}</dd>
    <dd className={base.metricState}>{statusLabel(m.state,language)}</dd>
    {m.source==='agency-report'&&<dd className={base.metricSource}>{text(language,['Agency report','এজেন্সির রিপোর্ট'])}
      {m.asOf&&Number.isFinite(Date.parse(m.asOf))&&<Timestamp value={m.asOf} language={language}/>}</dd>}
  </div>)}</dl>;
}
function Filters({filter,apply,language}:{filter:Filter;apply:(s:Filter)=>void;language:Language}) {
  const [q,setQ]=useState(filter.q),[status,setStatus]=useState(filter.status);
  function submit(e:FormEvent){e.preventDefault();apply({page:0,q:q.trim(),status:status.trim()});}
  return <form className={base.filters} onSubmit={submit}>
    <label>{text(language,['Search records','রেকর্ড খুঁজুন'])}<input type="search" maxLength={80} value={q} onChange={e=>setQ(e.target.value)}/></label>
    <label>{text(language,['Status','অবস্থা'])}<input maxLength={40} value={status} onChange={e=>setStatus(e.target.value)} placeholder={text(language,['All statuses','সব অবস্থা'])}/></label>
    <button type="submit">{text(language,['Apply filters','ফিল্টার প্রয়োগ'])}</button>
    {(filter.q||filter.status)&&<button type="button" onClick={()=>{setQ('');setStatus('');apply(firstPage);}}>{text(language,['Clear','মুছুন'])}</button>}
  </form>;
}
function authorizedDocument(row:StaffRow,section:StaffSection,scope:StaffAssignment) {
  if(section!=='documents'||scope.role!=='operations_staff'||!scope.permissions.includes('document.view')||!row.documentUrl)return null;
  const path='/api/staff-dashboard/documents/'+encodeURIComponent(row.id);
  if(!row.documentUrl.startsWith(path+'?'))return null;
  const parsed=new URL(row.documentUrl,'https://workspace.invalid');
  if(parsed.pathname!==path||parsed.hash||parsed.searchParams.size!==2||parsed.searchParams.get('role')!==scope.role||
    parsed.searchParams.get('agency')!==scope.agencyId)return null;
  return path+'?'+new URLSearchParams({role:scope.role,agency:scope.agencyId});
}
type Props={userId:string;assignment:StaffAssignment;section:StaffSection;language:Language;revision:number;filter:Filter;
  apply:(s:Filter)=>void;refresh:()=>void;denied:DenialHandler;done:(r:Outcome)=>void};
export default function StaffWorkspace(props:Props){
  const {userId,assignment,section,language,revision,filter,apply,refresh,denied,done}=props;
  const response=useCentralData(workspaceUrl(assignment,section,filter),revision,denied);
  const data=response?.status===200?readWorkspace(response.data,userId,assignment,section,filter.page):null;
  const list=!['overview','financeReport','teamReport'].includes(section);
  const canStart=assignment.role==='finance_staff'&&['finance.receipt.create','finance.payment.verify','finance.payment.approve'].every(k=>assignment.permissions.some(p=>p===k));
  return <section className={base.sectionBody}>
    {list&&<Filters filter={filter} apply={apply} language={language}/>}
    {!response?<RequestState state="loading" language={language}/>:!data?<RequestState
      state={response.status===401?'signedOut':response.status===403?'denied':'unavailable'} language={language} retry={refresh}/>:
      data.state==='denied'?<RequestState state="denied" language={language}/>:<>
        <p className={base.checked}>{text(language,['Checked','যাচাইকৃত'])} <Timestamp value={data.asOf} language={language}/></p>
        {canStart&&(section==='overview'||section==='receipts')&&<ReceiptCreation {...props}/>}
        {section==='teamTasks'&&assignment.permissions.includes('staff.task.assign')&&<p className={s.source}>
          {text(language,['Inquiry routing sets the assignee for these inquiry follow-ups.','এই ইনকোয়ারি ফলো-আপগুলোর দায়িত্বপ্রাপ্ত কর্মী রাউটিং থেকে নির্ধারিত হয়।'])}{' '}
          {assignment.permissions.includes('staff.task.view')&&assignment.permissions.includes('staff.view')&&<a className="underline" href={'/workflow-center?'+new URLSearchParams({role:assignment.role,agency:assignment.agencyId})}>
            {text(language,['Assign or reassign operational tasks','কাজ বরাদ্দ বা পুনর্বণ্টন করুন'])}</a>}</p>}
        {data.metrics.length>0&&<Metrics items={data.metrics} language={language}/>}
        {data.state==='unavailable'?<RequestState state={list?'recordsUnavailable':'unavailable'} language={language} retry={refresh}/>:
          list&&data.rows.length>0?<ul className={base.records}>{data.rows.map(row=>{
            const documentUrl=authorizedDocument(row,section,assignment);
            return <li key={row.id}><div className={base.rowHeading}><strong>{section==='team'?row.label:rowText(row.label,language)}</strong><span data-tone={statusTone(row.status)}>{statusLabel(row.status,language)}</span></div>
              {row.assignee&&<small>{text(language,['Assigned to','দায়িত্বে'])} · {section==='teamTasks'?row.assignee:rowText(row.assignee,language)}</small>}
              {row.detail&&<p>{rowText(row.detail,language)}</p>}{row.updatedAt&&<small><Timestamp value={row.updatedAt} language={language}/></small>}
              {documentUrl&&<a className={s.document} href={documentUrl} target="_blank" rel="noopener noreferrer">{text(language,['Open verified document','যাচাইকৃত নথি খুলুন'])}</a>}
              {(section==='medical'||section==='flight')&&<ProcessingUpdate userId={userId} assignment={assignment} row={row} section={section}
                language={language} revision={revision} denied={denied} done={done}/>}
              {section==='tasks'&&row.canFollowUp&&row.action&&<FollowUp key={'follow-up'+row.action.revision} assignment={assignment} row={row} language={language} done={done}/>}
              {section==='tasks'&&row.action&&<TaskChange key={row.action.revision} assignment={assignment} row={row} language={language} done={done}/>}</li>;
          })}</ul>:((list||!data.metrics.length)&&<RequestState state="empty" language={language}/>)}
        {list&&data.state!=='unavailable'&&(filter.page>0||data.hasMore)&&<div className={base.pager}>
          <button type="button" disabled={filter.page===0} onClick={()=>apply({...filter,page:filter.page-1})}>{text(language,['Previous','আগের পাতা'])}</button>
          <span>{text(language,['Page','পাতা'])} {filter.page+1}</span>
          <button type="button" disabled={!data.hasMore} onClick={()=>apply({...filter,page:filter.page+1})}>{text(language,['Next','পরের পাতা'])}</button></div>}
      </>}
  </section>;
}
