'use client';

import {useState} from 'react';
import {useManagementSectionVisible} from '@/components/master-dashboard/AgencySectionVisibility';
import {useQuery} from '@tanstack/react-query';
import {PieChart,Pie,Cell} from 'recharts';
import {useAgencyLabel} from '@/components/master-dashboard/AgencyAccordion';
import widget from './management-widgets.module.css';

const channels = {whatsapp: 'WhatsApp', messenger: 'Messenger'} as const;
type Channel = keyof typeof channels;
type Activity = {incoming: number; incomingFailed: number; outgoingAttempts: number;
  aiWithProviderEvidence: number; failed: number; uncertain: number};
type Recovery = {lastReceived: string | null; pending: number; failed: number; conflicts: number};
type Snapshot = {asOf: string; channels: Record<Channel, Activity>; recovery: Record<Channel, Recovery> | null;
  agentReview: Partial<Record<Channel, number>> | null; whatsappSenderConfigured: boolean};
const metrics = [
  ['incoming','প্রাপ্ত বার্তা'], ['outgoingAttempts','পাঠানোর চেষ্টা'],
  ['aiWithProviderEvidence','Meta-তে গৃহীত বা পাঠানো AI উত্তর'],
  ['failed','ডেলিভারি ব্যর্থ'], ['uncertain','পাঠানোর ফল অনিশ্চিত'], ['incomingFailed','ইনবক্সে কপি ব্যর্থ'],
] as const;
const channelKeys = Object.keys(channels) as Channel[];
const count = new Intl.NumberFormat('bn-BD');
const date = new Intl.DateTimeFormat('bn-BD', {timeZone:'Asia/Dhaka', dateStyle:'short', timeStyle:'short'});
const validCount=(value:unknown)=>typeof value==='number'&&Number.isSafeInteger(value)&&value>=0;

export function useMetaActivity(agency:string, enabled=true) {
  const visible=useManagementSectionVisible();
  const query=useQuery<Snapshot>({
    queryKey:['master-meta-channel-activity',agency],enabled:enabled&&visible,staleTime:30000,gcTime:0,retry:false,refetchInterval:30000,
    queryFn:async({signal})=>{
      const params=new URLSearchParams({view:'meta-activity'});
      if(agency!=='all') params.set('agency',agency);
      const response=await fetch('/api/admin/communication?'+params,{cache:'no-store',signal});
      if(!response.ok) throw Error(response.status===403?'META_ACTIVITY_DENIED':response.status===401?'META_ACTIVITY_SESSION':'META_ACTIVITY_UNAVAILABLE');
      const snapshot:Snapshot=await response.json();
      if(!Number.isFinite(Date.parse(snapshot.asOf))||typeof snapshot.whatsappSenderConfigured!=='boolean'||
         !channelKeys.every(k=>metrics.every(([field])=>validCount(snapshot.channels?.[k]?.[field]))))
        throw Error('META_ACTIVITY_UNAVAILABLE');
      const review=snapshot.agentReview,recovery=snapshot.recovery;
      const reviewKnown=review && typeof review==='object' && !Array.isArray(review) &&
        channelKeys.every(k=>review[k]===undefined||validCount(review[k]));
      const recoveryKnown=agency==='all' && recovery && channelKeys.every(k=>{
        const row=recovery[k];
        return row && [row.pending,row.failed,row.conflicts].every(validCount) &&
          (row.lastReceived===null || (typeof row.lastReceived==='string' && Number.isFinite(Date.parse(row.lastReceived))));
      });
      return {...snapshot,agentReview:reviewKnown?review:null,recovery:recoveryKnown?recovery:null};
    },
  });
  return {data:query.isError?null:query.data??null,failed:query.isError,error:query.error?.message,refresh:()=>query.refetch()};
}

function ActivityRows({agency,visual=false}: {agency:string;visual?:boolean}) {
  const activity=useMetaActivity(agency);
  return <MetaActivityRecords agency={agency} activity={activity} visual={visual}/>;
}

export function MetaActivityRecords({agency,activity,visual=false}:{
  agency:string;activity:ReturnType<typeof useMetaActivity>;visual?:boolean;
}) {
  const {data,failed,refresh}=activity;
  const label=useAgencyLabel();
  if (failed) return <p role="alert">কেন্দ্রীয় হিসাব পাওয়া যায়নি। <button type="button" onClick={()=>void refresh()}>আবার দেখুন</button></p>;
  if (!data) return <p role="status">লোড হচ্ছে…</p>;
  const {agentReview,recovery} = data;
  const incoming=channelKeys.map(channel=>({name:channels[channel],value:data.channels[channel].incoming}));
  const total=incoming.reduce((sum,row)=>sum+row.value,0);
  return <>
    {visual&&<figure className={widget.figure}>
      <figcaption>{label(['Meta-তে প্রাপ্ত বার্তা · গত ৩০ দিন','Incoming Meta messages · last 30 days'])}</figcaption>
      {total>0?<div className={widget.donut}>
        <div aria-hidden="true"><PieChart width={92} height={92}><Pie data={incoming} dataKey="value" innerRadius={29} outerRadius={40} isAnimationActive={false}>
          {channelKeys.map((key,i)=><Cell key={key} fill={i?'var(--agency-blue)':'var(--agency-green)'} stroke="var(--agency-surface)"/>)}
        </Pie></PieChart></div>
        <ul>{incoming.map(row=><li key={row.name}>{row.name} <strong>{row.value.toLocaleString()}</strong></li>)}</ul>
      </div>:<p>{label(['এই সময়ে Meta-তে কোনো প্রাপ্ত বার্তা নেই।','No incoming Meta messages in this period.'])}</p>}
    </figure>}
    <p>অফিসিয়াল WhatsApp sender-এর কেন্দ্রীয় সেটিং · {data.whatsappSenderConfigured?'সংরক্ষিত':'অসম্পূর্ণ'}</p>
    <table><caption>গত ৩০ দিনের কেন্দ্রীয় বার্তা</caption><thead><tr><th scope="col">কার্যক্রম</th>
      {channelKeys.map(k=><th scope="col" key={k}>{channels[k]}</th>)}</tr></thead>
      <tbody>{metrics.map(([field,title])=><tr key={field}><th scope="row">{title}</th>
        {channelKeys.map(k=><td key={k}>{count.format(data.channels[k][field])}</td>)}</tr>)}</tbody></table>
    <p>AI প্রক্রিয়ায় চেষ্টা শেষ, পর্যালোচনাধীন · {agentReview===null?'হিসাব পাওয়া যায়নি':
      channelKeys.map(k=>channels[k]+' '+count.format(agentReview[k]??0)).join(' · ')}</p>
    {agency==='all' && (recovery ? <table><caption>স্বাক্ষরিত ইভেন্টের বর্তমান পুনঃপ্রক্রিয়াকরণ</caption>
      <thead><tr><th>চ্যানেল</th><th>সর্বশেষ গ্রহণ · ঢাকা</th><th>সারিতে</th><th>ব্যর্থ</th><th>অমিল</th></tr></thead>
      <tbody>{channelKeys.map(k=>{const row=recovery[k];return <tr key={k}><th scope="row">{channels[k]}</th>
        <td>{row.lastReceived ? date.format(new Date(row.lastReceived)) : 'কোনো রেকর্ড নেই'}</td>
        <td>{count.format(row.pending)}</td><td>{count.format(row.failed)}</td>
        <td>{count.format(row.conflicts)}</td></tr>})}</tbody></table> :
      <p>স্বাক্ষরিত ইভেন্টের পুনঃপ্রক্রিয়াকরণের হিসাব পাওয়া যায়নি।</p>)}
    <p>হালনাগাদ · {date.format(new Date(data.asOf))} (ঢাকা)</p>
  </>;
}

export default function MetaChannelActivity({agency,embedded=false}: {agency:string;embedded?:boolean}) {
  const [open,setOpen] = useState(false);
  if(embedded) return <ActivityRows key={agency} agency={agency} visual/>;
  return <details onToggle={e=>setOpen(e.currentTarget.open)}>
    <summary>Meta বার্তা ও প্রক্রিয়াকরণের অবস্থা</summary>
    {open && <ActivityRows key={agency} agency={agency}/>}
  </details>;
}
