'use client';

import {useEffect, useState} from 'react';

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

function ActivityRows({agency}: {agency: string}) {
  const [data,setData] = useState<Snapshot | null>(null);
  const [failed,setFailed] = useState(false);
  const [revision,refresh] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({view:'meta-activity'});
    if (agency !== 'all') params.set('agency',agency);
    let busy = false;
    async function read() {
      if (busy || document.visibilityState === 'hidden') return;
      busy = true;
      try {
        const res = await fetch('/api/admin/communication?'+params,{cache:'no-store',signal:controller.signal});
        if (!res.ok) throw Error();
        const snapshot: Snapshot = await res.json();
        if (!Number.isFinite(Date.parse(snapshot.asOf)) || typeof snapshot.whatsappSenderConfigured !== 'boolean' ||
            !channelKeys.every(k => metrics.every(([field]) => Number.isSafeInteger(snapshot.channels?.[k]?.[field]))))
          throw Error();
        if (!controller.signal.aborted) {setData(snapshot); setFailed(false);}
      } catch {
        if (!controller.signal.aborted) {setData(null); setFailed(true);}
      } finally {busy = false;}
    }
    void read();
    const timer = window.setInterval(read,30000);
    document.addEventListener('visibilitychange',read);
    return () => {controller.abort(); window.clearInterval(timer); document.removeEventListener('visibilitychange',read);};
  },[agency,revision]);
  if (failed) return <p role="alert">কেন্দ্রীয় হিসাব পাওয়া যায়নি। <button type="button" onClick={()=>refresh(n=>n+1)}>আবার দেখুন</button></p>;
  if (!data) return <p role="status">লোড হচ্ছে…</p>;
  const {agentReview,recovery} = data;
  return <>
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

export default function MetaChannelActivity({agency}: {agency: string}) {
  const [open,setOpen] = useState(false);
  return <details onToggle={e=>setOpen(e.currentTarget.open)}>
    <summary>Meta বার্তা ও প্রক্রিয়াকরণের অবস্থা</summary>
    {open && <ActivityRows key={agency} agency={agency}/>}
  </details>;
}
