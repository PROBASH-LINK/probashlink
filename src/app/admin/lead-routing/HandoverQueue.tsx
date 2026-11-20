'use client';
import {useManagementSectionVisible} from '@/components/master-dashboard/AgencySectionVisibility';
import {Clock3} from 'lucide-react';
import AgencyAccordion from '@/components/master-dashboard/AgencyAccordion';
import {useEffect,useRef,useState} from 'react';
import MessageStatus from './InquiryTimeline';
export {MessageStatus};
import s from './routing.module.css';

type Row={id:string;agency:string|null;staff:string|null;state:string;reason:string|null;summary:string|null;
 language:string|null;country:string|null;work:string|null;requestedAgency:string|null;updatedAt:string|null;retryable:boolean};
type Queue={items:Row[];next:string|null;canRetry:boolean;counts?:{awaiting_staff:number;staff_active:number}};
const stateLabel:Record<string,string>={ai:'AI handling',awaiting_staff:'Awaiting staff',staff_active:'Staff took over'};
export default function HandoverQueue({agency,canEdit}:{agency:string;canEdit:boolean}){
  const visible=useManagementSectionVisible();
 const [open,setOpen]=useState(false),[before,setBefore]=useState(''),[version,refresh]=useState(0);
 const [page,setPage]=useState<Queue|null>(null),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [pending,setPending]=useState(''),requests=useRef(new Map<string,string>());
 useEffect(()=>{
   if(!open||!visible)return;
   const abort=new AbortController(),query=new URLSearchParams({view:'handover'});
   if(agency!=='all')query.set('agency',agency);
   if(before)query.set('before',before);
   let reading=false;
   async function read(){
     if(reading||document.visibilityState==='hidden')return;
     reading=true;
     try{
       const res=await fetch('/api/admin/communication?'+query,{cache:'no-store',signal:abort.signal});
       if(!res.ok)throw Error();
       const result=await res.json() as Queue;
       if(!Array.isArray(result.items))throw Error();
       if(!abort.signal.aborted){setPage(result);setError('');}
     }catch{if(!abort.signal.aborted){setPage(null);setError('Could not load the handover queue.');}}
     finally{reading=false;}
   }
   void read();const timer=window.setInterval(read,30000);document.addEventListener('visibilitychange',read);
   return ()=>{abort.abort();window.clearInterval(timer);document.removeEventListener('visibilitychange',read);};
 },[agency,before,open,version,visible]);
 async function retry(id:string){
   if(pending||!canEdit||!page?.canRetry)return;
   const requestId=requests.current.get(id)??crypto.randomUUID();
   requests.current.set(id,requestId);setPending(id);setNotice('');
   try{
     const res=await fetch('/api/admin/lead-routing/review',{method:'POST',headers:{'Content-Type':'application/json'},
       body:JSON.stringify({lead:id,action:'retry',requestId})});
     const result=await res.json();
     if(!res.ok||result.lead!==id||typeof result.state!=='string')throw Error();
     requests.current.delete(id);setNotice('Lead '+id+' · '+result.state.replaceAll('_',' '));
   }catch{setNotice('Assignment was not confirmed. Refresh the queue before retrying.');}
   finally{setPending('');refresh(n=>n+1);}
 }
 return <AgencyAccordion className={s.detail} icon={Clock3} label={['সাড়ার সময়সীমা ও সতর্কতা','SLA & alerts']} onToggle={e=>setOpen(e.currentTarget.open)}>
   {open&&<>
     <button type="button" onClick={()=>refresh(n=>n+1)}>Refresh handovers</button>
     {error&&<p role="alert">{error}</p>}
     {!page&&!error&&<p role="status">Loading handovers…</p>}
     {page?.counts&&<p>{page.counts.awaiting_staff} awaiting staff · {page.counts.staff_active} taken over by staff</p>}
     {page?.items.length===0&&<p>No handovers in this view.</p>}
     {page?.items.map(row=><article className="my-2 rounded border p-2" key={row.id}>
       <strong>Lead {row.id} · {stateLabel[row.state]??row.state}</strong>
       <p>{row.agency??'Agency unassigned'} · {row.staff??'Staff unassigned'}</p>
       {row.reason&&<p>Reason · {row.reason.replaceAll('_',' ')}</p>}
       {(row.language||row.country||row.work||row.requestedAgency)&&<p>{[row.language,row.country,row.work,
         row.requestedAgency?'Preferred agency '+row.requestedAgency:null].filter(Boolean).join(' · ')}</p>}
       {row.summary&&<p className="whitespace-pre-wrap break-words">{row.summary}</p>}
       {row.updatedAt&&<time dateTime={row.updatedAt}>{new Date(row.updatedAt).toLocaleString('en-GB',{timeZone:'Asia/Dhaka'})} · Dhaka</time>}
       <MessageStatus id={row.id}/>
       {canEdit&&page.canRetry&&row.retryable&&row.state==='awaiting_staff'&&!row.staff&&<p><button disabled={Boolean(pending)} type="button" onClick={()=>void retry(row.id)}>Retry eligible assignment</button></p>}
     </article>)}
     {page?.next&&<button type="button" onClick={()=>{setPage(null);setBefore(page.next!);}}>Older handovers</button>}
     {before&&<button type="button" onClick={()=>{setPage(null);setBefore('');}}>Latest handovers</button>}
     {notice&&<p role="status">{notice}</p>}
   </>}
 </AgencyAccordion>;
}
