'use client';
import MarketplaceOperations from '@/components/communication/MarketplaceOperations';
import MetaChannelActivity from '@/components/communication/MetaChannelActivity';
import WhatsAppDelivery from '@/components/communication/WhatsAppDelivery';
import {useEffect,useState} from 'react';
import s from './routing.module.css';
import RoutingSetup from './RoutingSetup';
import TransferRequests from './TransferRequests';

type Staff = {id:string;assigned:number;awaiting:number;available:boolean};
type Agency = {id:string;name:string;assigned:number;responded:number;receiving:boolean;approved:boolean;verified:boolean;staff:Staff[]};
type Snapshot = {totals:Record<string,number>;agencies:Agency[];activity:Record<string,string|null>;receipts?:Record<string,string|null>;controls:{facebookEnabled:boolean|null;facebookVerifiedAt:string|null;whatsappLane:string;agentEnabled:boolean};lastReceipt:string|null;asOf:string};
const metrics = {inquiries:'Customer inquiries',leads:'Leads',active:'Open conversations',unassigned:'Unassigned',
  aiPublished:'AI replies published or accepted',handover:'Awaiting human handover'};
const stamp=(value:string|null|undefined)=>value ? new Date(value).toLocaleString('en-GB',{timeZone:'Asia/Dhaka'}) : 'No event observed';

export default function CommunicationMonitor({agency,canEdit}:{agency:string;canEdit:boolean}) {
  const [revision,reload]=useState(0),[data,setData]=useState<Snapshot|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  useEffect(()=>{
    const abort=new AbortController();
    let reading=false;
    async function load(){
      if(reading||document.visibilityState==='hidden')return;
      reading=true;
      try{
        const url='/api/admin/communication'+(agency==='all'?'':'?'+new URLSearchParams({agency}));
        const res=await fetch(url,{cache:'no-store',signal:abort.signal});
        if(!res.ok)throw Error();
        const next=await res.json();
        if(!abort.signal.aborted){setData(next);setError('');}
      } catch { if(!abort.signal.aborted){setData(null);setError('Communication monitoring is unavailable.');} }
      finally {reading=false;}
    }
    void load();
    const timer=window.setInterval(load,30000);
    document.addEventListener('visibilitychange',load);
    return ()=>{abort.abort();window.clearInterval(timer);document.removeEventListener('visibilitychange',load);};
  },[agency,revision]);
  async function toggle(id:string,staff:string|null,expected:boolean){
    if(busy)return;
    setBusy(true);
    try{
      const res=await fetch('/api/admin/communication',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({agency:id,staff,expected,enabled:!expected})});
      if(!res.ok)throw Error();
      reload(v=>v+1);
    } catch {setError('Could not confirm the change. Refresh to see the current rule.');}
    finally{setBusy(false);}
  }
  return <section aria-label="Communication monitoring">
    <h3 className={s.note}>Communication monitoring</h3>
    {error&&<p className={s.note} role="alert">{error} <button onClick={()=>reload(v=>v+1)}>Refresh</button></p>}
    {!data&&!error&&<p className={s.note} role="status">Loading communication activity…</p>}
    {data&&<>
      <dl className={s.metrics}>{Object.entries(metrics).map(([key,label])=><div key={key}><dt>{label}</dt><dd>{data.totals[key]}</dd></div>)}</dl>
      <div className={s.scroll}><table><caption>Agency distribution and staff responses</caption>
        <thead><tr><th>Agency</th><th>Assigned leads</th><th>Staff replied</th><th>Receiving new leads</th><th>Staff</th></tr></thead>
        <tbody>{data.agencies.map(a=><tr key={a.id}><th>{a.name}</th><td>{a.assigned}</td><td>{a.responded}</td><td>
          {a.receiving?'On':'Off'} · {a.approved?'Approved':'Approval pending'} · {a.verified?'Connection verified':'Verification pending'}
          {canEdit&&<button disabled={busy} onClick={()=>toggle(a.id,null,a.receiving)}>{a.receiving?'Pause':'Allow'} agency intake</button>}
        </td><td><details><summary>{a.staff.length} staff</summary>{a.staff.map(member=><p key={member.id}>
          {member.id} · {member.assigned} assigned · {member.awaiting} awaiting reply · {member.available?'Available':'Unavailable'}
          {canEdit&&<button disabled={busy} onClick={()=>toggle(a.id,member.id,member.available)}>{member.available?'Pause':'Allow'} staff assignments</button>}
        </p>)}</details></td></tr>)}</tbody></table></div>
      {agency==='all' && <><RoutingSetup canEdit={canEdit}/><TransferRequests canEdit={canEdit}/></>}
      <MetaChannelActivity agency={agency}/>
      <MarketplaceOperations agency={agency} canEdit={canEdit}/>
      <WhatsAppDelivery agency={agency}/>
      <details className={s.detail}><summary>Channel activity · Dhaka time</summary>
        {['website','messenger','whatsapp'].map(k=><p key={k}>{k==='messenger'?'Facebook Messenger':k==='whatsapp'?'WhatsApp':'Website'} · Last inbound message · {stamp(data.activity[k])}</p>)}
        <p>WhatsApp · Last outbound delivery update · {stamp([data.lastReceipt,data.receipts?.whatsapp].filter((v):v is string=>Boolean(v)).sort().at(-1))}</p>
        <p>Facebook Messenger · Last outbound delivery update · {stamp(data.receipts?.messenger)}</p>
        <p>ProbashLinkBD Messenger intake setting · {data.controls.facebookEnabled==null?'Page binding unavailable':data.controls.facebookEnabled?'Enabled':'Paused'}</p>
        {data.controls.facebookEnabled!=null&&<p>Last recorded webhook verification · {data.controls.facebookVerifiedAt?stamp(data.controls.facebookVerifiedAt):'No verification recorded'}</p>}
        <p>WhatsApp intake for new customers · {data.controls.whatsappLane}</p><p>Central AI · {data.controls.agentEnabled?'Enabled':'Paused'}</p>
        <p>Database snapshot · {stamp(data.asOf)}</p>
      </details>
    </>}
  </section>;
}
