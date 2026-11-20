'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { companies, isCompanyId } from '@/lib/companies/catalog';
import { isSlaKind, slaLabels, supportsStaffReminder, validMinutes, type SlaKind } from '@/lib/lead-routing/operations-policy';

const metrics = {
  aiHandled: 'AI উত্তর দিয়েছে', handoverPending: 'মানব সহায়তা অপেক্ষমাণ',
  waitingAcceptance: 'Staff-এর গ্রহণ বাকি', unassigned: 'বরাদ্দ বাকি',
  noEligibleStaff: 'যোগ্য Staff নেই', unanswered: 'গ্রাহকের উত্তর বাকি',
  overdueFollowup: 'ফলো-আপের সময় পেরিয়েছে', failedOutgoing: 'পাঠানো ব্যর্থ',
  failedAi: 'AI প্রক্রিয়ায় পর্যালোচনা প্রয়োজন',
} as const;
type Rule = {agency: string; kind: SlaKind; version: number; staffMinutes: number | null; managerMinutes: number | null};
type Operations = {
  asOf: string;
  counts: Record<keyof typeof metrics, number>;
  reminders: number;
  escalations: number;
  automation: {assistantEnabled: boolean; sendEnabled: boolean};
  policy: Rule[];
  agencies: {id:string;name:string;assigned:number;responded:number}[];
  recentAudit: {opened:number;closed:number;lastAt:string|null};
  agenciesWithoutRoster: string[];
};
const fmt = new Intl.NumberFormat('bn-BD');
const kinds = Object.keys(slaLabels) as SlaKind[];

function RuleForm({agency,kind,rule,onSaved}: {agency:string;kind:SlaKind;rule?:Rule;onSaved:()=>void}) {
  const [staff,setStaff] = useState(String(rule?.staffMinutes ?? ''));
  const [manager,setManager] = useState(String(rule?.managerMinutes ?? ''));
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState('');
  async function save(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const staffMinutes = staff.trim() ? Number(staff) : null;
    const managerMinutes = manager.trim() ? Number(manager) : null;
    if (!validMinutes(staffMinutes) || !validMinutes(managerMinutes) ||
        (staffMinutes !== null && managerMinutes !== null && managerMinutes < staffMinutes)) {
      setMessage('পূর্ণ মিনিট দিন। ম্যানেজারের সময় Staff-এর সময়ের সমান বা বেশি হতে হবে।');
      return;
    }
    setBusy(true);
    try {
      const res = await fetch('/api/admin/communication', {method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({action:'sla-policy',agency,kind,expected:rule?.version ?? 0,staffMinutes,managerMinutes})});
      if (res.status === 409) {setMessage('অন্য পরিবর্তন সেভ হয়েছে। সর্বশেষ হিসাব খুলে আবার দেখুন।'); return;}
      if (!res.ok) throw Error();
      onSaved();
    } catch { setMessage('সেভ নিশ্চিত করা যায়নি। সর্বশেষ হিসাব খুলে দেখুন।'); }
    finally { setBusy(false); }
  }
  return <form onSubmit={save}>
    {supportsStaffReminder(kind) && <label>Staff স্মরণিকা (মিনিট) <input type="number" min="1" max="2147483647" step="1" value={staff} onChange={e=>setStaff(e.target.value)}/></label>}{' '}
    <label>ম্যানেজার এসকেলেশন (মিনিট) <input type="number" min="1" max="2147483647" step="1" value={manager} onChange={e=>setManager(e.target.value)}/></label>{' '}
    <button type="submit" disabled={busy}>{busy?'সেভ হচ্ছে…':'সীমা সেভ করুন'}</button>
    {message && <p role="status">{message}</p>}
  </form>;
}

function OperationsBody({agency,canEdit}: {agency:string;canEdit:boolean}) {
  const [data,setData] = useState<Operations | null>(null);
  const [error,setError] = useState(false);
  const [revision,refresh] = useState(0);
  const [kind,setKind] = useState<SlaKind>('waiting_acceptance');
  useEffect(()=>{
    const abort = new AbortController();
    async function load() {
      const query = new URLSearchParams({view:'operations'});
      if (agency !== 'all') query.set('agency',agency);
      try {
        const res = await fetch('/api/admin/communication?'+query,{cache:'no-store',signal:abort.signal});
        if (!res.ok) throw Error();
        const next: Operations = await res.json();
        if (!Object.keys(metrics).every(k=>Number.isSafeInteger(next.counts?.[k as keyof typeof metrics])) ||
            !Array.isArray(next.agencies) || !next.agencies.every(row=>typeof row.id==='string' && typeof row.name==='string' && Number.isSafeInteger(row.assigned) && Number.isSafeInteger(row.responded)) ||
            !Number.isSafeInteger(next.recentAudit?.opened) || !Number.isSafeInteger(next.recentAudit?.closed) ||
            !Array.isArray(next.policy) || !Array.isArray(next.agenciesWithoutRoster) || !Number.isSafeInteger(next.reminders) || !Number.isSafeInteger(next.escalations) ||
            typeof next.automation?.assistantEnabled !== 'boolean' || typeof next.automation?.sendEnabled !== 'boolean' ||
            !Number.isFinite(Date.parse(next.asOf))) throw Error();
        if (!abort.signal.aborted) {setData(next);setError(false);}
      } catch { if (!abort.signal.aborted) {setData(null);setError(true);} }
    }
    void load();
    return ()=>abort.abort();
  },[agency,revision]);
  const reload = ()=>refresh(n=>n+1);
  if (error) return <p role="alert">কেন্দ্রীয় হিসাব পাওয়া যায়নি। <button type="button" onClick={reload}>আবার দেখুন</button></p>;
  if (!data) return <p role="status">লোড হচ্ছে…</p>;
  const selected = data.policy.find(row=>row.agency===agency && row.kind===kind);
  return <>
    <table><caption>Website ও অফিসিয়াল WhatsApp-এর Inquiry</caption><tbody>
      {Object.entries(metrics).map(([key,label])=><tr key={key}><th scope="row">{label}</th><td>{fmt.format(data.counts[key as keyof typeof metrics])}</td></tr>)}
      <tr><th scope="row">সক্রিয় Staff স্মরণিকা</th><td>{fmt.format(data.reminders)}</td></tr>
      <tr><th scope="row">ম্যানেজারের কাছে এসকেলেশন</th><td>{fmt.format(data.escalations)}</td></tr>
    </tbody></table>
    <details><summary>এজেন্সির বরাদ্দ ও Staff-এর উত্তর</summary>
      <table><thead><tr><th>এজেন্সি</th><th>বরাদ্দ</th><th>Staff উত্তর দিয়েছেন</th></tr></thead><tbody>
        {data.agencies.map(row=><tr key={row.id}><th scope="row">{row.name}</th><td>{fmt.format(row.assigned)}</td><td>{fmt.format(row.responded)}</td></tr>)}
      </tbody></table>
    </details>
    <p>গত ৩০ দিনে অভ্যন্তরীণ নোটিস · খোলা {fmt.format(data.recentAudit.opened)} · বন্ধ {fmt.format(data.recentAudit.closed)}</p>
    <p>বর্তমানে গ্রহণযোগ্য Staff নেই এমন এজেন্সি · {data.agenciesWithoutRoster.length
      ? data.agenciesWithoutRoster.map(id=>isCompanyId(id)?companies[id].name:id).join(', ')
      : 'কোনোটি নেই'}</p>
    <p>কেন্দ্রীয় AI {data.automation.assistantEnabled?'চালু':'বন্ধ'} · উত্তর পাঠানোর সেটিং {data.automation.sendEnabled?'চালু':'বন্ধ'}</p>
    <p>{new Date(data.asOf).toLocaleString('bn-BD',{timeZone:'Asia/Dhaka'})} (ঢাকা) · <button type="button" onClick={reload}>সর্বশেষ হিসাব</button></p>
    {canEdit && agency!=='all' && <details><summary>Staff ও ম্যানেজারের সময়সীমা</summary>
      <label>পরিস্থিতি <select value={kind} onChange={e=>{if(isSlaKind(e.target.value)) setKind(e.target.value);}}>
        {kinds.map(k=><option value={k} key={k}>{slaLabels[k]}</option>)}</select></label>
      <p>সময়সীমা গণনা হবে মিনিটে। ঘর খালি রাখলে সেই স্মরণিকা বা এসকেলেশন বন্ধ থাকবে।</p>
      <RuleForm key={kind+'-'+(selected?.version ?? 0)} agency={agency} kind={kind} rule={selected} onSaved={reload}/>
    </details>}
  </>;
}

export default function MarketplaceOperations({agency,canEdit=false}: {agency:string;canEdit?:boolean}) {
  const [open,setOpen] = useState(false);
  const restoreOpen = useCallback((element: HTMLDetailsElement | null) => {
    if (element?.open) setOpen(true);
  }, []);
  return <details ref={restoreOpen} onToggle={e=>setOpen(e.currentTarget.open)}>
    <summary>AI, Staff হস্তান্তর ও ফলো-আপ</summary>
    {open && <OperationsBody key={agency} agency={agency} canEdit={canEdit}/>}
  </details>;
}
