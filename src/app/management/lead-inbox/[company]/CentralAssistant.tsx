'use client';
import { useEffect, useRef, useState } from 'react';

export default function CentralAssistant({company,id,version,canApply,onApply}:{
  company:string;id:string;version:string;canApply:boolean;onApply:(draft:string)=>void;
}) {
  const [suggestion,setSuggestion]=useState('');
  const [message,setMessage]=useState('');
  const [busy,setBusy]=useState(false);
  const controller=useRef<AbortController|null>(null);
  useEffect(()=>()=>controller.current?.abort(),[]);
  async function draft() {
    controller.current?.abort();
    const run=new AbortController();
    controller.current=run;
    setBusy(true);setSuggestion('');setMessage('');
    try {
      const res=await fetch('/api/lead-routing/inbox/'+encodeURIComponent(company)+'/assistant',{
        method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,version}),signal:run.signal});
      const body=await res.json();
      if (run.signal.aborted) return;
      if (res.ok && body.state==='draft' && typeof body.draft==='string') setSuggestion(body.draft);
      else setMessage('এই অনুসন্ধানের বিষয় ও অনুমতি যাচাই করে নিজে উত্তর দিন।');
    } catch { if (!run.signal.aborted) setMessage('খসড়া পাওয়া যায়নি।'); }
    finally { if (!run.signal.aborted) setBusy(false); }
  }
  return <div className="space-y-2">
    <button type="button" onClick={draft} disabled={busy}>AI-এর সাহায্যে খসড়া তৈরি করুন</button>
    {message && <p role="status">{message}</p>}
    {suggestion && <>
      <p role="status">{suggestion}</p>
      <button type="button" disabled={!canApply} onClick={()=>{onApply(suggestion);setSuggestion('');}}>পর্যালোচনার জন্য উত্তরে যোগ করুন</button>
    </>}
  </div>;
}
