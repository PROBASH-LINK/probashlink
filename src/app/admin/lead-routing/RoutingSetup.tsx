'use client';
import {useCallback,useEffect,useState} from 'react';
import s from './routing.module.css';

type Agency={id:string;name:string};
type Topic={id:string;country:string;work:string;bn:string;en:string;published:boolean;agencies:string[];revision:string};
type Member={id:string;agency:string;name:string|null;source:'live_crm'|'declared_duty';available:boolean;start:string|null;end:string|null;revision:string};
type Setup={agencies:Agency[];topics:Topic[];staff:Member[]};
const path='/api/admin/communication/setup';
function localTime(value:string|null){
  if(!value)return '';
  const date=new Date(value);
  if(!Number.isFinite(date.getTime()))return '';
  return new Date(date.getTime()-date.getTimezoneOffset()*60000).toISOString().slice(0,16);
}
type Save=(values:Record<string,unknown>)=>Promise<void>;

function TopicEditor({topic,agencies,disabled,save}:{topic:Topic;agencies:Agency[];disabled:boolean;save:Save}){
  return <form onSubmit={e=>{
    e.preventDefault();const f=new FormData(e.currentTarget);
    void save({action:'topic',id:topic.id,revision:topic.revision,bn:f.get('bn'),en:f.get('en'),
      published:f.has('published'),agencies:f.getAll('agencies')});
  }}><fieldset disabled={disabled}><legend>{topic.country} · {topic.work}</legend>
    <label>Public title · বাংলা <input name="bn" defaultValue={topic.bn} required maxLength={180}/></label>
    <label>Public title · English <input name="en" defaultValue={topic.en} required maxLength={180}/></label>
    <label><input name="published" type="checkbox" defaultChecked={topic.published}/> Publish inquiry topic</label>
    <fieldset><legend>Agencies covering this inquiry</legend>{agencies.map(a=>
      <label key={a.id}><input type="checkbox" name="agencies" value={a.id} defaultChecked={topic.agencies.includes(a.id)}/> {a.name}</label>)}</fieldset>
    {!disabled&&<button>Save topic and coverage</button>}
  </fieldset></form>;
}

function DutyEditor({member,disabled,save}:{member:Member;disabled:boolean;save:Save}){
  const [source,setSource]=useState(member.source),[available,setAvailable]=useState(member.available);
  return <form onSubmit={e=>{
    e.preventDefault();const f=new FormData(e.currentTarget);
    const at=(k:string)=>{const v=f.get(k);return source==='declared_duty'&&typeof v==='string'&&v?new Date(v).toISOString():null;};
    void save({action:'duty',agency:member.agency,staff:member.id,revision:member.revision,source,available,start:at('start'),end:at('end')});
  }}><fieldset disabled={disabled}><legend>{member.name ? member.name+' · ' : 'Staff · '}{member.id}</legend>
    <label>Availability source <select value={source} onChange={e=>setSource(e.target.value as Member['source'])}>
      <option value="live_crm">Current CRM eligibility</option><option value="declared_duty">Scheduled shift</option>
    </select></label>
    <label><input type="checkbox" checked={available} onChange={e=>setAvailable(e.target.checked)}/> Available for new inquiries</label>
    {source==='declared_duty'&&<><label>Shift starts · local time <input type="datetime-local" name="start" required={available} defaultValue={localTime(member.start)}/></label>
      <label>Shift ends · local time <input type="datetime-local" name="end" required={available} defaultValue={localTime(member.end)}/></label></>}
    {!disabled&&<button>Save staff availability</button>}
  </fieldset></form>;
}

export default function RoutingSetup({canEdit}:{canEdit:boolean}){
  const [open,setOpen]=useState(false),[data,setData]=useState<Setup|null>(null),[revision,refresh]=useState(0);
  const [topic,setTopic]=useState(''),[agency,setAgency]=useState(''),[staff,setStaff]=useState('');
  const [busy,setBusy]=useState(false),[status,setStatus]=useState('');
  useEffect(()=>{
    if(!open)return;
    const abort=new AbortController();
    fetch(path,{cache:'no-store',signal:abort.signal}).then(async response=>{
      if(!response.ok)throw Error();const next=await response.json();
      if(!abort.signal.aborted)setData(next);
    }).catch(()=>{if(!abort.signal.aborted){setData(null);setStatus('Routing setup could not be loaded.');}});
    return ()=>abort.abort();
  },[open,revision]);
  const save=useCallback(async(values:Record<string,unknown>)=>{
    setBusy(true);setStatus('');
    try{
      const result=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(values)});
      if(!result.ok){setStatus(result.status===409?'Another administrator changed this record. Review the refreshed values.':
        result.status===400?'Check the titles, coverage or shift dates.':result.status===403?'Editing is unavailable for this session.':'Could not confirm the change. Refresh to verify.');}
      else setStatus('Saved.');
      refresh(n=>n+1);
    }catch{setStatus('Could not confirm the change. Refresh to verify.');}
    finally{setBusy(false);}
  },[]);
  const selected=data?.topics.find(t=>t.id===topic);
  const members=data?.staff.filter(m=>m.agency===agency)??[];
  const member=members.find(m=>m.id===staff);
  return <details className={s.setup} onToggle={e=>setOpen(e.currentTarget.open)}><summary>Inquiry topics, agency coverage and staff duty</summary>
    {open&&<><button type="button" disabled={busy} onClick={()=>{setStatus('');refresh(n=>n+1);}}>Refresh setup</button>
    {data&&<><label>Information inquiry <select value={topic} onChange={e=>setTopic(e.target.value)}><option value="">Select a country and work category</option>
      {data.topics.map(t=><option key={t.id} value={t.id}>{t.country} · {t.en} · {t.published?'Published':'Hidden'}</option>)}</select></label>
    {selected&&<TopicEditor key={selected.id+selected.revision} topic={selected} agencies={data.agencies} disabled={!canEdit||busy} save={save}/>}
    <label>Staff duty by agency <select value={agency} onChange={e=>{setAgency(e.target.value);setStaff('');}}><option value="">Select agency</option>
      {data.agencies.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
    {agency&&(members.length?<label>Verified staff <select value={staff} onChange={e=>setStaff(e.target.value)}>
      <option value="">Select staff</option>{members.map(m=><option key={m.id} value={m.id}>{m.name?m.name+' · ':''}{m.id}</option>)}</select></label>:
      <p>No verified routing staff are available for this agency.</p>)}
    {member&&<DutyEditor key={member.agency+member.id+member.revision} member={member} disabled={!canEdit||busy} save={save}/>}</>}
    {!data&&!status&&<p role="status">Loading routing setup…</p>}{status&&<p role="status">{status}</p>}</>}
  </details>;
}
