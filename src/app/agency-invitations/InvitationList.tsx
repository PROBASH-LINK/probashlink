'use client';

import {useState} from 'react';
import {useRouter} from 'next/navigation';
import type {Invitation} from '@/lib/agency-dashboard/invitations';
import {pick, type Copy, type EnterpriseLanguage} from '@/lib/enterprise-ui/preferences';
import {statusTone} from '@/lib/enterprise-ui/status';
import {pageStyles as s} from '@/components/enterprise-ui/page-styles';

const roles: Record<Invitation['role'], Copy> = {finance_staff:['Finance Staff','অর্থ বিভাগের কর্মী'], operations_staff:['Operations Staff','অপারেশন কর্মী'], team_leader:['Team Leader','টিম লিডার'], marketing_staff:['Marketing Staff','মার্কেটিং কর্মী']};
const states: Record<Invitation['state'], Copy> = {pending:['Awaiting your reply','উত্তর অপেক্ষমাণ'], accepted:['Accepted','সম্মতি দেওয়া হয়েছে'], declined:['Declined','প্রত্যাখ্যাত'], fulfilled:['Role and permissions active','ভূমিকা ও অনুমতি কার্যকর'], expired:['Expired','মেয়াদ শেষ']};

export default function InvitationList({invitations, language = 'bn'}:{invitations:Invitation[]; language?: EnterpriseLanguage}) {
  const router=useRouter();
  const t=(copy:Copy)=>pick(language,copy);
  const [decision,setDecision]=useState<{id:string;accept:boolean}|null>(null);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState<Copy|null>(null);
  async function confirm() {
    if (!decision || busy) return;
    setBusy(true);setMessage(null);
    try {
      const result=await fetch('/api/agency-admin/invitations',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({...decision,confirmed:true}),cache:'no-store',signal:AbortSignal.timeout(10000)});
      if (result.status===401 || result.status===403) {window.location.replace('/login');return;}
      setMessage(result.ok?['Your reply has been saved.','আপনার উত্তর সংরক্ষিত হয়েছে।']:result.status===409?['Check the invitation’s current state again.','আমন্ত্রণের বর্তমান অবস্থা আবার দেখুন।']:['The invitation could not be verified.','আমন্ত্রণ যাচাই করা যায়নি।']);
      setDecision(null);router.refresh();
    } catch {setMessage(['Your reply could not be verified. Check the current state again.','উত্তর যাচাই করা যায়নি। বর্তমান অবস্থা আবার দেখুন।']);setDecision(null);router.refresh();}
    finally {setBusy(false);}
  }
  const when=(value:string)=>new Intl.DateTimeFormat(language==='bn'?'bn-BD':'en-GB',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Dhaka'}).format(new Date(value));
  return <><p role="status" aria-live="polite" className={message?s.status:undefined} data-tone="success">{message?t(message):''}</p>
    {!invitations.length && <p className={s.status}>{t(['There are no invitations for this account.','এই অ্যাকাউন্টে কোনো আমন্ত্রণ নেই।'])}</p>}
    <ul className={s.choices} style={{gap:12}}>{invitations.map(item=><li key={item.id} className={s.item}>
      <div style={{display:'flex',justifyContent:'space-between',gap:12,flexWrap:'wrap',alignItems:'center'}}><h2>{item.agencyName}</h2><span className={s.badge} data-tone={statusTone(item.state)}>{t(states[item.state])}</span></div>
      <p className={s.meta}>{t(roles[item.role])}</p>
      <p className={s.meta}>{t(['Expires','মেয়াদ'])} {when(item.expiresAt)} ({t(['Dhaka','ঢাকা'])})</p>
      {item.state==='pending' && (decision?.id===item.id ? <div className={s.buttons} style={{alignItems:'center'}}>
        <p className={s.meta}>{decision.accept?t(['Accept this role invitation?','এই ভূমিকার আমন্ত্রণ গ্রহণ করবেন?']):t(['Decline this invitation?','এই আমন্ত্রণ প্রত্যাখ্যান করবেন?'])}</p>
        <button type="button" className={`${s.button} ${s.primary}`} disabled={busy} onClick={confirm}>{t(['Confirm','নিশ্চিত করুন'])}</button>
        <button type="button" className={s.button} disabled={busy} onClick={()=>setDecision(null)}>{t(['Back','ফিরুন'])}</button></div>
      : <div className={s.buttons}><button className={`${s.button} ${s.primary}`} disabled={busy} onClick={()=>setDecision({id:item.id,accept:true})}>{t(['Accept','গ্রহণ করুন'])}</button>
        <button className={s.button} disabled={busy} onClick={()=>setDecision({id:item.id,accept:false})}>{t(['Decline','প্রত্যাখ্যান করুন'])}</button></div>)}
    </li>)}</ul></>;
}
