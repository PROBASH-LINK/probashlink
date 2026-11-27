'use client';
import {ArrowRightLeft} from 'lucide-react';
import AgencyAccordion,{useAgencyLabel} from '@/components/master-dashboard/AgencyAccordion';
import {useEffect,useState} from 'react';
import s from './routing.module.css';

type Transfer={id:string;source:string;fromAgency:string;toAgency:string;requestedAt:string};
type Page={items:Transfer[];next:string|null};
const notices={
  approved:['অনুমোদিত। নতুন অনুসন্ধান','Approved. New inquiry'],
  declined:['অনুরোধ প্রত্যাখ্যান করা হয়েছে।','Request declined.'],
  unavailable:['অনুরোধের তালিকা পাওয়া যাচ্ছে না।','Transfer requests are unavailable.'],
  unconfirmed:['সিদ্ধান্ত নিশ্চিত হয়নি। তালিকা আবার দেখুন।','Decision unconfirmed. Refresh to check the request.'],
} as const;
type Notice={kind:'approved';successor:string}|{kind:Exclude<keyof typeof notices,'approved'>};

export default function TransferRequests({canEdit}:{canEdit:boolean}) {
  const label=useAgencyLabel();
  const [open,setOpen]=useState(false),[before,setBefore]=useState(''),[revision,refresh]=useState(0);
  const [page,setPage]=useState<Page|null>(null),[busy,setBusy]=useState(false),[message,setMessage]=useState<Notice|null>(null);
  useEffect(()=>{
    if(!open)return;
    const abort=new AbortController();
    const params=new URLSearchParams({view:'transfers'});
    if(before)params.set('before',before);
    fetch('/api/admin/communication?'+params,{signal:abort.signal,cache:'no-store'})
      .then(async r=>{
        if(!r.ok)throw Error();
        const result:Page=await r.json();
        if(!Array.isArray(result.items))throw Error();
        if(!abort.signal.aborted)setPage(result);
      })
      .catch(()=>{if(!abort.signal.aborted){setPage(null);setMessage({kind:'unavailable'});}});
    return ()=>abort.abort();
  },[open,before,revision]);
  async function review(id:string,approve:boolean){
    if(busy||!canEdit)return;
    setBusy(true);setMessage(null);
    try {
      const r=await fetch('/api/admin/communication/transfer',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({id,approve})});
      if(!r.ok)throw Error();
      const item=await r.json();
      if(item.state==='approved'&&typeof item.successor==='string')setMessage({kind:'approved',successor:item.successor});
      else if(item.state==='declined')setMessage({kind:'declined'});
      else throw Error();
      refresh(n=>n+1);
    }catch{setMessage({kind:'unconfirmed'});}
    finally{setBusy(false);}
  }
  return <AgencyAccordion className={s.detail} icon={ArrowRightLeft} label={['এজেন্সি বদলের অনুরোধ','Agency transfer requests']} onToggle={event=>setOpen(event.currentTarget.open)}>
    {page?.items.map(row=><p key={row.id}>{label(['লিড','Lead'])} {row.source} · {row.fromAgency} → {row.toAgency} ·
      {' '+new Date(row.requestedAt).toLocaleString('en-GB',{timeZone:'Asia/Dhaka'})}
      {canEdit&&<> <button type="button" disabled={busy} onClick={()=>review(row.id,true)}>{label(['স্থানান্তর অনুমোদন করুন','Approve transfer'])}</button>
        {' '}<button type="button" disabled={busy} onClick={()=>review(row.id,false)}>{label(['প্রত্যাখ্যান করুন','Decline'])}</button></>}
    </p>)}
    {page&&!page.items.length&&<p>{label(['অপেক্ষমাণ অনুরোধ নেই।','No pending requests.'])}</p>}
    {page?.next&&<button type="button" onClick={()=>{setPage(null);setBefore(page.next!);}}>{label(['পুরোনো অনুরোধ','Older requests'])}</button>}
    {before&&<button type="button" onClick={()=>{setPage(null);setBefore('');}}>{label(['সর্বশেষ','Latest'])}</button>}
    <button type="button" onClick={()=>{setMessage(null);refresh(n=>n+1);}}>{label(['অনুরোধ হালনাগাদ করুন','Refresh requests'])}</button>
    {message&&<p role="status">{label(notices[message.kind])}{message.kind==='approved'&&` #${message.successor}`}</p>}
  </AgencyAccordion>;
}
