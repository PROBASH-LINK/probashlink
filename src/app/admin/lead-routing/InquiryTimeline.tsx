'use client';

import {useEffect,useState} from 'react';
import {inboxDeliveryLabel} from '@/lib/lead-routing/inbox-work';
import {channelNames,getReportResponse,stamp} from '@/lib/lead-routing/master-communication-report';

type Entry = {id:string; at:string; source:string|null; channel:string|null; kind:string; agency:string|null;
  staff:string|null; status:string|null; receipt_at:string|null; recorded_at:string|null};
type History = {
  items:Entry[]; next:{beforeTime:string;beforeEvent:string}|null; latestReply:Entry|null;
  owner:{customer:string|null;agency:string|null;staff:string|null;assignedAt:string|null;takenAt:string|null;receivedAt:string|null};
};

function label(row:Entry) {
  if (row.kind==='inbound') return (channelNames[row.channel??'']??'')+' · গ্রাহকের বার্তা এসেছে';
  if (row.kind==='outbound') return (row.source==='ai'?'AI':'Staff')+' · '+(channelNames[row.channel??'']??'')
    +' · '+inboxDeliveryLabel(row.channel??'',row.status,row.receipt_at);
  const journal:Record<string,string>={assign:'বরাদ্দ পেয়েছেন',human_assistance_requested:'মানব সহায়তা চাওয়া হয়েছে',staff_took_over:'Staff দায়িত্ব নিয়েছেন'};
  return [journal[row.kind],row.agency,row.staff].filter(Boolean).join(' · ');
}

export default function InquiryTimeline({id}:{id:string}) {
  const [open,setOpen]=useState(false), [cursor,setCursor]=useState(''), [version,refresh]=useState(0);
  const [page,setPage]=useState<History|null>(null), [error,setError]=useState('');
  useEffect(()=>{
    if (!open) return;
    const abort=new AbortController(), query=new URLSearchParams(cursor);
    query.set('view','inquiry-history');query.set('id',id);
    let loading=false;
    async function read(){
      if (loading || document.visibilityState==='hidden') return;
      loading=true;
      try {
        const response=await getReportResponse('/api/admin/communication?'+query,abort.signal);
        const value=await response.json();
        if (!value?.owner || !Array.isArray(value.items)) throw Error('ইতিহাস পাওয়া যায়নি।');
        if (!abort.signal.aborted) {setPage(value);setError('');}
      } catch (e) {if (!abort.signal.aborted) {setPage(null);setError(e instanceof Error?e.message:'ইতিহাস পাওয়া যায়নি।');}}
      finally {loading=false;}
    }
    void read();
    const timer=window.setInterval(read,30000);
    document.addEventListener('visibilitychange',read);
    return ()=>{abort.abort();window.clearInterval(timer);document.removeEventListener('visibilitychange',read);};
  },[open,cursor,id,version]);
  return <details onToggle={e=>setOpen(e.currentTarget.open)}>
    <summary>Inquiry #{id} · যোগাযোগের ইতিহাস</summary>
    {open && <>
      {error?<p role="alert">{error}</p>:!page?<p role="status">ইতিহাস লোড হচ্ছে…</p>:<>
        {page.owner.customer && <p>গ্রাহক রেফারেন্স · <span className="break-all">{page.owner.customer}</span></p>}
        <p>{page.owner.agency||'এজেন্সি বরাদ্দ হয়নি'} · {page.owner.staff||'Staff বরাদ্দ হয়নি'}</p>
        {page.owner.receivedAt && <p>Inquiry গৃহীত · {stamp(page.owner.receivedAt)}</p>}
        {page.owner.staff && <p>বরাদ্দের সময় · {page.owner.assignedAt?stamp(page.owner.assignedAt):'নথিভুক্ত নেই'}</p>}
        {page.owner.takenAt && <p>Staff দায়িত্ব নিয়েছেন · {stamp(page.owner.takenAt)}</p>}
        <p><strong>সর্বশেষ উত্তর</strong> · {page.latestReply?label(page.latestReply):'উত্তর নথিভুক্ত নেই'}</p>
        <ol>{page.items.map(row=><li key={row.id}>
          <time dateTime={row.at}>{stamp(row.at)}</time> · {label(row)}
          {row.recorded_at && <small>ইনবক্সে নথিভুক্ত · {stamp(row.recorded_at)}</small>}
          {row.receipt_at && <small>রসিদের সময় · {stamp(row.receipt_at)}</small>}
        </li>)}</ol>
        {page.items.length===0 && <p>এই পাতায় কোনো ঘটনা নথিভুক্ত নেই।</p>}
        {page.next && <button type="button" onClick={()=>{setPage(null);setCursor(new URLSearchParams(page.next!).toString());}}>আগের ঘটনা</button>}
      </>}
      {cursor && <button type="button" onClick={()=>{setPage(null);setCursor('');}}>সর্বশেষ ঘটনা</button>}
      <button type="button" onClick={()=>refresh(n=>n+1)}>ইতিহাস হালনাগাদ করুন</button>
    </>}
  </details>;
}
