'use client';
import {useState,type FormEvent} from 'react';
import type {WorkflowHistory,WorkflowRecipient,WorkflowReminder,WorkflowTask,WorkflowView} from '@/lib/workflow-center/contract';
import {workflowModules,workflowStatuses} from '@/lib/workflow-center/contract';
import {MetricGrid, RequestState} from '@/components/central-dashboard/CentralSections';
import {SourceNavigation} from './SourceNavigation';
import WorkflowCommand,{type Intent} from './WorkflowCommand';
import {TaskCard,HistoryCard,MemberCard,ReminderCard} from './WorkItems';
import {name,text,formatDate,type Language} from './presentation';
import {viewLabels} from './labels';
import {noFilters,useWorkflowRead,type Filters,type Viewer} from './read';
import skin from '@/components/audit-center/audit-center.module.css';
import s from './workflow.module.css';

type Props=Viewer&{permissions:readonly string[];refresh:()=>void};
function FilterForm({initial,apply,l}:{initial:Filters;apply:(v:Filters)=>void;l:Language}){
  const [draft,setDraft]=useState(initial);
  function submit(e:FormEvent){e.preventDefault();apply({...draft,assignee:draft.assignee.trim()});}
  return <form onSubmit={submit} className={s.form} aria-label={text(l,['Queue filters','সারির ফিল্টার'])}>
    <label>{text(l,['Module','বিভাগ'])}<select aria-label={text(l,['Module','বিভাগ'])} value={draft.module} onChange={e=>setDraft({...draft,module:e.target.value})}>
      <option value="">{text(l,['All modules','সব বিভাগ'])}</option>{workflowModules.map(v=><option value={v} key={v}>{name(v,l)}</option>)}</select></label>
    <label>{text(l,['Status','অবস্থা'])}<select aria-label={text(l,['Status','অবস্থা'])} value={draft.status} onChange={e=>setDraft({...draft,status:e.target.value})}>
      <option value="">{text(l,['All statuses','সব অবস্থা'])}</option>{workflowStatuses.map(v=><option key={v} value={v}>{name(v,l)}</option>)}</select></label>
    {draft.assignee&&<p>{text(l,['Team member','দলের কর্মী'])} · {draft.assignee}</p>}
    <div className={s.actions}><button type="submit">{text(l,['Apply filters','ফিল্টার প্রয়োগ'])}</button><button type="button" onClick={()=>{setDraft(noFilters);apply(noFilters);}}>
      {text(l,['Reset filters','ফিল্টার মুছুন'])}</button></div>
  </form>;
}
export default function WorkflowQueue(props:Props){
  const {language:l,role,agency,revision,permissions,refresh}=props;
  const [view,setView]=useState<WorkflowView>('tasks'),[page,setPage]=useState(0),[filters,setFilters]=useState(noFilters);
  const [intent,setIntent]=useState<(Intent&{revision:number})|null>(null);
  const [message,setMessage]=useState<''|'saved'|'denied'|'stale'>('');
  const {data,state}=useWorkflowRead(props,view,page,filters);
  const teamCapable=role==='team_leader'&&permissions.includes('staff.view')&&permissions.includes('staff.task.assign');
  const views=(Object.keys(viewLabels) as WorkflowView[]).filter(key=>{
    if(key==='team')return teamCapable;
    if(key==='recipients')return Boolean(agency)&&(teamCapable||(['master_admin','central_admin','agency_admin'].includes(role)&&permissions.includes('staff.task.assign')));
    if(key==='reminders')return Boolean(agency);
    if(key==='approvals')return permissions.includes('workflow.approve');
    return true;
  });
  function navigate(v:WorkflowView,f:Filters=noFilters){setIntent(null);setMessage('');setView(v);setFilters(f);setPage(0);}
  function changePage(next:number){setIntent(null);setMessage('');setPage(next);}
  const usable=data&&['available','empty','partial'].includes(data.state);
  const writable=Boolean(usable&&data.writesEnabled&&agency);
  const taskRows=(data?.items??[]).filter((v):v is WorkflowTask=>'actions' in v);
  const historyRows=(data?.items??[]).filter((v):v is WorkflowHistory=>'requestId' in v&&'previousStatus' in v);
  const memberRows=(data?.items??[]).filter((v):v is WorkflowRecipient=>'workload' in v);
  const reminderRows=(data?.items??[]).filter((v):v is WorkflowReminder=>'kind' in v&&'delivery' in v);
  const agencies=[...new Set((data?.items??[]).flatMap(row=>'agencyId' in row&&row.agencyId?[row.agencyId]:[]))];
  const currentIntent=intent?.revision===revision&&intent&&(intent.action==='create'?data?.createModules.length:taskRows.some(t=>t.id===intent.task?.id&&t.version===intent.task.version&&t.actions.includes(intent.action)))?intent:null;
  const facts={total:['Visible tasks','দৃশ্যমান কাজ'],mine:['Assigned to me','আমার দায়িত্বে'],pending:['Pending review','পর্যালোচনার অপেক্ষায়'],overdue:['Overdue tasks','সময় পেরোনো কাজ'],completed:['Completed tasks','সম্পন্ন কাজ']} as const;
  return <>
    <nav className={s.nav} aria-label={text(l,['Workflow navigation','কাজের নেভিগেশন'])}>{views.map(v=><button type="button" key={v} aria-pressed={view===v} onClick={()=>navigate(v)}>{text(l,viewLabels[v])}</button>)}</nav>
    <section className={s.section}>
      <div className={skin.scopeLine}><h2>{text(l,viewLabels[view])}</h2>{writable&&data&&data.createModules.length>0&&<button type="button" className={skin.primary}
        onClick={()=>{setMessage('');setIntent({action:'create',revision});}}>{text(l,['Create task','কাজ তৈরি'])}</button>}</div>
      {view!=='recipients'&&view!=='reminders'&&<FilterForm key={JSON.stringify([view,filters])} initial={filters} apply={f=>navigate(view,f)} l={l}/>}
      {message&&<p role="status" className={skin.notice}>{text(l,message==='saved'?['Workflow action recorded.','কাজের সিদ্ধান্ত নথিভুক্ত হয়েছে।']:message==='stale'?
        ['The task or its source changed. Review the latest version.','কাজ বা মূল রেকর্ড পরিবর্তিত হয়েছে। সর্বশেষ সংস্করণ দেখুন।']:['Access has changed. The current scope is being checked.','অনুমতি পরিবর্তিত হয়েছে। বর্তমান পরিসর যাচাই হচ্ছে।'])}</p>}
      {!data?<RequestState state={state} retry={state==='loading'?undefined:refresh} language={l}/>:<>
        <div className={skin.scopeLine}><span data-state={data.state}>{name(data.state,l)}</span><span className={s.muted}>{text(l,['Checked','যাচাই করা হয়েছে'])} {formatDate(data.asOf,l)}</span></div>
        {role==='master_admin'&&<datalist id="workflow-agencies">{agencies.map(id=><option value={id} key={id}/>)}</datalist>}
        {data.state==='partial'&&<p className={skin.notice}>{text(l,['Only the verified sources are included. Some workflow information is unavailable.','শুধু যাচাইকৃত উৎস অন্তর্ভুক্ত হয়েছে। কাজের কিছু তথ্য পাওয়া যাচ্ছে না।'])}</p>}
        {usable?<>{Object.values(data.summary).some(v=>v!==null)&&<div className={s.summary}><MetricGrid language={l}
          metrics={(Object.keys(facts) as (keyof typeof facts)[]).map(key=>({key:'wf'+key[0].toUpperCase()+key.slice(1),fact:key,state:data.summary[key]===null?'unavailable' as const:'available' as const}))}
          present={m=>({label:text(l,facts[m.fact]),value:data.summary[m.fact]===null?null:data.summary[m.fact]!.toLocaleString(l==='bn'?'bn-BD':'en-GB'),stateLabel:data.summary[m.fact]===null?name('unavailable',l):''})}/></div>}
        {!data.writesEnabled&&<p className={s.muted}>{text(l,['Read-only workspace.','এই কর্মক্ষেত্রে শুধু দেখা যায়।'])}</p>}
        {role==='master_admin'&&!agency&&<p className={s.muted}>{text(l,['Select an agency to manage its tasks.','কাজ পরিচালনা করতে একটি এজেন্সি নির্বাচন করুন।'])}</p>}
        {view==='reminders'&&<p className={s.muted}>{text(l,['Internal reminders show follow-up work and escalation drafts.','অভ্যন্তরীণ স্মারকে ফলোআপের কাজ ও ঊর্ধ্বতনকে জানানোর খসড়া দেখা যায়।'])}</p>}
        {!data.items.length?<p className={skin.notice}>{text(l,data.state==='partial'?['No matching items in the available sources.','প্রাপ্ত উৎসে মিলে এমন তথ্য নেই।']:['No matching items in this queue.','এই সারিতে মিলে এমন তথ্য নেই।'])}</p>:
          <ul className={s.rows}>{view==='history'?historyRows.map(v=><HistoryCard key={v.id} item={v} language={l}/>):view==='recipients'?
            memberRows.map(v=><MemberCard key={v.id+'|'+v.role} item={v} language={l} choose={()=>navigate(teamCapable?'team':'tasks',{...noFilters,assignee:v.userId??v.id})}/>):view==='reminders'?
              reminderRows.map(v=><ReminderCard key={v.id} item={v} language={l}/>):taskRows.map(v=><TaskCard key={v.id} item={v} asOf={data.asOf} language={l} write={writable}
                action={a=>{setMessage('');setIntent({action:a,task:v,revision});}}/>)}</ul>}
        {(data.hasMore||page>0)&&<div className={s.actions}><button type="button" disabled={page===0} onClick={()=>changePage(page-1)}>{text(l,['Previous page','আগের পাতা'])}</button>
          <span>{text(l,['Page','পাতা'])} {(page+1).toLocaleString(l==='bn'?'bn-BD':'en-GB')}</span><button type="button" disabled={!data.hasMore} onClick={()=>changePage(page+1)}>{text(l,['Next page','পরের পাতা'])}</button></div>}</>:
          <RequestState state={data.state==='denied'?'denied':'unavailable'} language={l} retry={refresh}/>}
        {writable&&currentIntent&&<WorkflowCommand key={JSON.stringify([currentIntent.action,currentIntent.task?.id,revision])} scope={props} intent={currentIntent}
          modules={data.createModules} close={()=>setIntent(null)} done={kind=>{setIntent(null);setMessage(kind);refresh();}}/>}
      </>}
    </section>
    <SourceNavigation role={role} agency={agency} permissions={permissions} language={l}/>
  </>;
}
