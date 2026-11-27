'use client';
import {SlidersHorizontal} from 'lucide-react';
import AgencyAccordion,{useAgencyLabel} from '@/components/master-dashboard/AgencyAccordion';
import {useAgencyManagement} from '@/components/master-dashboard/AgencyManagement';
import {useAgencyCommunicationObservation} from '@/components/master-dashboard/AgencyCommunicationObservation';
import {useEffect,useRef,useState} from 'react';
import {routingReason} from '@/lib/lead-routing/routing-status';
import s from './routing.module.css';
import widgets from './operations-widgets.module.css';

type Agency={id:string;name:string;receiving:boolean;approved:boolean;connectionVerified:boolean;staffGap?:string|null};
type Topic={id:string;country:string;work:string;bn:string;en:string;published:boolean;agencies:string[];revision:string};
type Member={id:string;agency:string;name:string|null;source:'live_crm'|'declared_duty';available:boolean;start:string|null;end:string|null;capacity:number|null;revision:string;topicMode:'all'|'selected';topics:string[]};
type StaffTopic={id:string;country:string;title:string;published:boolean};
type Setup={agencies:Agency[];topics:Topic[];staff:Member[];staffTopics:StaffTopic[]};
type BasicMember=Pick<Member,'id'|'agency'|'name'|'source'|'available'|'start'|'end'> & {revision?:string};
type BasicSetup={mode:'basic';agencies:Pick<Agency,'id'|'name'>[];topics:Topic[];staff:BasicMember[]};
type Values=Record<string,unknown>;
type Change={field:string;before:unknown;after:unknown};
type Preview={request:Values;subject:string;changes:Change[]};
type Review=(request:Values,subject:string,before:Values,after:Values)=>void;
type HistoryRow={id:string;at:string;actor:string;actorName:string|null;action:string;resource:string;before:Values;after:Values};
type HistoryPage={items:HistoryRow[];next:string|null};
export type RoutingSetupTarget={section:'coverage'|'duty'|'history';agency?:string|null;topic?:string|null;country?:string|null;work?:string|null;staff?:string|null};

const path='/api/admin/communication/setup';
const fields:Record<string,string>={
  en:'English title',bn:'বাংলা শিরোনাম',published:'Topic published',agencies:'Agency coverage',
  receiving:'Intake',source:'Availability source',available:'Available for assignment',
  start:'Shift starts · Dhaka',end:'Shift ends · Dhaka',capacity:'Maximum open leads',
  topicMode:'Staff topic eligibility',topics:'Approved topics',
};
const actions:Record<string,string>={
  information_topic:'Inquiry topic and agency coverage',staff_duty:'Staff duty',staff_capacity:'Staff capacity',
  staff_topics:'Staff topic eligibility',agency_receiving:'Agency intake',staff_receiving:'Staff intake',
};
const dhakaInput=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Dhaka',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const dhakaDisplay=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Dhaka',dateStyle:'medium',timeStyle:'medium'});
function localTime(value:string|null) {return value?dhakaInput.format(new Date(value)).replace(' ','T'):'';}
function changes(before:Values,after:Values):Change[] {
  function comparable(key:string,value:unknown) {
    if (Array.isArray(value)) return JSON.stringify([...value].sort());
    if ((key==='start'||key==='end') && typeof value==='string') return Date.parse(value);
    return value;
  }
  return Object.keys(fields).filter(key=>key in after && comparable(key,before[key])!==comparable(key,after[key]))
    .map(field=>({field,before:before[field],after:after[field]}));
}
function label(field:string,value:unknown,data:Setup|null) {
  if (Array.isArray(value)) return value.map(id=>field==='agencies' ? data?.agencies.find(a=>a.id===id)?.name??id :
    data?.staffTopics.find(t=>t.id===id)?.title??id).join(', ') || 'None';
  if (value===null || value===undefined) return field==='capacity'?'No configured limit':'—';
  if (typeof value==='boolean') return value?'Yes':'No';
  if (field==='start'||field==='end') return dhakaDisplay.format(new Date(String(value)));
  if (field==='source') return value==='live_crm'?'Current CRM eligibility':'Scheduled shift';
  if (field==='topicMode') return value==='all'?'All agency-covered topics':'Selected topics';
  return String(value);
}
function Difference({rows,data}:{rows:Change[];data:Setup|null}) {
  return <ul>{rows.map(row=><li key={row.field}><strong>{fields[row.field]}</strong>{' · '}
    {label(row.field,row.before,data)} → {label(row.field,row.after,data)}</li>)}</ul>;
}
async function responseMessage(response:Response) {
  const body=await response.json().catch(()=>null);
  if (body?.error==='ROUTING_SCHEMA_UNAVAILABLE') return 'The routing database migration is unavailable in this environment.';
  if (body?.error==='ROUTING_DATABASE_UNAVAILABLE') return 'The central routing database could not complete the request.';
  if (body?.error==='CENTRAL_PROJECT_REQUIRED') return 'The central database connection is unavailable.';
  if (body?.error==='ROUTING_SETUP_PAUSED') return 'Rule editing is paused.';
  if (response.status===401||response.status===403) return 'The current session lacks Master access for this action.';
  if (response.status===404) return 'The routing editor is disabled in this environment.';
  if (response.status===409) return 'Another administrator changed this rule. Review the refreshed values.';
  if (response.status===400) return 'Check the selected topic, capacity and shift dates.';
  return 'The routing service could not complete the request (HTTP '+response.status+').';
}

function TopicEditor({topic,agencies,disabled,review}:{topic:Topic;agencies:Agency[];disabled:boolean;review:Review}) {
  return <form onSubmit={event=>{
    event.preventDefault();
    const form=new FormData(event.currentTarget);
    const values={bn:String(form.get('bn')).trim(),en:String(form.get('en')).trim(),published:form.has('published'),agencies:form.getAll('agencies')};
    review({action:'topic',id:topic.id,revision:topic.revision,...values},topic.country+' · '+topic.en,topic,values);
  }}><fieldset disabled={disabled}><legend>{topic.country} · {topic.work}</legend>
    <label>Public title · বাংলা <input name="bn" defaultValue={topic.bn} required maxLength={180}/></label>
    <label>Public title · English <input name="en" defaultValue={topic.en} required maxLength={180}/></label>
    <label><input name="published" type="checkbox" defaultChecked={topic.published}/> Publish inquiry topic</label>
    <fieldset><legend>Agencies covering this inquiry</legend>{agencies.map(a=>
      <label key={a.id}><input type="checkbox" name="agencies" value={a.id} defaultChecked={topic.agencies.includes(a.id)}/> {a.name}</label>)}</fieldset>
    {!disabled&&<button>Review topic and coverage changes</button>}
  </fieldset></form>;
}

function DutyEditor({member,disabled,review}:{member:Pick<Member,'id'|'agency'|'name'|'source'|'available'|'start'|'end'|'revision'> & {capacity?:number|null};disabled:boolean;review:Review}) {
  const [source,setSource]=useState(member.source),[available,setAvailable]=useState(member.available);
  return <form onSubmit={event=>{
    event.preventDefault();
    const form=new FormData(event.currentTarget);
    const shift=(key:'start'|'end')=>{
      const value=form.get(key);
      if (source!=='declared_duty'||typeof value!=='string'||!value) return null;
      if (value===localTime(member[key])) return member[key];
      return new Date(value+':00+06:00').toISOString();
    };
    const values={source,available,start:shift('start'),end:shift('end'),...('capacity' in member ? {capacity:form.get('capacity')===''?null:Number(form.get('capacity'))} : {})};
    review({action:'duty',agency:member.agency,staff:member.id,revision:member.revision,...values},member.name??'Staff '+member.id,member,values);
  }}><fieldset disabled={disabled}><legend>{member.name ? member.name+' · ' : 'Staff · '}{member.id}</legend>
    <label>Availability source <select value={source} onChange={e=>setSource(e.target.value as Member['source'])}>
      <option value="live_crm">Current CRM eligibility</option><option value="declared_duty">Scheduled shift</option>
    </select></label>
    <label><input type="checkbox" checked={available} onChange={e=>setAvailable(e.target.checked)}/> Available for new inquiries</label>
    {source==='declared_duty'&&<><label>Shift starts · Dhaka <input type="datetime-local" name="start" required={available} defaultValue={localTime(member.start)}/></label>
      <label>Shift ends · Dhaka <input type="datetime-local" name="end" required={available} defaultValue={localTime(member.end)}/></label></>}
    {'capacity' in member && <label>Maximum open leads <input type="number" name="capacity" min={0} max={2147483647} step={1}
      defaultValue={member.capacity??''} placeholder="No configured limit"/></label>}
    {!disabled&&<button>Review duty and capacity changes</button>}
  </fieldset></form>;
}

function StaffTopicEditor({member,topics,disabled,review}:{member:Member;topics:StaffTopic[];disabled:boolean;review:Review}) {
  const [mode,setMode]=useState(member.topicMode),[selected,setSelected]=useState(member.topics);
  return <form onSubmit={event=>{
    event.preventDefault();
    const topics=mode==='all'?[]:selected;
    review({action:'staff_topics',agency:member.agency,staff:member.id,revision:member.revision,mode,topics},
      member.name??'Staff '+member.id,member,{topicMode:mode,topics});
  }}><fieldset disabled={disabled}><legend>Inquiry topics for {member.name || 'Staff '+member.id}</legend>
    <label>Staff can receive <select value={mode} onChange={e=>setMode(e.target.value as Member['topicMode'])}>
      <option value="all">All topics covered by this agency</option><option value="selected">Selected topics only</option>
    </select></label>
    {mode==='selected'&&<fieldset><legend>Approved topics</legend>{topics.map(t=>
      <label key={t.id}><input type="checkbox" checked={selected.includes(t.id)} onChange={event=>{
        const checked=event.target.checked;
        setSelected(current=>checked?[...current,t.id]:current.filter(id=>id!==t.id));
      }}/> {t.country} · {t.title}{!t.published&&' · Hidden'}</label>)}
      {selected.length===0&&<p>With no topics selected, this Staff member will receive no new inquiries.</p>}
    </fieldset>}
    {!disabled&&<button>Review staff topic changes</button>}
  </fieldset></form>;
}

function RuleHistory({data}:{data:Setup|null}) {
  const [open,setOpen]=useState(false),[page,setPage]=useState<HistoryPage|null>(null);
  const [before,setBefore]=useState<string|null>(null),[revision,refresh]=useState(0),[error,setError]=useState('');
  useEffect(()=>{
    if (!open) return;
    const abort=new AbortController();
    async function load() {
      try {
        const query=new URLSearchParams({view:'history'});
        if (before) query.set('before',before);
        const res=await fetch(path+'?'+query,{cache:'no-store',signal:abort.signal});
        if (!res.ok) throw Error(await responseMessage(res));
        const next=await res.json();
        if (!Array.isArray(next?.items)) throw Error('The routing service returned an unreadable history.');
        if (!abort.signal.aborted) {setPage(next);setError('');}
      } catch (cause) {if(!abort.signal.aborted){setPage(null);setError(cause instanceof Error?cause.message:'Could not load rule history.');}}
    }
    void load();
    return ()=>abort.abort();
  },[open,before,revision]);
  function navigate(cursor:string|null) {setPage(null);setError('');setBefore(cursor);refresh(n=>n+1);}
  return <details data-rule-history onToggle={e=>setOpen(e.currentTarget.open)}><summary>Routing rule history</summary>
    {open&&<>{error?<p role="alert">{error} <button type="button" onClick={()=>navigate(before)}>Retry</button></p>:
      !page?<p role="status">Loading rule history…</p>:<>
      <ol>{page.items.map(row=><li key={row.id}>
        <strong>{actions[row.action]??row.action} · {row.resource}</strong> · {dhakaDisplay.format(new Date(row.at))} (Dhaka)
        <div>{row.actorName?row.actorName+' · ':''}{row.actor}</div>
        <Difference rows={changes(row.before,row.after)} data={data}/>
      </li>)}</ol>
      {!page.items.length&&<p>No rule changes recorded for this page.</p>}
      {before&&<button type="button" onClick={()=>navigate(null)}>Latest changes</button>}
      {page.next&&<button type="button" onClick={()=>navigate(page.next)}>Older changes</button>}
    </>}</>}
  </details>;
}

function RoutingOverview({data,scope,topic}:{data:Setup|null;scope:string;topic:string}) {
  const translate=useAgencyLabel();
  const observation=useAgencyCommunicationObservation();
  const directory=useAgencyManagement()?.agencyDirectory?.agencies;
  const selectedTopic=data?.topics.find(t=>t.id===topic);
  const staff=data?.staff.filter(m=>scope==='all'||m.agency===scope);
  const agencies=data?.agencies.filter(a=>scope==='all'||a.id===scope);
  const pending=observation?.scope===scope?observation.unassigned:null;
  const stages=[['অনুসন্ধান','Inquiry'],['এজেন্সি নির্বাচন','Agency Match'],['স্টাফ বরাদ্দ','Staff Assign'],['দায়িত্ব','Ownership'],['ফলো-আপ','Follow-up']] as const;
  return <section className={widgets.section} aria-label={translate(['বরাদ্দের ধাপ','Assignment pipeline'])}>
    <ol className={widgets.pipeline}>{stages.map((stage,i)=><li key={stage[1]}><span>{i+1}</span>{translate(stage)}</li>)}</ol>
    <p>{translate(['বরাদ্দের অপেক্ষায়','Pending assignments'])} · <strong>{pending??translate(['হিসাব পাওয়া যায়নি','Count unavailable'])}</strong></p>
    {!data&&observation?.scope===scope&&observation.agencies.size>0&&<div className={widgets.table}><table>
      <caption>{translate(['এজেন্সি ও তালিকাভুক্ত স্টাফ','Agency and staff roster'])}</caption>
      <thead><tr><th>{translate(['এজেন্সি','Agency'])}</th><th>{translate(['সংযোগ যাচাই','Connection verification'])}</th><th>{translate(['তালিকাভুক্ত স্টাফ','Listed staff'])}</th></tr></thead>
      <tbody>{Array.from(observation.agencies,([id,row])=><tr key={id}>
        <th scope="row">{directory?.find(a=>a.id===id)?.name??id}</th>
        <td>{row.verified===null?'—':row.verified?translate(['যাচাইকৃত','Verified']):translate(['যাচাই হয়নি','Unverified'])}</td>
        <td>{row.roster??'—'}</td></tr>)}</tbody></table></div>}
    {data&&agencies&&staff&&<>
      <div className={widgets.table}><table><caption>{translate(['এজেন্সির রাউটিং অবস্থা','Agency routing eligibility'])}</caption>
        <thead><tr><th>Agency</th><th>Intake</th><th>Eligibility checks</th>{selectedTopic&&<th>Selected topic</th>}</tr></thead>
        <tbody>{agencies.map(a=><tr key={a.id}><th scope="row">{a.name}</th><td>{a.receiving?'On':'Off'}</td>
          <td>{!a.approved?'Approval pending':!a.connectionVerified?'Connection unverified':a.staffGap?routingReason(a.staffGap):a.staffGap===null?'No staff eligibility gap reported':'Staff eligibility unavailable'}</td>
          {selectedTopic&&<td>{selectedTopic.agencies.includes(a.id)?'Covered':'Outside coverage'}</td>}</tr>)}</tbody></table></div>
      <div className={widgets.table}><table><caption>{translate(['স্টাফের ডিউটি ও যোগ্যতা','Staff duty and topic eligibility'])}</caption>
        <thead><tr><th>Staff</th><th>Agency</th><th>Duty setting</th><th>Topics</th><th>Capacity</th></tr></thead>
        <tbody>{staff.map(m=><tr key={m.agency+'/'+m.id}><th scope="row">{m.name||m.id}</th>
          <td>{agencies.find(a=>a.id===m.agency)?.name??m.agency}</td>
          <td>{m.available?'Enabled':'Paused'}<small>{m.source==='live_crm'?'Current CRM eligibility':'Scheduled shift'}</small>
            {m.source==='declared_duty'&&m.start&&m.end&&<small>{localTime(m.start)} – {localTime(m.end)} · Dhaka</small>}</td>
          <td>{m.topicMode==='all'?'All covered topics':m.topics.length+' selected'}</td><td>{m.capacity??'No configured limit'}</td></tr>)}</tbody></table></div>
      {!staff.length&&<p>No staff are listed for this scope.</p>}
    </>}
  </section>;
}

function BasicRoutingSetup({data,scope,canEdit,locked,review}:{data:BasicSetup;scope:string;canEdit:boolean;locked:boolean;review:Review}) {
  const [selected,setSelected]=useState('');
  const label=useAgencyLabel();
  const agencies=data.agencies.filter(a=>scope==='all'||a.id===scope);
  const name=(id:string)=>agencies.find(a=>a.id===id)?.name??id;
  const topics=data.topics.filter(t=>scope==='all'||t.agencies.includes(scope));
  const staff=data.staff.filter(m=>scope==='all'||m.agency===scope);
  const member=staff.find(row=>row.agency+'/'+row.id===selected);
  return <section className={widgets.section}>
    <p role="status">{label(['বিস্তারিত যোগ্যতা, স্টাফের বিষয় ও ধারণক্ষমতার রিপোর্ট পাওয়া যাচ্ছে না।',
      'Detailed eligibility, staff topic rules and capacity are unavailable.'])}</p>
    <div className={widgets.table}><table><caption>{label(['অনুসন্ধানের বিষয় ও এজেন্সি','Inquiry topics and agency coverage'])}</caption>
      <thead><tr><th>{label(['দেশ','Country'])}</th><th>{label(['কাজ ও বিষয়','Work and topic'])}</th><th>{label(['এজেন্সি','Agencies'])}</th></tr></thead>
      <tbody>{topics.map(t=><tr key={t.id}><td>{t.country}</td><th scope="row">{t.work} · {label([t.bn,t.en])}</th><td>{t.agencies.map(name).join(', ')||'—'}</td></tr>)}</tbody>
    </table></div>{!topics.length&&<p>{label(['এই পরিসরে কোনো বিষয় নেই।','No topics in this scope.'])}</p>}
    <div className={widgets.table}><table><caption>{label(['স্টাফের ডিউটি সেটিংস','Staff duty settings'])}</caption>
      <thead><tr><th>Staff</th><th>{label(['এজেন্সি','Agency'])}</th><th>{label(['ডিউটি সেটিং','Duty setting'])}</th><th>{label(['উৎস','Source'])}</th></tr></thead>
      <tbody>{staff.map(m=><tr key={m.agency+'/'+m.id}><th scope="row">{m.name||m.id}</th><td>{name(m.agency)}</td>
        <td>{m.available?label(['চালু','Enabled']):label(['বিরত','Paused'])}</td><td>{m.source==='live_crm'?'CRM':label(['ঘোষিত শিফট','Declared shift'])}</td></tr>)}</tbody>
    </table></div>{!staff.length&&<p>{label(['এই পরিসরে তালিকাভুক্ত স্টাফ নেই।','No listed staff in this scope.'])}</p>}
    {canEdit&&staff.some(row=>isEditableDuty(row))&&<label>{label(['স্টাফের ডিউটি সম্পাদনা','Edit staff duty'])}
      <select value={selected} disabled={locked} onChange={event=>setSelected(event.target.value)}>
        <option value="">{label(['স্টাফ বেছে নিন','Select staff'])}</option>
        {staff.filter(isEditableDuty).map(row=><option key={row.agency+'/'+row.id} value={row.agency+'/'+row.id}>{name(row.agency)} · {row.name||row.id} · #{row.id}</option>)}
      </select></label>}
    {canEdit&&member&&isEditableDuty(member)&&<DutyEditor key={member.agency+'/'+member.id+'/'+member.revision}
      member={{id:member.id,agency:member.agency,name:member.name,revision:member.revision,available:member.available,source:member.source,start:member.start,end:member.end}}
      disabled={locked} review={review}/>}
  </section>;
}

function isEditableDuty(member:BasicMember):member is BasicMember & {revision:string} {
  return typeof member.revision==='string' && /^[a-f0-9]{64}$/.test(member.revision) &&
    [member.start,member.end].every(value=>value===null || (typeof value==='string' && Number.isFinite(Date.parse(value))));
}

export default function RoutingSetup({canEdit,target,scope='all'}:{canEdit:boolean;target?:RoutingSetupTarget|null;scope?:string}) {
  const label = useAgencyLabel();
  const embedded=!!useAgencyManagement();
  const [open,setOpen]=useState(embedded),[data,setData]=useState<Setup|null>(null),[revision,refresh]=useState(0);
  const [basic,setBasic]=useState<BasicSetup|null>(null);
  const [topic,setTopic]=useState(''),[agency,setAgency]=useState(scope==='all'?'':scope),[staff,setStaff]=useState('');
  const [busy,setBusy]=useState(false),[status,setStatus]=useState(''),[error,setError]=useState('');
  const [preview,setPreview]=useState<Preview|null>(null);
  const panel=useRef<HTMLDetailsElement>(null),topicInput=useRef<HTMLSelectElement>(null),agencyInput=useRef<HTMLSelectElement>(null);
  const lastTarget=useRef<RoutingSetupTarget|null>(null),saving=useRef(false);
  const [formTarget,setFormTarget]=useState<RoutingSetupTarget|null>(null);
  if (target && target.section!=='history' && open && !busy && data && formTarget!==target) {
    setFormTarget(target);
    setPreview(null);setStatus('');setError('');
    setAgency(scope==='all'?(target.agency??''):scope);setStaff(target.staff??'');
    const matches=data.topics.filter(t=>(!target.country||t.country===target.country)&&(!target.work||t.work===target.work));
    const direct=data.topics.find(t=>t.id===target.topic);
    setTopic(direct?.id??((target.country||target.work)&&matches.length===1 ? matches[0].id : ''));
  }
  useEffect(()=>{if (target && panel.current) panel.current.open=true;},[target]);
  useEffect(()=>{
    function syncIntake(event:Event) {
      const change = (event as CustomEvent).detail;
      if (typeof change?.agency!=='string' || typeof change.receiving!=='boolean') return;
      setData(current=>current && {...current,agencies:current.agencies.map(row=>
        row.id===change.agency ? {...row,receiving:change.receiving} : row)});
    }
    window.addEventListener('probashlink:routing-rule-saved',syncIntake);
    return ()=>window.removeEventListener('probashlink:routing-rule-saved',syncIntake);
  },[]);
  useEffect(()=>{
    if (!target || !open || lastTarget.current===target || busy) return;
    if (target.section==='history') {
      const history=panel.current?.querySelector<HTMLDetailsElement>('[data-rule-history]');
      if(history){lastTarget.current=target;history.open=true;history.querySelector('summary')?.focus();history.scrollIntoView({block:'nearest'});}
      return;
    }
    if(formTarget!==target) return;
    lastTarget.current=target;
    const select=target.section==='coverage'?topicInput.current:agencyInput.current;
    select?.focus();select?.scrollIntoView({block:'center'});
  },[target,formTarget,open,busy]);
  useEffect(()=>{
    if (!open) return;
    const abort=new AbortController();
    async function load() {
      try {
        const res=await fetch(path+(scope==='all'?'':'?'+new URLSearchParams({agency:scope})),{cache:'no-store',signal:abort.signal});
        if (!res.ok) throw Error(await responseMessage(res));
        const payload=await res.json();
        if(payload?.mode==='basic') {
          const next:BasicSetup=payload;
          if(!Array.isArray(next.agencies)||!Array.isArray(next.staff)||!Array.isArray(next.topics)||
            !next.agencies.every(a=>typeof a.id==='string'&&typeof a.name==='string')||
            !next.topics.every(t=>typeof t.id==='string'&&typeof t.country==='string'&&typeof t.work==='string'&&typeof t.bn==='string'&&typeof t.en==='string'&&Array.isArray(t.agencies)&&t.agencies.every(id=>typeof id==='string'))||
            !next.staff.every(m=>typeof m.id==='string'&&typeof m.agency==='string'&&(m.name===null||typeof m.name==='string')&&typeof m.available==='boolean'&&['live_crm','declared_duty'].includes(m.source)))
            throw Error('The basic routing service returned incomplete setup data.');
          if(!abort.signal.aborted){setData(null);setBasic(next);setError('');}
          return;
        }
        const next:Setup=payload;
        if (![next.agencies,next.topics,next.staff,next.staffTopics].every(Array.isArray) ||
          next.agencies.some(a=>[a.receiving,a.approved,a.connectionVerified].some(value=>typeof value!=='boolean')) ||
          next.staff.some(m=>m.capacity!==null && !Number.isInteger(m.capacity)))
          throw Error('The routing service returned incomplete setup data.');
        if (!abort.signal.aborted) {setData(next);setBasic(null);setError('');}
      } catch(cause) {if (!abort.signal.aborted){setData(null);setBasic(null);setError(cause instanceof Error?cause.message:'Could not load routing setup.');}}
    }
    void load();
    return ()=>abort.abort();
  },[open,revision,scope]);

  function reload() {setPreview(null);setData(null);setBasic(null);setError('');refresh(n=>n+1);}
  const review:Review=(request,subject,before,after)=>{
    const rows=changes(before,after);
    setError('');setStatus(rows.length?'':'No changes to save.');
    setPreview(rows.length?{request,subject,changes:rows}:null);
  };
  async function save() {
    if (!canEdit || !preview || saving.current) return;
    saving.current=true;setBusy(true);
    try {
      const res=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(preview.request)});
      if (!res.ok) {
        const message=await responseMessage(res);
        if (res.status===409) {reload();setStatus(message);}
        else setError(message);
        return;
      }
      setStatus('Routing rule saved.');reload();window.dispatchEvent(new Event('probashlink:routing-rule-saved'));
    } catch {setError('The save could not be confirmed. Retry the same change or refresh the rule.');}
    finally {saving.current=false;setBusy(false);}
  }

  const agencies=data?.agencies.filter(a=>scope==='all'||a.id===scope)??[];
  const topics=data?.topics.filter(t=>scope==='all'||t.agencies.includes(scope))??[];
  const selected=topics.find(t=>t.id===topic);
  const selectedAgency=agencies.find(a=>a.id===agency);
  const members=data?.staff.filter(m=>m.agency===selectedAgency?.id)??[];
  const member=members.find(m=>m.id===staff);
  const locked=!canEdit||busy||Boolean(preview);
  return <AgencyAccordion open={embedded?true:undefined} icon={SlidersHorizontal} label={['বিষয় ও স্টাফের ডিউটি','Inquiry topics & staff duty']} className={s.setup} ref={panel} onToggle={e=>setOpen(e.currentTarget.open)}>
    {open&&<>
      {embedded&&<RoutingOverview data={data} scope={scope} topic={topic}/>}
      <button type="button" disabled={busy} onClick={()=>{setStatus('');reload();}}>Refresh setup</button>
      {error&&<p role="alert">{error}</p>}{status&&<p role="status">{status}</p>}
      {!data&&!basic&&!error&&<p role="status">Loading routing setup…</p>}
      {basic&&<BasicRoutingSetup key={scope} data={basic} scope={scope} canEdit={canEdit} locked={locked} review={review}/>}
      {data&&<>
        <label>Information inquiry <select ref={topicInput} disabled={busy||Boolean(preview)} value={topic}
          onChange={e=>setTopic(e.target.value)}><option value="">Select a country and work category</option>
          {topics.map(t=><option key={t.id} value={t.id}>{t.country} · {t.work} · {t.en} · {t.published?'Published':'Hidden'}</option>)}
        </select></label>
        {selected&&scope==='all'&&<TopicEditor key={selected.id+selected.revision} topic={selected} agencies={data.agencies} disabled={locked} review={review}/>}
        <label>Staff duty by agency <select ref={agencyInput} disabled={busy||Boolean(preview)} value={agency}
          onChange={e=>{setAgency(e.target.value);setStaff('');}}><option value="">Select agency</option>
          {agencies.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}
        </select></label>
        {selectedAgency&&<div>
          <p>{selectedAgency.name} · {selectedAgency.receiving?label(['ইনটেক চালু','Intake open']):label(['ইনটেক বন্ধ','Intake paused'])}
            {' · '}{selectedAgency.approved?'Approved':'Approval pending'} · {selectedAgency.connectionVerified?'Connection verified':'Connection verification pending'}</p>
          {canEdit&&<button type="button" disabled={locked} onClick={()=>review(
            {action:'agency_receiving',agency:selectedAgency.id,expected:selectedAgency.receiving,enabled:!selectedAgency.receiving},
            selectedAgency.name,{receiving:selectedAgency.receiving},{receiving:!selectedAgency.receiving})}>
            {selectedAgency.receiving?label(['ইনটেক বন্ধ করুন','Pause intake']):label(['ইনটেক চালু করুন','Resume intake'])}</button>}
          {selectedAgency.staffGap&&<p>{routingReason(selectedAgency.staffGap)}</p>}
          {members.length?<label>Verified staff <select value={staff} disabled={busy||Boolean(preview)} onChange={e=>setStaff(e.target.value)}>
            <option value="">Select staff</option>{members.map(m=><option key={m.id} value={m.id}>{m.name?m.name+' · ':''}{m.id}</option>)}</select></label>:
            <p>No verified staff are listed for this agency.</p>}
        </div>}
        {member&&<div key={member.agency+'/'+member.id+'/'+member.revision}>
          <DutyEditor member={member} disabled={locked} review={review}/>
          <StaffTopicEditor member={member} topics={data.staffTopics} disabled={locked} review={review}/>
        </div>}
        {scope!=='all'&&<p>Agency coverage editing and the organization audit history are available in All agencies.</p>}
      </>}
        {preview&&<section aria-label="Review routing changes"><h4>Review changes · {preview.subject}</h4>
          <Difference rows={preview.changes} data={data}/><p>Changes apply to new and waiting leads. Assigned leads keep their owners.</p>
          <button type="button" disabled={busy||!canEdit} onClick={save}>Save changes</button>{' '}
          <button type="button" disabled={busy} onClick={()=>{setPreview(null);setError('');}}>Back to editing</button>
        </section>}
      {scope==='all'&&(data||embedded)&&<RuleHistory key={revision} data={data}/>}
    </>}
  </AgencyAccordion>;
}
