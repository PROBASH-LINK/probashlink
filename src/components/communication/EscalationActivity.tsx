'use client';

import {useState} from 'react';
import {useQuery} from '@tanstack/react-query';
import {useManagementSectionVisible} from '@/components/master-dashboard/AgencySectionVisibility';
import {useAgencyLabel} from '@/components/master-dashboard/AgencyAccordion';
import {isSlaKind,slaLabels,type SlaKind} from '@/lib/lead-routing/operations-policy';
import {stamp} from '@/lib/lead-routing/master-communication-report';
import styles from './management-widgets.module.css';

type Notice={id:string;conversation:string;kind:SlaKind;openedAt:string};
const positiveId=(value:unknown)=>typeof value==='string'&&/^[1-9]\d*$/.test(value);

export default function EscalationActivity({agency}:{agency:string}) {
  const label=useAgencyLabel();
  const [cursors,setCursors]=useState<string[]>([]);
  const before=cursors.at(-1),visible=useManagementSectionVisible();
  const result=useQuery({queryKey:['agency-inbox-escalations',agency,before??''],enabled:visible,retry:false,gcTime:0,
    queryFn:async({signal})=>{
      const query=new URLSearchParams({workflow:'escalations'});
      if(before) query.set('before',before);
      const response=await fetch('/api/lead-routing/inbox/'+encodeURIComponent(agency)+'?'+query,{cache:'no-store',signal});
      if(!response.ok) throw Error(response.status===403?'DENIED':'UNAVAILABLE');
      const data:{rows:Notice[];more:boolean}=await response.json();
      if(!Array.isArray(data.rows)||typeof data.more!=='boolean'||!data.rows.every(row=>positiveId(row.id)&&positiveId(row.conversation)&&
        isSlaKind(row.kind)&&Number.isFinite(Date.parse(row.openedAt)))) throw Error('UNAVAILABLE');
      return data;
    }});
  if(result.isError) return <p role="status">{result.error.message==='DENIED'?label(['বিস্তারিত দেখতে এজেন্সির সুপারভাইজার অনুমতি প্রয়োজন।','Agency supervisor access is required for the event timeline.']):
      label(['এসকেলেশন ইভেন্ট পাওয়া যায়নি।','Escalation events are unavailable.'])} <button type="button" onClick={()=>void result.refetch()}>{label(['আবার চেষ্টা করুন','Retry'])}</button></p>;
  if(!result.data) return <p role="status">{label(['এসকেলেশন পড়া হচ্ছে…','Loading escalation events…'])}</p>;
  const {rows,more}=result.data,last=rows.at(-1);
  return <><ol className={styles.timeline}>{rows.map(row=><li key={row.id}><time dateTime={row.openedAt}>{stamp(row.openedAt)}</time> · #{row.conversation} · {slaLabels[row.kind]}</li>)}</ol>
    {!rows.length&&<p>{label(['সক্রিয় এসকেলেশন নেই।','No active escalations.'])}</p>}
    {before&&<button type="button" onClick={()=>setCursors(list=>list.slice(0,-1))}>{label(['আগের পাতা','Previous page'])}</button>}
    {more&&last&&<button type="button" onClick={()=>setCursors(list=>[...list,last.id])}>{label(['পরের পাতা','Next page'])}</button>}</>;
}
