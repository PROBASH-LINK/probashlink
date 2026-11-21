'use client';
import {ArrowRightLeft} from 'lucide-react';
import AgencyAccordion from '@/components/master-dashboard/AgencyAccordion';
import {useEffect,useState} from 'react';
import s from './routing.module.css';

type Transfer={id:string;source:string;fromAgency:string;toAgency:string;requestedAt:string};
type Page={items:Transfer[];next:string|null};

export default function TransferRequests({canEdit}:{canEdit:boolean}) {
  const [open,setOpen]=useState(false),[before,setBefore]=useState(''),[revision,refresh]=useState(0);
  const [page,setPage]=useState<Page|null>(null),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
  useEffect(()=>{
    if(!open)return;
    const abort=new AbortController();
    const params=new URLSearchParams({view:'transfers'});
    if(before)params.set('before',before);
    fetch('/api/admin/communication?'+params,{signal:abort.signal,cache:'no-store'})
      .then(async r=>{if(!r.ok)throw Error();const result=await r.json();if(!abort.signal.aborted)setPage(result);})
      .catch(()=>{if(!abort.signal.aborted)setMessage('Transfer requests are unavailable.');});
    return ()=>abort.abort();
  },[open,before,revision]);
  async function review(id:string,approve:boolean){
    if(busy)return;
    setBusy(true);setMessage('');
    try {
      const r=await fetch('/api/admin/communication',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({action:'transfer',id,approve})});
      if(!r.ok)throw Error();
      const item=await r.json();
      setMessage(item.state==='approved'?'Approved. New inquiry '+item.successor+'.':'Request declined.');
      refresh(n=>n+1);
    }catch{setMessage('Decision unconfirmed. Refresh to check the request.');}
    finally{setBusy(false);}
  }
  return <AgencyAccordion className={s.detail} icon={ArrowRightLeft} label={['এজেন্সি বদলের অনুরোধ','Agency transfer requests']} onToggle={event=>setOpen(event.currentTarget.open)}>
    {page?.items.map(row=><p key={row.id}>Lead {row.source} · {row.fromAgency} → {row.toAgency} ·
      {' '+new Date(row.requestedAt).toLocaleString('en-GB',{timeZone:'Asia/Dhaka'})}
      {canEdit&&<> <button disabled={busy} onClick={()=>review(row.id,true)}>Approve transfer</button>
        {' '}<button disabled={busy} onClick={()=>review(row.id,false)}>Decline</button></>}
    </p>)}
    {page&&!page.items.length&&<p>No pending requests.</p>}
    {page?.next&&<button onClick={()=>{setPage(null);setBefore(page.next!);}}>Older requests</button>}
    {before&&<button onClick={()=>{setPage(null);setBefore('');}}>Latest</button>}
    <button onClick={()=>{setMessage('');refresh(n=>n+1);}}>Refresh requests</button>
    {message&&<p role="status">{message}</p>}
  </AgencyAccordion>;
}
