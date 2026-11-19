'use client';

import { useEffect, useState, type FormEvent } from 'react';
type Row = {id:string;name:string|null;published:boolean|null;approved:boolean;receiving:boolean};
const url = '/api/admin/marketplace-agencies';

export default function CentralAgencyRegistry({canRegister}:{canRegister:boolean}) {
  const [rows,setRows] = useState<Row[]>([]);
  const [revision,refresh] = useState(0);
  const [message,setMessage] = useState('');
  const [saving,setSaving] = useState(false);
  useEffect(() => {
    const abort = new AbortController();
    fetch(url,{signal:abort.signal,cache:'no-store'}).then(async response => {
      if (!response.ok) throw Error();
      const body = await response.json();
      if (!Array.isArray(body.agencies)) throw Error();
      if (!abort.signal.aborted) setRows(body.agencies);
    }).catch(() => { if (!abort.signal.aborted) { setRows([]); setMessage('এজেন্সি তালিকা পড়া যায়নি।'); } });
    return () => abort.abort();
  },[revision]);
  async function register(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setSaving(true);
    try {
      const response = await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({id:data.get('id'),name:data.get('name'),registration:data.get('registration'),
          kind:data.get('kind'),publish:data.get('publish')==='on'})});
      if (!response.ok) {
        setMessage(response.status===409?'এই আইডি ইতিমধ্যে ব্যবহৃত হয়েছে।':'এজেন্সি সংরক্ষণ করা যায়নি।');
        return;
      }
      form.reset(); window.dispatchEvent(new Event('marketplace-agency-registered')); setMessage('এজেন্সি সংরক্ষিত হয়েছে।'); refresh(v => v+1);
    } catch { setMessage('সংযোগ পাওয়া যায়নি। একই আইডি ও তথ্য দিয়ে আবার চেষ্টা করুন।'); }
    finally { setSaving(false); }
  }
  return <details className="rounded-lg border p-4">
    <summary>কেন্দ্রীয় এজেন্সি তালিকা ({rows.length})</summary>
    <ul>{rows.map(row => <li key={row.id}>{row.name || row.id} · {row.published?'প্রকাশিত':'অপ্রকাশিত'} · {row.approved && row.receiving?'গ্রহণ চালু':'গ্রহণ বন্ধ'}</li>)}</ul>
    {canRegister && <form onSubmit={register} className="grid gap-2">
      <label>এজেন্সি আইডি <input name="id" required maxLength={60} pattern="[a-z][a-z0-9]*(-[a-z0-9]+)*" /></label>
      <label>প্রকাশ্য নাম <input name="name" required maxLength={120} /></label>
      <label>নিবন্ধন নম্বর <input name="registration" maxLength={80} /></label>
      <label>প্রতিষ্ঠানের ধরন <select name="kind"><option value="recruiting">রিক্রুটিং</option><option value="travel">ট্রাভেল</option></select></label>
      <label><input type="checkbox" name="publish" /> পাবলিক ডিরেক্টরিতে পরিচয় প্রকাশ করুন</label>
      <button disabled={saving} type="submit">এজেন্সি যোগ করুন</button>
    </form>}
    <p role="status">{message}</p>
  </details>;
}
