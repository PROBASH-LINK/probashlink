'use client';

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
const time = new Intl.DateTimeFormat('bn-BD', {timeZone: 'Asia/Dhaka', dateStyle: 'short', timeStyle: 'short'});

function DeliveryRows({agency, inquiry}: {agency: string; inquiry?: string}) {
  const [data, setData] = useState<Entry[] | Record<string, number> | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    const query = new URLSearchParams({agency});
    if (inquiry) query.set('inquiry', inquiry);
    let busy = false;
    async function load() {
      if (busy || document.visibilityState === 'hidden') return;
      busy = true;
      try {
        const response = await fetch('/api/lead-routing/whatsapp-delivery?' + query, {cache: 'no-store', signal: controller.signal});
        if (!response.ok) throw Error();
        const body = await response.json();
        if (controller.signal.aborted) return;
        if (inquiry ? !Array.isArray(body) : !body || typeof body !== 'object' || Array.isArray(body)) throw Error();
        setData(body);
        setFailed(false);
      } catch {
        if (!controller.signal.aborted) {
          setData(null);
          setFailed(true);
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
  }, [agency, inquiry]);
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

export default function WhatsAppDelivery({agency, inquiry}: {agency: string; inquiry?: string}) {
  const [open, setOpen] = useState(false);
  return <details onToggle={e => setOpen(e.currentTarget.open)}>
    <summary>{inquiry ? 'WhatsApp উত্তরের অবস্থা' : 'WhatsApp পাঠানো ও ডেলিভারি · গত ৩০ দিন'}</summary>
    {open && <DeliveryRows key={agency + ':' + (inquiry ?? '')} agency={agency} inquiry={inquiry}/>}
  </details>;
}
