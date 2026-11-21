'use client';

import {useEffect, useState} from 'react';
import Link from 'next/link';
import {inboxSearchLimit} from '@/lib/lead-routing/inbox-work';
import {channelName} from './ConversationHistory';

type Hit = {id: string; topic: string | null; country: string | null; channel: string};
type Search = {items: Hit[]; next: string | null};

export default function InquirySearch({endpoint, agencyView, href}: {
  endpoint: string; agencyView: boolean; href: (id: string) => string;
}) {
  const [input,setInput] = useState(''), [term,setTerm] = useState(''), [before,setBefore] = useState('');
  const [page,setPage] = useState<Search | null>(null), [error,setError] = useState('');
  useEffect(() => {
    if (!term) return;
    const controller = new AbortController();
    let reading=false;
    async function read() {
      if (reading || document.visibilityState==='hidden') return;
      reading=true;
      try {
        const response = await fetch(endpoint+'/search', {method:'POST', cache:'no-store', signal:controller.signal,
          headers:{'Content-Type':'application/json'}, body:JSON.stringify({query:term,scope:agencyView?'agency':'staff',before:before||null})});
        if (!response.ok) throw Error();
        const result = await response.json();
        if (!controller.signal.aborted) {setPage(result);setError('');}
      } catch {if (!controller.signal.aborted) {setPage(null);setError('অনুসন্ধানের ফল দেখা যায়নি।');}}
      finally {reading=false;}
    }
    void read();
    const timer=window.setInterval(read,30000);
    document.addEventListener('visibilitychange',read);
    return () => {controller.abort();clearInterval(timer);document.removeEventListener('visibilitychange',read);};
  },[endpoint,agencyView,term,before]);
  return <section className="space-y-2">
    <form className="flex flex-wrap items-end gap-2" onSubmit={e=>{
      e.preventDefault();
      if (input.trim()!==term || before) {setPage(null);setError('');setBefore('');setTerm(input.trim());}
    }}>
      <label>Inquiry নম্বর, বিষয়, দেশ বা চ্যানেল
        <input type="search" value={input} maxLength={inboxSearchLimit} className="block rounded border p-1"
          onChange={e=>{setInput(e.target.value);if (!e.target.value.trim()) {setTerm('');setBefore('');setPage(null);setError('');}}}/>
      </label><button type="submit" disabled={!input.trim()}>খুঁজুন</button>
    </form>
    {term && (error?<p role="alert">{error}</p>:!page?<p role="status">খোঁজা হচ্ছে…</p>:<>
      {!page.items.length && <p>আপনার অনুমোদিত অনুসন্ধানে কোনো ফল পাওয়া যায়নি।</p>}
      <ul>{page.items.map(hit=><li key={hit.id}><Link prefetch={false} href={href(hit.id)} className="underline">
        Inquiry #{hit.id} · {[hit.topic,hit.country,channelName(hit.channel)].filter(Boolean).join(' · ')}
      </Link></li>)}</ul>
      {page.next && <button type="button" onClick={()=>{setPage(null);setBefore(page.next!);}}>পরের ফলাফল</button>}
    </>)}
  </section>;
}
