'use client';
import { useEffect, useRef, useState } from 'react';

export default function CentralAssistant({company,id}:{company:string;id:string}) {
  const [result,show]=useState('');
  const [busy,setBusy]=useState(false);
  const controller=useRef<AbortController|null>(null);
  useEffect(()=>()=>controller.current?.abort(),[]);
  async function draft() {
    controller.current?.abort();
    const run=new AbortController();
    controller.current=run;
    setBusy(true);show('');
    try {
      const res=await fetch('/api/lead-routing/inbox/'+encodeURIComponent(company)+'/assistant',{
        method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id}),signal:run.signal});
      const body=await res.json();
      if (!run.signal.aborted) show(res.ok && body.state==='draft' && typeof body.draft==='string'
        ?body.draft:'এই অনুসন্ধানের বিষয় ও অনুমতি যাচাই করে নিজে উত্তর দিন।');
    } catch { if (!run.signal.aborted) show('খসড়া পাওয়া যায়নি।'); }
    finally { if (!run.signal.aborted) setBusy(false); }
  }
  return <div><button type="button" onClick={draft} disabled={busy}>উত্তরের খসড়া তৈরি করুন</button>
    {result && <p role="status">{result}</p>}</div>;
}
