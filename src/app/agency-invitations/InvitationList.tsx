'use client';

import {useState} from 'react';
import {useRouter} from 'next/navigation';
import type {Invitation} from '@/lib/agency-dashboard/invitations';

const roles = {finance_staff:'Finance Staff', operations_staff:'Operations Staff', team_leader:'Team Leader', marketing_staff:'Marketing Staff'};
const states = {pending:'উত্তর অপেক্ষমাণ', accepted:'সম্মতি দেওয়া হয়েছে', declined:'প্রত্যাখ্যাত', fulfilled:'ভূমিকা ও অনুমতি কার্যকর', expired:'মেয়াদ শেষ'};
const button = 'rounded-lg border px-3 py-2 text-sm disabled:opacity-50';

export default function InvitationList({invitations}:{invitations:Invitation[]}) {
  const router=useRouter();
  const [decision,setDecision]=useState<{id:string;accept:boolean}|null>(null);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  async function confirm() {
    if (!decision || busy) return;
    setBusy(true);setMessage('');
    try {
      const result=await fetch('/api/agency-admin/invitations',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({...decision,confirmed:true}),cache:'no-store',signal:AbortSignal.timeout(10000)});
      if (result.status===401 || result.status===403) {window.location.replace('/login');return;}
      setMessage(result.ok?'আপনার উত্তর সংরক্ষিত হয়েছে।':result.status===409?'আমন্ত্রণের বর্তমান অবস্থা আবার দেখুন।':'আমন্ত্রণ যাচাই করা যায়নি।');
      setDecision(null);router.refresh();
    } catch {setMessage('উত্তর যাচাই করা যায়নি। বর্তমান অবস্থা আবার দেখুন।');setDecision(null);router.refresh();}
    finally {setBusy(false);}
  }
  return <><p role="status" aria-live="polite">{message}</p>
    {!invitations.length && <p>এই অ্যাকাউন্টে কোনো আমন্ত্রণ নেই।</p>}
    <ul className="space-y-3">{invitations.map(item=><li key={item.id} className="space-y-2 rounded-xl border p-4">
      <h2 className="text-lg font-semibold">{item.agencyName}</h2><p>{roles[item.role]} · {states[item.state]}</p>
      <p className="text-sm">মেয়াদ {new Intl.DateTimeFormat('bn-BD',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Dhaka'}).format(new Date(item.expiresAt))} (ঢাকা)</p>
      {item.state==='pending' && (decision?.id===item.id ? <div className="space-y-2">
        <p>{decision.accept?'এই ভূমিকার আমন্ত্রণ গ্রহণ করবেন?':'এই আমন্ত্রণ প্রত্যাখ্যান করবেন?'}</p>
        <button type="button" className={button} disabled={busy} onClick={confirm}>নিশ্চিত করুন</button>{' '}
        <button type="button" className={button} disabled={busy} onClick={()=>setDecision(null)}>ফিরুন</button></div>
      : <div className="flex gap-2"><button className={button} disabled={busy} onClick={()=>setDecision({id:item.id,accept:true})}>গ্রহণ করুন</button>
        <button className={button} disabled={busy} onClick={()=>setDecision({id:item.id,accept:false})}>প্রত্যাখ্যান করুন</button></div>)}
    </li>)}</ul></>;
}
