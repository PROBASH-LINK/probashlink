'use client';

import {useState, type FormEvent, type ReactNode} from 'react';
import {Activity, BadgeCheck, Banknote, CalendarCheck, ChartColumn, CircleAlert, CircleCheck, CircleX, ClipboardList, Clock3, ContactRound, FileText, FileWarning, FolderOpen, Gauge, HeartPulse, History, Hourglass, IdCard, Landmark, MailPlus, Megaphone, MessageCircle, MessageCircleReply, MessageSquare, MessagesSquare, MinusCircle, Plane, PlaneTakeoff, Receipt, Send, ShieldAlert, ShieldCheck, ShieldOff, Stamp, Stethoscope, Tag, Target, Timer, UserCheck, UserPlus, UsersRound, Wallet, Workflow, type LucideIcon} from 'lucide-react';
import {taskStatuses, type CentralAssignment, type CentralMetric, type CentralRow, type CentralState, type CentralView, type CentralWorkspace} from '@/lib/central-dashboard/data-contract';
import {availableResources, resourceNames, text, workspaceFrom, workspaceUrl, type Copy, type Language, type Resource} from './central-ui';
import {useCentralData, type DenialHandler} from './use-central-data';
import {statusTone} from '@/lib/enterprise-ui/status';
import s from './central-dashboard.module.css';

const messages = {
  loading:['Loading verified data…','যাচাইকৃত তথ্য লোড হচ্ছে…'],
  empty:['No matching records.','কোনো রেকর্ড পাওয়া যায়নি।'],
  denied:['Access denied for this scope.','এই পরিধিতে প্রবেশের অনুমতি নেই।'],
  unavailable:['The source is unavailable.','উৎস থেকে তথ্য পাওয়া যাচ্ছে না।'],
  recordsUnavailable:['The record list is unavailable.','বিস্তারিত রেকর্ডের তালিকা পাওয়া যাচ্ছে না।'],
  signedOut:['Your session has ended. Sign in again.','সেশনের মেয়াদ শেষ হয়েছে। আবার সাইন ইন করুন।'],
  revoked:['This agency is no longer available to you. Select an assigned agency.','এই এজেন্সিতে আপনার আর প্রবেশাধিকার নেই। অর্পিত এজেন্সি নির্বাচন করুন।'],
  unassigned:['No active agency assignments.','কোনো সক্রিয় এজেন্সি বরাদ্দ নেই।'],
} as const;
export function RequestState({state,language,retry}: {state:keyof typeof messages; language:Language; retry?:()=>void}) {
  const Icon=state==='loading'?Clock3:state==='empty'||state==='unassigned'?MinusCircle:CircleAlert;
  return <div className={s.notice} role={state==='denied'||state==='unavailable'||state==='recordsUnavailable'||state==='signedOut'?'alert':'status'}>
    <Icon size={18} aria-hidden="true"/><span>{text(language,messages[state])}</span>
    {state==='signedOut' && <a href="/login">{text(language,['Sign in','সাইন ইন'])}</a>}
    {retry && <button type="button" onClick={retry}>{text(language,['Retry','আবার চেষ্টা করুন'])}</button>}
  </div>;
}
const stateNames:Record<CentralState,Copy> = {
  available:['Available','যাচাইকৃত'],empty:['Verified empty','যাচাই করে খালি পাওয়া গেছে'],
  denied:['Access denied','অনুমতি নেই'],unavailable:['Source unavailable','উৎস অনুপলব্ধ'],
};
const dictionary:Record<string,string> = {
  'passports':'পাসপোর্ট','passport records':'পাসপোর্ট রেকর্ড','visa':'ভিসা','medical':'মেডিকেল','bmet':'বিএমইটি','flight':'ফ্লাইট',
  'iqama':'ইকামা','staff':'কর্মী','staff directory':'কর্মী ডিরেক্টরি','staff members':'কর্মী','tasks':'কাজ','overdue tasks':'মেয়াদ পেরোনো কাজ',
  'pending tasks':'অপেক্ষমাণ কাজ','leads':'লিড','inquiries':'ইনকোয়ারি','documents':'নথি','interviews':'ইন্টারভিউ',
  'receipts':'রিসিট','recorded payments':'জমাকৃত অর্থ','outstanding due':'বকেয়া','active':'সক্রিয়','inactive':'নিষ্ক্রিয়','pending':'অপেক্ষমাণ',
  'new':'নতুন','open':'খোলা','in_progress':'চলমান','in progress':'চলমান','overdue':'মেয়াদ পেরিয়েছে','completed':'সম্পন্ন',
  'blocked':'বাধাগ্রস্ত','waiting_customer':'গ্রাহকের অপেক্ষায়','approved':'অনুমোদিত','rejected':'প্রত্যাখ্যাত',
  'allowed':'অনুমোদিত','denied':'প্রত্যাখ্যাত','suspended':'স্থগিত','revoked':'প্রত্যাহৃত','assigned':'অর্পিত',
};
function sourceText(value:string,lang:Language) {
  if (lang==='bn') return dictionary[value.toLowerCase()]??value;
  const prefixes:Record<string,string> = {'রাউটিং কর্মী':'Routing staff','ফলো-আপ':'Follow-up','ইনকোয়ারি':'Inquiry','রসিদ':'Receipt','লিড':'Lead','রেকর্ড':'Record'};
  const record = /^(রাউটিং কর্মী|ফলো-আপ|ইনকোয়ারি|রসিদ|লিড|রেকর্ড) (#?[0-9].*)$/.exec(value);
  return record ? prefixes[record[1]]+' '+record[2] : value;
}
const metricNames:Record<string,string> = {staff:'Agency routing staff',tasks:'Assigned inquiry follow-ups',leads:'Agency leads',
  inquiries:'Routed inquiries',audit:'Agency audit events',passport:'Passport records',visa:'Recorded visa statuses',medical:'Recorded medical statuses',
  bmet:'Recorded BMET statuses',flight:'Recorded flight details',iqama:'Iqama follow-up records',finance:'Receipts',
  financeReport:'Approved receipt amount',documents:'Document status',interviews:'Interviews',overdue:'Overdue follow-ups',
  outstandingDue:'Verified outstanding due',pending:'Receipts pending approval',medicalFit:'Medical FIT',visaStamped:'Visa stamping',
  bmetPermission:'BMET permission',flightConfirmed:'Confirmed flights'};
function checkedAt(value:string,language:Language) {
  return new Date(value).toLocaleString(language==='bn'?'bn-BD':'en-GB',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Dhaka'});
}
// Overview metrics are grouped by the work they describe; keys outside the map fall into "More".
// Shared by the Central and Agency dashboards (presentation only: labels and values come from each caller).
const metricGroups:{key:string;copy:Copy;keys:string[];prefix?:string}[] = [
  {key:'work',copy:['Work queue','কাজের সারি'],keys:['tasks','today','followupsDueToday','overdue','completedTasks','inquiries','pendingInquiries','awaitingReply','interviews','documents','missingDocuments']},
  {key:'crm',copy:['Leads & CRM','লিড ও সিআরএম'],keys:['leads','newLeads','assignedLeads','convertedLeads','adLeads'],prefix:'leadStatus_'},
  {key:'processing',copy:['Processing records','প্রসেসিং রেকর্ড'],keys:['passport','visa','medical','bmet','flight','iqama']},
  {key:'campaigns',copy:['Campaigns','ক্যাম্পেইন'],keys:['campaigns','campaignAssignedInquiries']},
  {key:'stages',copy:['Processing stages','প্রসেসিং ধাপ'],keys:['medicalFit','visaStamped','bmetPermission','flightConfirmed']},
  {key:'money',copy:['Receipts & dues','রসিদ ও বকেয়া'],keys:['finance','receipts','payments','pending','financeReport','approvedAmount','outstandingDue']},
  {key:'communications',copy:['Communications','যোগাযোগ'],keys:['conversations','notifications','whatsappMessages','messengerMessages','facebookComments','responseMinutes']},
  {key:'activity',copy:['My activity','আমার কার্যক্রম'],keys:['activity','crmActivity','workActivity','communicationActivity']},
  {key:'team',copy:['Team & audit','টিম ও অডিট'],keys:['staff','assignedStaff','team','teamTasks','teamOverdue','teamActivity','teamReport','applicants','pendingInvitations','pendingStaffApprovals','audit']},
  // Audit Center summary
  {key:'auditVolume',copy:['Recorded volume','নথিভুক্ত পরিমাণ'],keys:['auditTotal','auditToday']},
  {key:'auditOutcomes',copy:['Outcomes','ফলাফল'],keys:['auditSucceeded','auditFailed','auditApprovals','auditRejections']},
  {key:'auditSecurity',copy:['Access, workflow & security','প্রবেশাধিকার, ওয়ার্কফ্লো ও নিরাপত্তা'],keys:['auditPermissionChanges','auditRevocations','auditWorkflowChanges','auditSecurityEvents']},
];
const metricIcons:Record<string,LucideIcon> = {staff:UsersRound,tasks:ClipboardList,overdue:CircleAlert,inquiries:MessageSquare,interviews:CalendarCheck,
  documents:FileText,leads:UsersRound,passport:ContactRound,visa:Stamp,medical:Stethoscope,bmet:BadgeCheck,flight:Plane,iqama:IdCard,
  finance:FolderOpen,pending:Hourglass,financeReport:Landmark,outstandingDue:Wallet,audit:History,conversations:MessagesSquare,notifications:Send,
  pendingInvitations:MailPlus,pendingStaffApprovals:UserCheck,medicalFit:HeartPulse,visaStamped:Stamp,bmetPermission:BadgeCheck,flightConfirmed:PlaneTakeoff,
  activity:Activity,missingDocuments:FileWarning,receipts:Receipt,payments:Banknote,approvedAmount:Landmark,team:UsersRound,teamTasks:ClipboardList,
  teamOverdue:CircleAlert,teamActivity:Activity,teamReport:ChartColumn,applicants:UserPlus,
  newLeads:UserPlus,assignedLeads:UserCheck,convertedLeads:BadgeCheck,adLeads:Megaphone,today:CalendarCheck,followupsDueToday:CalendarCheck,completedTasks:CircleCheck,
  pendingInquiries:Hourglass,awaitingReply:MessageCircleReply,campaigns:Megaphone,campaignAssignedInquiries:Target,whatsappMessages:MessageCircle,
  messengerMessages:MessagesSquare,facebookComments:MessageSquare,responseMinutes:Timer,crmActivity:Activity,workActivity:Activity,communicationActivity:Activity,assignedStaff:UsersRound,
  auditTotal:History,auditToday:CalendarCheck,auditSucceeded:CircleCheck,auditFailed:CircleAlert,auditApprovals:BadgeCheck,auditRejections:CircleX,
  auditPermissionChanges:ShieldCheck,auditRevocations:ShieldOff,auditWorkflowChanges:Workflow,auditSecurityEvents:ShieldAlert,
  wfTotal:ClipboardList,wfMine:UserCheck,wfPending:Hourglass,wfOverdue:CircleAlert,wfCompleted:CircleCheck};
const prefixedIcons:[string,LucideIcon][] = [['leadStatus_',Tag]];
const metricTones:Record<string,string> = {overdue:'danger',teamOverdue:'danger',missingDocuments:'danger',pending:'warning',outstandingDue:'warning',pendingInvitations:'warning',pendingStaffApprovals:'warning',
  pendingInquiries:'warning',awaitingReply:'warning',today:'warning',followupsDueToday:'warning',completedTasks:'success',convertedLeads:'success',
  finance:'success',receipts:'success',payments:'success',financeReport:'success',approvedAmount:'success',audit:'info',staff:'info',assignedStaff:'info',conversations:'info',notifications:'info',
  whatsappMessages:'info',messengerMessages:'info',facebookComments:'info',responseMinutes:'info',activity:'info',crmActivity:'info',workActivity:'info',communicationActivity:'info',teamActivity:'info',teamReport:'info',
  newLeads:'violet',assignedLeads:'violet',adLeads:'violet',
  wfMine:'info',wfPending:'warning',wfOverdue:'danger',wfCompleted:'success',
  auditToday:'info',auditSucceeded:'success',auditFailed:'danger',auditApprovals:'success',auditRejections:'danger',auditPermissionChanges:'violet',auditRevocations:'warning',auditSecurityEvents:'danger',
  leads:'violet',passport:'violet',visa:'violet',medical:'violet',bmet:'violet',flight:'violet',iqama:'violet'};
export type MetricPresentation = {label:string;value:string|null;unit?:string|null;stateLabel:string;source?:ReactNode};
type MetricLike = {key:string;state:CentralState};
function MetricTile({metricKey,state,view,compact=false}: {metricKey:string;state:CentralState;view:MetricPresentation;compact?:boolean}) {
  const Icon = metricIcons[metricKey] ?? prefixedIcons.find(([prefix])=>metricKey.startsWith(prefix))?.[1] ?? Gauge;
  if (compact) return <div data-state={state}><dt>{view.label}</dt><dd className={s.metricState}>{view.stateLabel}</dd></div>;
  return <div data-state={state} data-tone={metricTones[metricKey]??(metricKey.startsWith('leadStatus_')?'violet':'accent')}>
    <dt><span className={s.metricIcon} aria-hidden="true"><Icon size={18}/></span><span>{view.label}</span></dt>
    <dd>{view.value !== null ? <><strong>{view.value}</strong>{view.unit&&<small>{view.unit}</small>}</> : <span aria-hidden="true">—</span>}</dd>
    <dd className={s.metricState}>{view.stateLabel}</dd>
    {view.source && <dd className={s.metricSource}>{view.source}</dd>}
  </div>;
}
/** Metric tiles; `grouped` renders the overview layout (domain groups + one strip for denied metrics). */
export function MetricGrid<M extends MetricLike>({metrics,language,present,grouped=false}: {metrics:M[];language:Language;present:(m:M)=>MetricPresentation;grouped?:boolean}) {
  const tile=(m:M,compact=false)=><MetricTile key={m.key} metricKey={m.key} state={m.state} view={present(m)} compact={compact}/>;
  if (!grouped) return <dl className={s.metrics+' '+s.metricsRich}>{metrics.map(m=>tile(m))}</dl>;
  const shown = metrics.filter(m=>m.state!=='denied'), denied = metrics.filter(m=>m.state==='denied');
  const inGroup = (g:{keys:string[];prefix?:string},key:string)=>g.keys.includes(key) || (g.prefix!==undefined && key.startsWith(g.prefix));
  const groups = metricGroups.map(g=>({...g,items:[...g.keys.flatMap(k=>shown.filter(m=>m.key===k)),...shown.filter(m=>g.prefix!==undefined && m.key.startsWith(g.prefix))]})).filter(g=>g.items.length>0);
  const rest = shown.filter(m=>!metricGroups.some(g=>inGroup(g,m.key)));
  if (rest.length) groups.push({key:'more',copy:['More','অন্যান্য'],keys:[],items:rest});
  return <div className={s.metricGroups}>
    {groups.map(g=><section key={g.key} className={s.metricGroup} aria-labelledby={'metrics-'+g.key}>
      <h3 id={'metrics-'+g.key}>{text(language,g.copy)}<span>{g.items.length}</span></h3>
      <dl className={s.metrics+' '+s.metricsRich}>{g.items.map(m=>tile(m))}</dl>
    </section>)}
    {denied.length>0 && <section className={s.metricGroup} data-denied="true" aria-labelledby="metrics-denied">
      <h3 id="metrics-denied">{text(language,['Not in your permissions','আপনার অনুমতির বাইরে'])}<span>{denied.length}</span></h3>
      <dl className={s.metricsDenied}>{denied.map(m=>tile(m,true))}</dl>
    </section>}
  </div>;
}
export function formatMetricValue(value:number|string|null,state:CentralState,language:Language):string|null {
  if (!(state==='available'||state==='empty') || value===null) return null;
  return typeof value==='number' ? value.toLocaleString(language==='bn'?'bn-BD':'en-GB') : value;
}
export function reportSource(asOf:string|null|undefined,language:Language):ReactNode {
  return <><span>{text(language,['Agency report','এজেন্সির রিপোর্ট'])}</span>
    {asOf && Number.isFinite(Date.parse(asOf))
      ? <time dateTime={asOf}>{checkedAt(asOf,language)} · {text(language,['Dhaka','ঢাকা'])}</time>
      : <span>{text(language,['Report time unavailable','রিপোর্টের সময় পাওয়া যায়নি'])}</span>}</>;
}
function MetricCards({metrics,language,grouped=false}: {metrics:CentralMetric[];language:Language;grouped?:boolean}) {
  return <MetricGrid metrics={metrics} language={language} grouped={grouped} present={m=>({
    label: language==='en' ? metricNames[m.key]??m.label : sourceText(m.label,language),
    value: formatMetricValue(m.value,m.state,language), unit:m.unit, stateLabel:text(language,stateNames[m.state]),
    source: m.source==='agency-report' ? reportSource(m.asOf,language) : undefined,
  })}/>;
}

type RecordFilter = {q:string;status:string;page:number;resource?:Resource};
export const initialFilter:RecordFilter = {q:'',status:'',page:0};
export type {RecordFilter};

function Filters({filter,apply,language,section}: {filter:RecordFilter;apply:(s:RecordFilter)=>void;language:Language;section:CentralView}) {
  const [q,setQuery] = useState(filter.q), [status,setStatus] = useState(filter.status);
  function submit(e:FormEvent) {e.preventDefault();apply({...filter,page:0,q:q.trim(),status:status.trim()});}
  return <form className={s.filters} onSubmit={submit}>
    <label>{text(language,['Search records','রেকর্ড খুঁজুন'])}<input type="search" maxLength={80} value={q} onChange={e=>setQuery(e.target.value)}/></label>
    <label>{text(language,['Status','অবস্থা'])}{section==='tasks' ? <select value={status} onChange={e=>setStatus(e.target.value)}>
      <option value="">{text(language,['All statuses','সব অবস্থা'])}</option>
      <option value="overdue">{text(language,['Overdue','মেয়াদ পেরিয়েছে'])}</option>
      {taskStatuses.filter(v=>v!=='completed').map(v=><option key={v} value={v}>{sourceText(v,language)}</option>)}
    </select> : <input maxLength={40} value={status} placeholder={text(language,['All statuses','সব অবস্থা'])} onChange={e=>setStatus(e.target.value)}/>}</label>
    <button type="submit">{text(language,['Apply filters','ফিল্টার প্রয়োগ'])}</button>
    {(filter.q || filter.status) && <button type="button" onClick={()=>{setQuery('');setStatus('');apply({...filter,page:0,q:'',status:''});}}>
      {text(language,['Clear','মুছুন'])}</button>}
  </form>;
}

export type TaskResult = 'saved' | 'conflict' | 'paused' | 'denied' | 'uncertain';
export const taskMessages:Record<TaskResult,Copy> = {
  saved:['Task status saved.','কাজের অবস্থা সংরক্ষিত হয়েছে।'],
  conflict:['The task changed. Review its current status before trying again.','কাজটি বদলেছে। আবার চেষ্টা করার আগে বর্তমান অবস্থা যাচাই করুন।'],
  paused:['Task updates are paused in this workspace.','এই কর্মক্ষেত্রে কাজ হালনাগাদ বন্ধ আছে।'],
  denied:['The task update was denied. Access has been checked again.','কাজটি হালনাগাদের অনুমতি পাওয়া যায়নি। প্রবেশাধিকার আবার যাচাই করা হয়েছে।'],
  uncertain:['The update could not be confirmed. Check the refreshed record.','পরিবর্তন নিশ্চিত করা যায়নি। হালনাগাদ রেকর্ডটি যাচাই করুন।'],
};
function TaskStatus({row,agencyId,language,done}: {row:CentralRow;agencyId:string;language:Language;done:(s:TaskResult)=>void}) {
  const action = row.action;
  const [next,setNext] = useState(action?.current??'');
  const [review,setReview] = useState(false);
  const [busy,setBusy] = useState(false);
  if (!action || action.kind!=='status') return null;
  const target = {agency:agencyId,id:row.id,status:next,expected:action.revision,version:action.version,confirmed:true};
  async function save() {
    if (busy || !review || !action?.options.includes(next) || next===action.current) return;
    setBusy(true);
    try {
      const res = await fetch('/api/central/tasks/status',{method:'POST',credentials:'same-origin',
        headers:{'content-type':'application/json'},body:JSON.stringify(target)});
      const value = await res.json();
      if (res.ok && value.ok===true && value.id===row.id && value.agencyId===agencyId && value.status===next) done('saved');
      else if (res.status===409) done('conflict');
      else if (res.status===401 || res.status===403) done(value.error==='CENTRAL_WRITES_PAUSED'?'paused':'denied');
      else done('uncertain');
    } catch {done('uncertain');}
    finally {setBusy(false);}
  }
  if (review) return <div className={s.taskConfirm} role="group" aria-label={text(language,['Confirm task status','কাজের অবস্থা নিশ্চিত করুন'])}>
    <p><strong>{sourceText(row.label,language)}</strong> · {sourceText(action.current,language)} → {sourceText(next,language)}</p>
    <div><button type="button" disabled={busy} onClick={save}>{text(language,['Confirm status change','পরিবর্তন নিশ্চিত করুন'])}</button>
      <button type="button" disabled={busy} onClick={()=>setReview(false)}>{text(language,['Cancel','বাতিল'])}</button></div></div>;
  return <div className={s.taskConfirm}>
    <label>{text(language,['Task status','কাজের অবস্থা'])} <select value={next} onChange={e=>setNext(e.target.value)}>
      <option value={action.current} disabled>{sourceText(action.current,language)}</option>
      {action.options.filter(status=>status!==action.current).map(status=><option key={status} value={status}>{sourceText(status,language)}</option>)}</select></label>
    <div><button disabled={next===action.current} onClick={()=>setReview(true)}>{text(language,['Review change','পরিবর্তন পর্যালোচনা'])}</button></div></div>;
}
function Records({workspace,language,canEdit,done}: {workspace:CentralWorkspace;language:Language;canEdit:boolean;done:(s:TaskResult)=>void}) {
  return <ul className={s.records+' '+s.recordsDense}>{workspace.rows.map(row=><li key={row.id}>
    <div className={s.rowHeading}><strong>{sourceText(row.label,language)}</strong>{row.detail&&<p>{sourceText(row.detail,language)}</p>}</div>
    <div className={s.rowMeta}>{row.assignee&&<small>{text(language,['Assigned to','দায়িত্বে'])} · {row.assignee}</small>}
      {row.updatedAt&&<small>{text(language,['Updated','হালনাগাদ'])} · {checkedAt(row.updatedAt,language)}</small>}</div>
    <span className={s.rowStatus} data-tone={statusTone(row.status)}>{sourceText(row.status,language)}</span>
    {workspace.view==='tasks' && canEdit && row.action && <TaskStatus key={[row.id,row.action.revision,row.action.version].join(':')} row={row} agencyId={workspace.agencyId} language={language} done={done}/>}
  </li>)}</ul>;
}

function ComparisonCard({assignment,language,revision,denied}: {assignment:CentralAssignment;language:Language;revision:number;denied:DenialHandler}) {
  const permitted = assignment.permissions.includes('report.view');
  const url = permitted ? workspaceUrl(assignment.agencyId,'overview',0,'','',undefined,true) : null;
  const result = useCentralData(url,revision,denied);
  const data = result?.status===200 ? workspaceFrom(result.data,assignment.agencyId,'overview') : null;
  return <article className={s.comparisonCard}><h3>{assignment.name}</h3>
    {!permitted ? <RequestState language={language} state="denied"/> : !result ? <RequestState language={language} state="loading"/> :
      !data ? <RequestState language={language} state={result.status===403?'denied':'unavailable'}/> :
        <>{data.metrics.length>0 && <MetricCards language={language} metrics={data.metrics}/>}
          {data.state!=='available' && <RequestState state={data.state} language={language}/>}
          <small>{text(language,['Checked in Dhaka time','ঢাকা সময়ে যাচাই'])} · {checkedAt(data.asOf,language)}</small></>}
  </article>;
}
export function AgencyComparison({assignments,language,revision,denied}: {assignments:CentralAssignment[];language:Language;revision:number;denied:DenialHandler}) {
  return <div className={s.comparison}>{assignments.map(a=><ComparisonCard key={a.agencyId} assignment={a} language={language} revision={revision} denied={denied}/>)}</div>;
}

export function AgencySection({assignment,section,language,revision,denied,refresh,filter,apply,done}: {
  assignment:CentralAssignment;section:CentralView;language:Language;revision:number;denied:DenialHandler;refresh:()=>void;
  filter:RecordFilter;apply:(next:RecordFilter)=>void;done:(outcome:TaskResult)=>void;
}) {
  const choices = availableResources(section,assignment.permissions);
  const resource = filter.resource && choices.includes(filter.resource) ? filter.resource : choices[0];
  const url = workspaceUrl(assignment.agencyId,section,filter.page,filter.q,filter.status,resource);
  const result = useCentralData(url,revision,denied);
  const data = result?.status===200 ? workspaceFrom(result.data,assignment.agencyId,section,resource,filter.page) : null;
  return <section className={s.sectionBody}>
    {(choices.length>0 || section!=='overview') && <div className={s.toolbar}>
      {choices.length>0 && <label className={s.resource}>{text(language,['Record type','রেকর্ডের ধরন'])}
        <select value={resource} onChange={e=>apply({...initialFilter,resource:e.target.value as Resource})}>
          {choices.map(k=><option key={k} value={k}>{text(language,resourceNames[k])}</option>)}</select></label>}
      {section!=='overview' && <Filters key={resource??section} section={section} filter={filter} apply={apply} language={language}/>}
    </div>}
    {!result ? <RequestState state="loading" language={language}/> : !data ? <RequestState language={language}
      state={result.status===401?'signedOut':result.status===403?'denied':'unavailable'} retry={refresh}/> :
      <><div className={s.checked}><Clock3 aria-hidden="true" size={15}/>{text(language,['Checked in Dhaka time','ঢাকা সময়ে যাচাই'])} · {checkedAt(data.asOf,language)}</div>
        {data.metrics.length>0 && <MetricCards metrics={data.metrics} language={language} grouped={section==='overview'}/>}
        {data.state!=='available' && <RequestState state={data.state==='unavailable' && section!=='overview'?'recordsUnavailable':data.state} language={language} retry={data.state==='unavailable'?refresh:undefined}/>}
        {(section==='finance' || (section==='tasks' && !data.rows.some(row=>row.action))) &&
          <p className={s.checked}>{text(language,['Read-only workspace view','এই তালিকায় শুধু দেখার অনুমতি'])}</p>}
        {data.rows.length>0 && <Records workspace={data} language={language} canEdit={assignment.permissions.includes('staff.task.edit')} done={done}/>}
        {section!=='overview' && (data.hasMore || filter.page>0) && <nav className={s.pager} aria-label={text(language,['Pagination','পৃষ্ঠা নির্বাচন'])}>
          <button disabled={filter.page===0} onClick={()=>apply({...filter,page:filter.page-1})}>{text(language,['Previous','আগের পৃষ্ঠা'])}</button>
          <span>{text(language,['Page','পৃষ্ঠা'])} {filter.page+1}</span>
          <button disabled={!data.hasMore} onClick={()=>apply({...filter,page:filter.page+1})}>{text(language,['Next','পরের পৃষ্ঠা'])}</button>
        </nav>}
      </>}
  </section>;
}
