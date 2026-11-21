'use client';
import {useManagementSectionVisible} from '@/components/master-dashboard/AgencySectionVisibility';
import {useAgencyLabel} from '@/components/master-dashboard/AgencyAccordion';
import styles from '@/components/master-dashboard/agency-record-widgets.module.css';

import { useEffect, useState } from 'react';

type Entry = {
  attempt: string;
  source: string;
  status: string;
  started_at: string;
  receipt_at: string | null;
  error_code: number | null;
  excerpt: string | null;
};
const labels: Record<string, string> = {
  sending: 'পাঠানো হচ্ছে', review: 'পাঠানোর ফল অনিশ্চিত', accepted: 'Meta গ্রহণ করেছে',
  sent: 'পাঠানো হয়েছে', delivered: 'ডেলিভারি হয়েছে', read: 'পড়া হয়েছে', failed: 'ব্যর্থ',
};
const english:Record<string,string>={sending:'Sending',review:'Uncertain',accepted:'Accepted by Meta',sent:'Sent',delivered:'Delivered',read:'Read',failed:'Failed'};
const time = new Intl.DateTimeFormat('bn-BD', {timeZone: 'Asia/Dhaka', dateStyle: 'short', timeStyle: 'short'});

function DeliveryRows({agency, inquiry, embedded=false}: {agency: string; inquiry?: string;embedded?:boolean}) {
  const visible=useManagementSectionVisible();
  const label=useAgencyLabel();
  const [data, setData] = useState<Entry[] | Record<string, number> | null>(null);
  const [failed,setFailed]=useState<'session'|'denied'|'unavailable'|null>(null);
  const [revision,setRevision]=useState(0);
  useEffect(() => {
    if(!visible)return;
    const controller = new AbortController();
    const query = new URLSearchParams({agency});
    if (inquiry) query.set('inquiry', inquiry);
    let busy = false;
    async function load() {
      if (busy || document.visibilityState === 'hidden') return;
      busy = true;
      try {
        const response = await fetch('/api/lead-routing/whatsapp-delivery?' + query, {cache: 'no-store', signal: controller.signal});
        if (!response.ok) throw Error(response.status===401?'session':response.status===403?'denied':'unavailable');
        const body = await response.json();
        if (controller.signal.aborted) return;
        if (inquiry ? !Array.isArray(body) : !body || typeof body !== 'object' || Array.isArray(body)) throw Error();
        if(embedded&&!inquiry&&!Object.values(body).every(n=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0)) throw Error();
        setData(body);
        setFailed(null);
      } catch(error) {
        if (!controller.signal.aborted) {
          setData(null);
          setFailed(error instanceof Error && (error.message==='session'||error.message==='denied')?error.message:'unavailable');
        }
      } finally {
        busy = false;
      }
    }
    void load();
    const timer = window.setInterval(load, 30000);
    document.addEventListener('visibilitychange', load);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', load);
    };
  }, [agency, inquiry, visible, embedded, revision]);
  if(embedded&&!inquiry){
    if(failed) return <p role="alert">{failed==='denied'?label(['ডেলিভারি রিপোর্ট দেখার অনুমতি নেই।','Permission denied for the delivery report.']):
      failed==='session'?label(['মাস্টার অ্যাকাউন্টে আবার সাইন ইন করুন।','Sign in to the Master account again.']):
      label(['ডেলিভারি রিপোর্ট পাওয়া যায়নি।','Delivery report unavailable.'])}
      {failed==='unavailable'&&<> <button type="button" onClick={()=>setRevision(v=>v+1)}>{label(['আবার চেষ্টা','Retry'])}</button></>}</p>;
    if(!data||Array.isArray(data)) return <p role="status">{label(['ডেলিভারি রিপোর্ট লোড হচ্ছে…','Loading delivery report…'])}</p>;
    const entries=Object.entries(data);
    if(!entries.length) return <p>{label(['গত ৩০ দিনে এই পরিসরে পাঠানোর রেকর্ড নেই।','No WhatsApp send records in this scope during the last 30 days.'])}</p>;
    return <div className={styles.scroll}><table className={styles.table} aria-label={label(['WhatsApp ডেলিভারির হিসাব','WhatsApp delivery counts'])}>
      <thead><tr><th>{label(['ডেলিভারির অবস্থা','Delivery status'])}</th><th>{label(['রেকর্ড','Records'])}</th></tr></thead>
      <tbody>{entries.map(([key,n])=><tr key={key}><th scope="row">{label([labels[key]??key,english[key]??key])}</th>
        <td>{n.toLocaleString(label(['bn-BD','en-GB']))}</td></tr>)}</tbody></table></div>;
  }
  if (failed) return <p role="alert">WhatsApp বার্তার অবস্থা লোড করা যায়নি।</p>;
  if (!data) return <p role="status">লোড হচ্ছে…</p>;
  if (Array.isArray(data)) {
    if (!data.length) return <p>এই অনুসন্ধানে WhatsApp থেকে পাঠানোর রেকর্ড নেই।</p>;
    return <ul>{data.map(row => <li key={row.attempt}>
      <strong>{row.source === 'staff' ? 'স্টাফ' : 'AI'} · {labels[row.status] ?? row.status}</strong>
      {row.excerpt && <p>{row.excerpt}</p>}
      <time dateTime={row.receipt_at ?? row.started_at}>{time.format(new Date(row.receipt_at ?? row.started_at))}</time>
      {row.status === 'failed' && row.error_code != null && <> · Meta error {row.error_code}</>}
    </li>)}</ul>;
  }
  const totals = Object.entries(data);
  return totals.length ? <ul>{totals.map(([state, count]) => <li key={state}>{labels[state] ?? state} · {count}</li>)}</ul>
    : <p>গত ৩০ দিনে এই পরিসরে WhatsApp পাঠানোর রেকর্ড নেই।</p>;
}

export default function WhatsAppDelivery({agency, inquiry,embedded=false}: {agency: string; inquiry?: string;embedded?:boolean}) {
  const [open, setOpen] = useState(false);
  if(embedded&&!inquiry) return <DeliveryRows key={agency} agency={agency} embedded/>;
  return <details onToggle={e => setOpen(e.currentTarget.open)}>
    <summary>{inquiry ? 'WhatsApp উত্তরের অবস্থা' : 'WhatsApp পাঠানো ও ডেলিভারি · গত ৩০ দিন'}</summary>
    {open && <DeliveryRows key={agency + ':' + (inquiry ?? '')} agency={agency} inquiry={inquiry}/>}
  </details>;
}
