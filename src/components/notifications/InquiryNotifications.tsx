'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { routingReason } from '@/lib/lead-routing/routing-status';
import { createClient } from '@/utils/supabase/client';
import { notificationRefreshEvent } from './events';

const labels = {
  assigned: ['নতুন অনুসন্ধান বরাদ্দ হয়েছে','New inquiry assigned'],
  customer_message: ['গ্রাহকের নতুন বার্তা','New customer message'],
  handover: ['AI থেকে দায়িত্ব নেওয়া বাকি','AI handover needs attention'],
  followup_overdue: ['ফলো-আপের সময় পেরিয়েছে','Follow-up overdue'],
  waiting_assignment: ['স্টাফ বরাদ্দের অপেক্ষায়','Waiting for Staff assignment'],
} as const;
type Notice = {
  key:string; id:string; kind:keyof typeof labels; at:string; channel:string; reason:string|null; unread:boolean;
};
type Feed = {rows:Notice[]; more:boolean};
type Props = {company:string; scope:'staff'|'agency'; language?:'bn'|'en'; waitingId?:string; compact?:boolean};

export default function InquiryNotifications({company,scope,language='bn',waitingId,compact=false}:Props) {
  const router = useRouter();
  const [cursor,setCursor] = useState('');
  const [refresh,setRefresh] = useState(0);
  const [result,setResult] = useState<{url:string; feed?:Feed; denied?:boolean; failed?:boolean}|null>(null);
  const [opening,setOpening] = useState<string|null>(null), [openError,setOpenError] = useState(false);
  const openingRequest = useRef<AbortController|null>(null);
  const endpoint = '/api/lead-routing/inbox/'+encodeURIComponent(company)+'/notifications';
  const base = '/management/lead-inbox/'+encodeURIComponent(company);
  const url = endpoint+'?scope='+scope+(waitingId?'&id='+encodeURIComponent(waitingId):cursor);
  const current = result?.url === url ? result : null;
  const bn = language === 'bn';
  const t = (b:string,e:string) => bn ? b : e;

  useEffect(() => {
    const controller = new AbortController();
    let reading:AbortController|null = null;
    async function read() {
      if (reading || controller.signal.aborted || document.visibilityState === 'hidden') return;
      const request=new AbortController();
      reading=request;
      try {
        const response = await fetch(url,{cache:'no-store',signal:request.signal});
        if ([401,403,404].includes(response.status)) {
          if (!controller.signal.aborted && !request.signal.aborted) setResult({url,denied:true});
        } else {
          if (!response.ok) throw Error();
          const feed:Feed = await response.json();
          if (!controller.signal.aborted && !request.signal.aborted) setResult({url,feed});
        }
      } catch {
        if (!controller.signal.aborted && !request.signal.aborted) setResult({url,failed:true});
      } finally { if (reading===request) reading=null; }
    }
    void read();
    let unsubscribe:(()=>void)|undefined;
    void createClient().then(db=>{
      if (controller.signal.aborted) return;
      let subject:string|null|undefined;
      const listener=db.auth.onAuthStateChange((event,session)=>{
        const next=session?.user.id??null;
        if (event==='SIGNED_OUT' || (subject!==undefined && subject!==next)) {
          reading?.abort(); reading=null;
          openingRequest.current?.abort(); openingRequest.current=null;
          setOpening(null); setOpenError(false); setResult(next?null:{url,denied:true});
          if (next) queueMicrotask(read);
        }
        subject=next;
      });
      unsubscribe=()=>listener.data.subscription.unsubscribe();
    }).catch(()=>{ /* Authenticated fetches continue to recheck access. */ });
    const timer = setInterval(read,30000);
    window.addEventListener(notificationRefreshEvent,read);
    document.addEventListener('visibilitychange',read);
    return () => {
      controller.abort(); reading?.abort(); unsubscribe?.(); clearInterval(timer);
      window.removeEventListener(notificationRefreshEvent,read);
      document.removeEventListener('visibilitychange',read);
      openingRequest.current?.abort(); openingRequest.current=null;
    };
  },[url,refresh]);

  async function openNotice(row:Notice) {
    if (openingRequest.current) return;
    const controller = new AbortController();
    openingRequest.current=controller; setOpening(row.key); setOpenError(false);
    try {
      const res = await fetch(endpoint+'?scope='+scope,{method:'POST',cache:'no-store',signal:controller.signal,
        headers:{'Content-Type':'application/json'},body:JSON.stringify({id:row.id,key:row.key})});
      if (!res.ok) throw Error();
      const detail:Feed = await res.json();
      const item=detail.rows[0];
      if (item?.id !== row.id || item.key !== row.key) throw Error();
      if (!controller.signal.aborted) {
        window.dispatchEvent(new Event(notificationRefreshEvent));
        router.push(item.kind==='waiting_assignment' ? base+'/waiting/'+encodeURIComponent(item.id) : base+'?id='+encodeURIComponent(item.id));
      }
    } catch {
      if (!controller.signal.aborted) {setOpenError(true);setRefresh(v=>v+1);}
    } finally {
      if (!controller.signal.aborted) setOpening(null);
      if (openingRequest.current===controller) openingRequest.current=null;
    }
  }

  if (!waitingId && (!current || current.denied)) return null;
  const allRows=current?.feed?.rows ?? [];
  const rows=compact ? allRows.slice(0,3) : allRows;
  const shown=rows.at(-1);
  return <section className="my-3 space-y-2 rounded-lg border p-3" aria-label={t('অনুসন্ধানের নোটিফিকেশন','Inquiry notifications')}>
    <h2 className="font-semibold">{waitingId?t('অপেক্ষমাণ অনুসন্ধান','Pending inquiry'):t('অনুসন্ধানের নোটিফিকেশন','Inquiry notifications')}</h2>
    {waitingId && <Link prefetch={false} className="underline" href={base+'?scope=agency'}>{t('এজেন্সির ইনবক্স','Agency inbox')}</Link>}
    {waitingId && !current && <p role="status">{t('অনুসন্ধান খোলা হচ্ছে…','Opening inquiry…')}</p>}
    {current?.denied && <p role="status">{t('এই অনুসন্ধান এখন আপনার এজেন্সির অপেক্ষমাণ তালিকায় নেই বা অনুমতি বদলেছে।','This inquiry is no longer in your agency queue, or access has changed.')}</p>}
    {current?.failed && <p role="status">{t('নোটিফিকেশন আনা যায়নি।','Notifications could not be loaded.')} <button className="underline" onClick={()=>setRefresh(n=>n+1)}>{t('আবার চেষ্টা করুন','Retry')}</button></p>}
    {openError && <p role="status">{t('অনুসন্ধান খোলা যায়নি। বর্তমান বরাদ্দ ও অনুমতি আবার দেখা হচ্ছে।','The inquiry could not be opened. Refreshing the current assignment and access.')}</p>}
    {current?.feed && !rows.length && <p>{t('এখন কোনো নোটিফিকেশন নেই।','There are no notifications on this page.')}</p>}
    <ul className="space-y-2">{rows.map(row => {
      const channel=row.channel==='website'?t('ওয়েবসাইট','Website'):row.channel==='messenger'?'Messenger':'WhatsApp';
      const title=labels[row.kind][bn?0:1];
      return <li key={row.key} className="border-b py-2">
        {waitingId?<strong>{title} · #{row.id}</strong>:
          <button className="text-left underline" disabled={opening!==null} onClick={()=>void openNotice(row)}>{title} · #{row.id}</button>}
        <div className="text-sm">{channel} · <time dateTime={row.at}>{new Date(row.at).toLocaleString(bn?'bn-BD':'en-GB',{
          timeZone:'Asia/Dhaka',dateStyle:'medium',timeStyle:'short'})}</time>{!waitingId && row.unread && ' · '+t('অপঠিত','Unread')}</div>
        {row.reason && <p className="text-sm">{routingReason(row.reason,language)}</p>}
      </li>;
    })}</ul>
    {compact && allRows.length>3 && <Link prefetch={false} className="underline" href={base+(scope==='agency'?'?scope=agency':'')}>{t('সব নোটিফিকেশন','All inquiry notifications')}</Link>}
    {!compact && !waitingId && <div className="flex gap-4">
      {cursor && <button className="underline" onClick={()=>setCursor('')}>{t('সাম্প্রতিক নোটিফিকেশন','Latest notifications')}</button>}
      {current?.feed?.more && shown && <button className="underline" onClick={()=>setCursor('&'+new URLSearchParams({beforeTime:shown.at,beforeKey:shown.key}))}>{t('আগের নোটিফিকেশন','Older notifications')}</button>}
    </div>}
  </section>;
}
