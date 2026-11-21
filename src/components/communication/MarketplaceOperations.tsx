'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import AgencySlaPanel,{type SlaTab} from './AgencySlaPanel';
export type {SlaTab} from './AgencySlaPanel';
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
export type Operations = {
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

type OperationsTarget={section:'rules'|'escalations'|'alerts'};
type OperationsProps={
  agency:string;canEdit:boolean;target?:OperationsTarget;visual?:boolean;
  tab?:SlaTab;onTab?:(tab:SlaTab)=>void;handovers?:ReactNode;onNotifications?:()=>void;
};
function OperationsBody({agency,canEdit,target,visual=false,tab,onTab,handovers,onNotifications}:OperationsProps) {
  const [localTab,setLocalTab]=useState<SlaTab>('rules');
  const [data,setData] = useState<Operations | null>(null);
  const [error,setError] = useState<''|'denied'|'unavailable'>('');
  const [revision,refresh] = useState(0);
  const [kind,setKind] = useState<SlaKind>('waiting_acceptance');
  useEffect(()=>{
    const abort = new AbortController();
    async function load() {
      const query = new URLSearchParams({view:'operations'});
      if (agency !== 'all') query.set('agency',agency);
      try {
        const res = await fetch('/api/admin/communication?'+query,{cache:'no-store',signal:abort.signal});
        if (!res.ok) throw Error(res.status===403||res.status===401?'denied':'unavailable');
        const next: Operations = await res.json();
        if (!Object.keys(metrics).every(k=>Number.isSafeInteger(next.counts?.[k as keyof typeof metrics])) ||
            !Array.isArray(next.agencies) || !next.agencies.every(row=>typeof row.id==='string' && typeof row.name==='string' && Number.isSafeInteger(row.assigned) && Number.isSafeInteger(row.responded)) ||
            !Number.isSafeInteger(next.recentAudit?.opened) || !Number.isSafeInteger(next.recentAudit?.closed) ||
            !Array.isArray(next.policy) || !Array.isArray(next.agenciesWithoutRoster) || !Number.isSafeInteger(next.reminders) || !Number.isSafeInteger(next.escalations) ||
            typeof next.automation?.assistantEnabled !== 'boolean' || typeof next.automation?.sendEnabled !== 'boolean' ||
            !Number.isFinite(Date.parse(next.asOf))) throw Error();
        if (visual && (!next.agencies.every(row=>row.assigned>=0&&row.responded>=0) ||
            !Object.values(next.counts).every(count=>Number.isSafeInteger(count)&&count>=0) ||
            [next.reminders,next.escalations,next.recentAudit.opened,next.recentAudit.closed].some(count=>count<0) ||
            !next.policy.every(rule=>rule && typeof rule.agency==='string' && isSlaKind(rule.kind) &&
              validMinutes(rule.staffMinutes) && validMinutes(rule.managerMinutes) && Number.isSafeInteger(rule.version)) ||
            (agency!=='all' && (next.agencies.some(row=>row.id!==agency) || next.policy.some(row=>row.agency!==agency) ||
              next.agenciesWithoutRoster.some(id=>id!==agency))))) throw Error();
        if (!abort.signal.aborted) {setData(next);setError('');}
      } catch(cause) { if (!abort.signal.aborted) {setData(null);setError(cause instanceof Error&&cause.message==='denied'?'denied':'unavailable');} }
    }
    void load();
    return ()=>abort.abort();
  },[agency,revision,visual]);
  const reload = ()=>refresh(n=>n+1);
  const rulesRef=useRef<HTMLDetailsElement>(null),escalationsRef=useRef<HTMLElement>(null),alertsRef=useRef<HTMLDivElement>(null);
  const lastTarget=useRef<OperationsTarget|undefined>(undefined);
  useEffect(()=>{
    if(!target||!data||target===lastTarget.current||(visual&&(target.section!=='rules'||(tab??localTab)!=='rules')))return;
    const node=target.section==='rules'?rulesRef.current:target.section==='alerts'?alertsRef.current:escalationsRef.current;
    if(!node)return;
    lastTarget.current=target;
    if(node instanceof HTMLDetailsElement){node.open=true;node.querySelector('summary')?.focus();}
    else node.focus({preventScroll:true});
    node.scrollIntoView({block:'nearest'});
  },[target,data,visual,tab,localTab]);
  const selected = data?.policy.find(row=>row.agency===agency && row.kind===kind);
  const editor=data&&canEdit&&agency!=='all'&&<details ref={rulesRef}><summary>Staff ও ম্যানেজারের সময়সীমা</summary>
      <label>পরিস্থিতি <select value={kind} onChange={e=>{if(isSlaKind(e.target.value)) setKind(e.target.value);}}>
        {kinds.map(k=><option value={k} key={k}>{slaLabels[k]}</option>)}</select></label>
      <p>সময়সীমা গণনা হবে মিনিটে। ঘর খালি রাখলে সেই স্মরণিকা বা এসকেলেশন বন্ধ থাকবে।</p>
      <RuleForm key={kind+'-'+(selected?.version ?? 0)} agency={agency} kind={kind} rule={selected} onSaved={reload}/>
    </details>;
  const details=data&&<>
    <table><caption>Website ও অফিসিয়াল WhatsApp-এর Inquiry</caption><tbody>
      {Object.entries(metrics).map(([key,label])=><tr key={key}><th scope="row">{label}</th><td>{fmt.format(data.counts[key as keyof typeof metrics])}</td></tr>)}
      <tr><th scope="row">সক্রিয় Staff স্মরণিকা</th><td>{fmt.format(data.reminders)}</td></tr>
      <tr ref={node=>{if(!visual)escalationsRef.current=node;}} tabIndex={-1}><th scope="row">ম্যানেজারের কাছে এসকেলেশন</th><td>{fmt.format(data.escalations)}</td></tr>
    </tbody></table>
    {!visual&&<details><summary>এজেন্সির বরাদ্দ ও Staff-এর উত্তর</summary>
      <table><thead><tr><th>এজেন্সি</th><th>বরাদ্দ</th><th>Staff উত্তর দিয়েছেন</th></tr></thead><tbody>
        {data.agencies.map(row=><tr key={row.id}><th scope="row">{row.name}</th><td>{fmt.format(row.assigned)}</td><td>{fmt.format(row.responded)}</td></tr>)}
      </tbody></table>
    </details>}
    {!visual&&<p>গত ৩০ দিনে অভ্যন্তরীণ নোটিস · খোলা {fmt.format(data.recentAudit.opened)} · বন্ধ {fmt.format(data.recentAudit.closed)}</p>}
    <p>বর্তমানে গ্রহণযোগ্য Staff নেই এমন এজেন্সি · {data.agenciesWithoutRoster.length
      ? data.agenciesWithoutRoster.map(id=>isCompanyId(id)?companies[id].name:id).join(', ')
      : 'কোনোটি নেই'}</p>
    <p>কেন্দ্রীয় AI {data.automation.assistantEnabled?'চালু':'বন্ধ'} · উত্তর পাঠানোর সেটিং {data.automation.sendEnabled?'চালু':'বন্ধ'}</p>
    {!visual&&<p>{new Date(data.asOf).toLocaleString('bn-BD',{timeZone:'Asia/Dhaka'})} (ঢাকা) · <button type="button" onClick={reload}>সর্বশেষ হিসাব</button></p>}
  </>;
  if(visual) return <AgencySlaPanel agency={agency} data={data} error={error} tab={tab??localTab} onTab={onTab??setLocalTab}
    editor={editor} handovers={handovers} details={details} onNotifications={onNotifications} onRefresh={reload}/>;
  if(error) return <p role="alert">কেন্দ্রীয় হিসাব পাওয়া যায়নি। <button type="button" onClick={reload}>আবার দেখুন</button></p>;
  if(!data) return <p role="status">লোড হচ্ছে…</p>;
  return <>{details}{editor}</>;
}

export default function MarketplaceOperations({agency,canEdit=false,target,embedded=false,...panel}:Omit<OperationsProps,'visual'|'canEdit'>&{embedded?:boolean;canEdit?:boolean}) {
  const [open,setOpen] = useState(false);
  const restoreOpen = useCallback((element: HTMLDetailsElement | null) => {
    if (element?.open) setOpen(true);
  }, []);
  if(embedded) return <OperationsBody key={agency} agency={agency} canEdit={canEdit} target={target} visual {...panel}/>;
  return <details ref={restoreOpen} onToggle={e=>setOpen(e.currentTarget.open)}>
    <summary>AI, Staff হস্তান্তর ও ফলো-আপ</summary>
    {open && <OperationsBody key={agency} agency={agency} canEdit={canEdit} target={target}/>}
  </details>;
}
