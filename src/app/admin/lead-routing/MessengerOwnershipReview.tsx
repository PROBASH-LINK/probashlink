'use client';
import {Fingerprint} from 'lucide-react';
import AgencyAccordion from '@/components/master-dashboard/AgencyAccordion';
import {useEffect,useState} from 'react';
import s from './routing.module.css';

type Cursor={beforeTime:string;beforeEvent:string};
type Page={items:{id:string;at:string;status:'pending_owner_review'|'recorded_original_thread'}[];next:Cursor|null};
export default function MessengerOwnershipReview({canEdit}:{canEdit:boolean}){
 const [open,setOpen]=useState(false),[cursor,setCursor]=useState<Cursor|null>(null),[version,refresh]=useState(0);
 const [page,setPage]=useState<Page|null>(null),[error,setError]=useState(false);
 const [busy,setBusy]=useState(''),[notice,setNotice]=useState('');
 useEffect(()=>{
   if(!open)return;
   const abort=new AbortController(),params=new URLSearchParams({view:'messenger-ownership'});
   if(cursor){params.set('beforeTime',cursor.beforeTime);params.set('beforeEvent',cursor.beforeEvent);}
   async function read(){
     try{
       const res=await fetch('/api/admin/communication?'+params,{cache:'no-store',signal:abort.signal});
       if(!res.ok)throw Error();
       const result=await res.json();
       if(!Array.isArray(result.items))throw Error();
       if(!abort.signal.aborted){setPage(result);setError(false);}
     }catch{if(!abort.signal.aborted){setPage(null);setError(true);}}
   }
   void read();
   return ()=>abort.abort();
 },[open,cursor,version]);
 function move(next:Cursor|null){setPage(null);setError(false);setNotice('');setCursor(next);}
 async function recheck(id:string){
   if(!canEdit||busy||!page?.items.some(item=>item.id===id&&item.status==='pending_owner_review'))return;
   setBusy(id);setNotice('');
   try{
     const res=await fetch('/api/admin/communication',{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json'},
       body:JSON.stringify({action:'recheck-messenger-owner',eventKey:id})});
     if(!res.ok)throw Error();
     const result=await res.json();
     if(!['pending_owner_review','recorded_original_thread'].includes(result.status))throw Error();
     setPage(current=>current?{...current,items:current.items.map(item=>item.id===id?{...item,status:result.status}:item)}:current);
     setNotice(result.status==='recorded_original_thread'?'Matching evidence confirmed in the original thread.':'Ownership review remains pending.');
   }catch{setNotice('Could not confirm the review. Refresh to see its current status.');}
   finally{setBusy('');refresh(v=>v+1);}
 }
 return <AgencyAccordion className={s.detail} icon={Fingerprint} label={['Messenger মালিকানা পর্যালোচনা','Messenger ownership review']} onToggle={e=>setOpen(e.currentTarget.open)}>
   {open&&<>
     {error?<p role="alert">Could not load Messenger ownership reviews.</p>:!page?<p role="status">Loading retained events…</p>:
       !page.items.length?<p>No retained events on this page.</p>:<>
         {page.items.some(item=>item.status==='pending_owner_review')&&<p>For pending events, verify the original conversation and its assigned owner in the authorized inbox.</p>}
         <ul>{page.items.map(item=><li key={item.id}><code className="break-all">{item.id}</code> ·
           {' '}<time dateTime={item.at}>{new Date(item.at).toLocaleString('en-GB',{timeZone:'Asia/Dhaka'})} · Dhaka</time>
           {' '}· {item.status==='pending_owner_review'?'Awaiting ownership review':'Recorded in original thread'}
           {canEdit&&item.status==='pending_owner_review'&&<> <button type="button" disabled={Boolean(busy)} onClick={()=>void recheck(item.id)}>
             {busy===item.id?'Rechecking…':'Recheck original thread'}</button></>}</li>)}</ul>
       </>}
     {page?.next&&<button type="button" disabled={Boolean(busy)} onClick={()=>move(page.next)}>Older events</button>}
     {cursor&&<button type="button" disabled={Boolean(busy)} onClick={()=>move(null)}>Latest events</button>}
     <button type="button" disabled={Boolean(busy)} onClick={()=>refresh(v=>v+1)}>Refresh events</button>
     {notice&&<p role="status">{notice}</p>}
   </>}
 </AgencyAccordion>;
}
