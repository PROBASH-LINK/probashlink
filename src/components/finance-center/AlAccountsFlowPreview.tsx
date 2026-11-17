'use client';
// Preview-only prototype of the AL ISLAH accounts / day-close / owner-clearance flow.
// Everything lives in local React state with sample data. Nothing is saved anywhere.
import {useMemo, useState} from 'react';

type AccountType = 'Bank' | 'MFS' | 'Cash';
type Account = {id: string; bank: string; name: string; number: string; type: AccountType; mother?: boolean};
type Entry = {id: number; account: string; amount: number; kind: 'opening' | 'receipt' | 'transfer-out' | 'transfer-in' | 'charge'; note: string; ref?: string; time: string};
type Receipt = {voucher: string; client: string; passport: string; account: string; amount: number; time: string};
type DayStatus = 'open' | 'submitted' | 'returned' | 'approved';
type LogItem = {time: string; who: string; text: string};
type Screen = 'reception' | 'manager' | 'owner';
// Mirrors existing AL rules: money-receipt opens for Admin + HR (management-access.ts),
// (receipt approve/reject removed from this flow by owner decision), Owner = verified
// master owner (master-owner-policy.ts). Account Manager is a NEW per-staff designation
// (Admin + "Account Manager" flag set by Owner), since no such role exists today.
type Persona = {id: string; who: string; role: 'HR' | 'Admin'; tag: string; screens: Screen[]; balances: boolean; manage: boolean; clear: boolean};
const PERSONAS: Persona[] = [
  {id: 'hr', who: 'রিসিপশন (HR)', role: 'HR', tag: 'HR', screens: ['reception'], balances: false, manage: false, clear: false},
  {id: 'admin', who: 'Admin', role: 'Admin', tag: 'Admin', screens: ['reception'], balances: false, manage: false, clear: false},
  {id: 'manager', who: 'অ্যাকাউন্ট ম্যানেজার', role: 'Admin', tag: 'Admin + Account Manager', screens: ['manager', 'reception'], balances: true, manage: true, clear: false},
  {id: 'owner', who: 'Owner', role: 'Admin', tag: 'Master Owner', screens: ['owner', 'manager', 'reception'], balances: true, manage: false, clear: true},
];
const SCREEN_LABEL: Record<Screen, string> = {reception: 'মানি রিসিট', manager: 'হিসাব ক্লোজ', owner: 'ক্লিয়ারেন্স'};

const ACCOUNTS: Account[] = [
  {id: 'cash', bank: 'Office Cash', name: 'অফিস ক্যাশ', number: '', type: 'Cash'},
  {id: 'dbbl', bank: 'Dutch Bangla Bank', name: 'AL ISLAH INTERNATIONAL', number: '1071100004521', type: 'Bank'},
  {id: 'ibbl', bank: 'Islami Bank', name: 'AL ISLAH INTERNATIONAL', number: '20501770007788', type: 'Bank'},
  {id: 'brac', bank: 'BRAC Bank', name: 'AL ISLAH INTERNATIONAL', number: '1501203345120', type: 'Bank'},
  {id: 'bkash', bank: 'bKash (Merchant)', name: 'AL ISLAH', number: '01321586501', type: 'MFS'},
  {id: 'mother', bank: 'Sonali Bank', name: 'AL ISLAH INTERNATIONAL (Mother)', number: '0002433019001', type: 'Bank', mother: true},
];
const MOTHER = ACCOUNTS.find(a => a.mother)!;
const tk = (n: number) => `${n.toLocaleString('en-IN')} ৳`;
const mask = (a: Account) => (a.number ? `****${a.number.slice(-4)}` : 'ক্যাশ');
const label = (a: Account) => (a.type === 'Cash' ? 'Cash (অফিস ক্যাশ)' : `${a.bank} — ${mask(a)}`);
const now = () => new Date().toLocaleTimeString('en-GB', {hour: '2-digit', minute: '2-digit'});

function initialState() {
  const entries: Entry[] = [{id: 1, account: 'mother', amount: 230000, kind: 'opening', note: 'আগের দিনের ক্লোজিং ব্যালেন্স', time: '09:00'}];
  const receipts: Receipt[] = [
    {voucher: 'MR-3101', client: 'Sample Customer', passport: 'TEST10001', account: 'dbbl', amount: 45000, time: '10:15'},
    {voucher: 'MR-3102', client: 'Sample Applicant', passport: 'TEST20001', account: 'cash', amount: 12500, time: '11:40'},
    {voucher: 'MR-3103', client: 'Sample Traveller', passport: 'TEST30001', account: 'bkash', amount: 8000, time: '13:05'},
  ];
  receipts.forEach((r, i) => entries.push({id: i + 2, account: r.account, amount: r.amount, kind: 'receipt', note: `${r.voucher} · ${r.client}`, time: r.time}));
  return {entries, receipts};
}

export default function AlAccountsFlowPreview() {
  const [personaId, setPersonaId] = useState('hr');
  const persona = PERSONAS.find(p => p.id === personaId)!;
  const [screenPick, setScreen] = useState<Screen>('reception');
  const role: Screen = persona.screens.includes(screenPick) ? screenPick : persona.screens[0];
  const [{entries, receipts}, setData] = useState(initialState);
  const [day, setDay] = useState<DayStatus>('open');
  const [returnNote, setReturnNote] = useState('');
  const [log, setLog] = useState<LogItem[]>([{time: '09:00', who: 'System', text: 'দিন শুরু · মাদার অ্যাকাউন্টের আগের ব্যালেন্স 2,30,000 ৳'}]);
  const addLog = (who: string, text: string) => setLog(l => [{time: now(), who, text}, ...l]);

  const balance = useMemo(() => {
    const b: Record<string, number> = Object.fromEntries(ACCOUNTS.map(a => [a.id, 0]));
    entries.forEach(e => (b[e.account] += e.amount));
    return b;
  }, [entries]);
  const sum = (account: string, kinds: Entry['kind'][]) => entries.filter(e => e.account === account && kinds.includes(e.kind)).reduce((s, e) => s + e.amount, 0);
  const subAccounts = ACCOUNTS.filter(a => !a.mother);
  const allZero = subAccounts.every(a => balance[a.id] === 0);
  const locked = day === 'submitted' || day === 'approved';
  const nextId = () => Math.max(0, ...entries.map(e => e.id)) + 1;

  function reset() {
    setData(initialState()); setDay('open'); setReturnNote('');
    setLog([{time: '09:00', who: 'System', text: 'দিন শুরু · মাদার অ্যাকাউন্টের আগের ব্যালেন্স 2,30,000 ৳'}]);
  }

  return (
    <div className="min-h-screen bg-surface-slate-50 pb-16">
      <div className="bg-surface-white border-b border-line-slate-200 sticky top-0 z-30 px-4 py-3">
        <div className="max-w-6xl mx-auto flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h1 className="text-xl md:text-2xl font-black tracking-tight text-ink-059669">Accounts & Day Close</h1>
              <p className="text-xs text-ink-slate-500 font-bold uppercase tracking-widest">Al Islah International · নমুনা ডেমো, কিছুই সেভ হয় না</p>
            </div>
            <div className="flex items-center gap-2">
              <DayBadge day={day} />
              <button onClick={reset} className="rounded-xl border border-line-slate-300 px-3 py-1.5 text-xs font-bold text-ink-slate-600">ডেমো রিসেট</button>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-bold text-ink-slate-500">যে হিসেবে লগইন:</span>
            {PERSONAS.map(p => (
              <button key={p.id} aria-pressed={personaId === p.id} onClick={() => { setPersonaId(p.id); setScreen(p.screens[0]); }}
                className={`rounded-full border px-3 py-1.5 font-bold ${personaId === p.id ? 'bg-emerald-700 text-white border-transparent' : 'border-line-slate-300 text-ink-slate-600'}`}>{p.who}</button>
            ))}
          </div>
          {persona.screens.length > 1 && (
            <div className="flex gap-1 rounded-xl bg-surface-slate-100 p-1 text-sm font-bold" role="tablist" aria-label="পেজ">
              {persona.screens.map(id => (
                <button key={id} role="tab" aria-selected={role === id} onClick={() => setScreen(id)}
                  className={`flex-1 rounded-lg px-2 py-2 ${role === id ? 'bg-surface-white text-ink-slate-900 shadow' : 'text-ink-slate-600'}`}>{SCREEN_LABEL[id]}</button>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 mt-5 grid gap-5 lg:grid-cols-[1fr_320px]">
        <div className="min-w-0">
          {role === 'reception' && (
            <Reception receipts={receipts} locked={locked}
              onCreate={(r) => {
                setData(d => ({receipts: [r, ...d.receipts], entries: [...d.entries, {id: nextId(), account: r.account, amount: r.amount, kind: 'receipt', note: `${r.voucher} · ${r.client}`, time: r.time}]}));
                addLog('রিসিপশন', `${r.voucher} তোলা হলো · ${tk(r.amount)} → ${label(ACCOUNTS.find(a => a.id === r.account)!)}`);
              }}
            />
          )}
          {role === 'manager' && (
            <Manager canManage={persona.manage} balance={balance} sum={sum} day={day} returnNote={returnNote} allZero={allZero}
              onTransfer={(from, amount, charge, ref) => {
                const id = nextId(), t = now(), acc = ACCOUNTS.find(a => a.id === from)!;
                const isCash = acc.type === 'Cash';
                const add: Entry[] = [
                  {id, account: from, amount: -amount, kind: 'transfer-out', note: isCash ? 'মাদারে ক্যাশ জমা' : 'মাদারে ট্রান্সফার', ref, time: t},
                  {id: id + 1, account: 'mother', amount: amount - charge, kind: 'transfer-in', note: `${label(acc)} থেকে`, ref, time: t},
                ];
                if (charge) add.push({id: id + 2, account: from, amount: 0, kind: 'charge', note: `ব্যাংক চার্জ ${tk(charge)}`, ref, time: t});
                setData(d => ({...d, entries: [...d.entries, ...add]}));
                addLog('অ্যাকাউন্ট ম্যানেজার', `${label(acc)} → মাদার · ${tk(amount)}${charge ? ` (চার্জ ${tk(charge)})` : ''} · Ref ${ref}`);
              }}
              onSubmit={() => { setDay('submitted'); setReturnNote(''); addLog('অ্যাকাউন্ট ম্যানেজার', 'Submit for Clearance — দিনের হিসাব লক'); }} />
          )}
          {role === 'owner' && (
            <Owner balance={balance} sum={sum} day={day}
              onApprove={(actual) => { setDay('approved'); addLog('Owner', `অনুমোদিত · মাদার ব্যালেন্স ${tk(actual)} মিলেছে`); }}
              onReturn={(note) => { setDay('returned'); setReturnNote(note); addLog('Owner', `সংশোধনে ফেরত: ${note}`); }} />
          )}
        </div>
        <aside className="space-y-4">
          <PermissionCard persona={persona} />
          {persona.balances ? <BalancesCard balance={balance} /> : <div className="rounded-2xl border border-line-slate-200 bg-surface-white p-4 text-xs text-ink-slate-500">🔒 অ্যাকাউন্টের ব্যালেন্স শুধু অ্যাকাউন্ট ম্যানেজার ও Owner দেখতে পান।</div>}
          <div className="rounded-2xl border border-line-slate-200 bg-surface-white p-4">
            <h3 className="font-black text-ink-slate-800 mb-2">ইতিহাস (Audit)</h3>
            <ol className="space-y-2 text-xs max-h-80 overflow-auto">
              {log.map((l, i) => <li key={i} className="border-l-2 border-line-teal-200 pl-2"><span className="font-bold text-ink-slate-700">{l.time} · {l.who}</span><br /><span className="text-ink-slate-600">{l.text}</span></li>)}
            </ol>
          </div>
        </aside>
      </div>
    </div>
  );
}

function PermissionCard({persona}: {persona: Persona}) {
  const rows: [string, boolean][] = [
    ['রিসিট তোলা', true],
    ['সব অ্যাকাউন্টের ব্যালেন্স দেখা', persona.balances],
    ['মাদারে পাঠানো ও Submit for Clearance', persona.manage],
    ['ক্লিয়ারেন্স: Approve / সংশোধনে ফেরত', persona.clear],
  ];
  return (
    <div className="rounded-2xl border border-line-slate-200 bg-surface-white p-4">
      <h3 className="font-black text-ink-slate-800">{persona.who}</h3>
      <p className="text-[11px] font-bold text-ink-slate-500 mb-2">Role: {persona.tag}</p>
      <ul className="space-y-1 text-xs">{rows.map(([k, ok]) => <li key={k} className={ok ? 'text-ink-green-700' : 'text-ink-slate-400 line-through'}>{ok ? '✓' : '✕'} {k}</li>)}</ul>
    </div>
  );
}

function DayBadge({day}: {day: DayStatus}) {
  const map: Record<DayStatus, [string, string]> = {
    open: ['🟢 দিন খোলা', 'bg-surface-green-100 text-ink-green-700'],
    submitted: ['⏳ ক্লিয়ারেন্সের অপেক্ষায়', 'bg-surface-orange-100 text-ink-orange-700'],
    returned: ['↩️ সংশোধনে ফেরত', 'bg-surface-red-100 text-ink-red-700'],
    approved: ['🔒 দিন বন্ধ (অনুমোদিত)', 'bg-surface-blue-50 text-ink-blue-700'],
  };
  return <span className={`rounded-full px-3 py-1 text-xs font-black ${map[day][1]}`}>{map[day][0]}</span>;
}

function BalancesCard({balance}: {balance: Record<string, number>}) {
  return (
    <div className="rounded-2xl border border-line-slate-200 bg-surface-white p-4">
      <h3 className="font-black text-ink-slate-800 mb-2">লাইভ ব্যালেন্স</h3>
      <ul className="space-y-1.5 text-sm">
        {ACCOUNTS.map(a => (
          <li key={a.id} className={`flex justify-between gap-2 rounded-lg px-2 py-1 ${a.mother ? 'bg-surface-teal-50 font-black' : ''}`}>
            <span className="truncate">{a.mother ? '⭐ ' : ''}{a.type === 'Cash' ? 'অফিস ক্যাশ' : `${a.bank.split(' ')[0]} ${mask(a)}`}</span>
            <span className={balance[a.id] && !a.mother ? 'text-ink-orange-700 font-bold' : ''}>{tk(balance[a.id])}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Reception({receipts, locked, onCreate}: {receipts: Receipt[]; locked: boolean; onCreate: (r: Receipt) => void}) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({client: 'Sample Customer', passport: 'TEST10001', account: 'cash', amount: '', ref: ''});
  const acc = ACCOUNTS.find(a => a.id === form.account)!;
  const amount = Number(form.amount) || 0;
  const submit = () => {
    if (amount <= 0) return alert('টাকার পরিমাণ লিখুন');
    if (acc.type !== 'Cash' && !form.ref.trim()) return alert('ব্যাংক/অনলাইন পেমেন্টে Transaction ID বা স্লিপ নম্বর দরকার');
    const max = Math.max(3103, ...receipts.map(r => Number(r.voucher.slice(3))));
    onCreate({voucher: `MR-${max + 1}`, client: form.client, passport: form.passport, account: form.account, amount, time: now()});
    setForm(f => ({...f, amount: '', ref: ''})); setOpen(false);
  };
  return (
    <section>
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-lg font-black text-ink-slate-800">মানি রিসিট</h2>
        {locked ? <span className="bg-surface-red-50 text-ink-red-700 border border-line-red-200 px-4 py-2 rounded-xl text-sm font-bold">🔒 Ledger Closed</span>
          : <button onClick={() => setOpen(true)} className="bg-emerald-700 text-white px-5 py-2 rounded-xl text-sm font-bold shadow-lg">+ New Receipt</button>}
      </div>
      {open && (
        <div className="mb-4 rounded-2xl border border-line-teal-200 bg-surface-white p-4 shadow-sm">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="ক্লায়েন্ট"><input className={inp} value={form.client} onChange={e => setForm({...form, client: e.target.value})} /></Field>
            <Field label="পাসপোর্ট নম্বর"><input className={inp} value={form.passport} onChange={e => setForm({...form, passport: e.target.value})} /></Field>
            <Field label="Method (কোন অ্যাকাউন্টে টাকা এসেছে)">
              <select className={inp} value={form.account} onChange={e => setForm({...form, account: e.target.value})}>
                {ACCOUNTS.filter(a => !a.mother).map(a => <option key={a.id} value={a.id}>{label(a)}</option>)}
              </select>
              {acc.type !== 'Cash' && <p className="mt-1 text-[11px] text-ink-slate-500">{acc.name} · A/C {acc.number}</p>}
            </Field>
            <Field label="টাকার পরিমাণ"><input className={inp} inputMode="numeric" value={form.amount} onChange={e => setForm({...form, amount: e.target.value.replace(/\D/g, '')})} placeholder="যেমন 15000" /></Field>
            {acc.type !== 'Cash' && <Field label="Transaction ID / স্লিপ নম্বর"><input className={inp} value={form.ref} onChange={e => setForm({...form, ref: e.target.value})} /></Field>}
          </div>
          <p className="mt-3 text-xs text-ink-teal-700 font-bold">সেভ করার সাথে সাথে {label(acc)}-এর ব্যালেন্সে {tk(amount)} যোগ হবে।</p>
          <div className="mt-3 flex gap-2"><button onClick={submit} className="bg-emerald-700 text-white px-4 py-2 rounded-xl text-sm font-bold">সেভ করুন</button><button onClick={() => setOpen(false)} className="px-4 py-2 rounded-xl text-sm font-bold border border-line-slate-300">বাতিল</button></div>
        </div>
      )}
      <div className="rounded-2xl border border-line-slate-200 bg-surface-white overflow-x-auto">
        <table className="w-full text-sm min-w-[560px]">
          <thead className="bg-surface-slate-100 text-xs uppercase text-ink-slate-500"><tr><th className="p-3 text-left">Voucher</th><th className="p-3 text-left">Client</th><th className="p-3 text-left">Method</th><th className="p-3 text-right">Amount</th></tr></thead>
          <tbody>
            {receipts.map(r => {
              const a = ACCOUNTS.find(x => x.id === r.account)!;
              return (
                <tr key={r.voucher} className="border-t border-line-slate-100">
                  <td className="p-3"><b className="text-ink-teal-700">{r.voucher}</b></td>
                  <td className="p-3"><b>{r.client}</b><br /><span className="text-xs text-ink-slate-500">{r.passport} · {r.time}</span></td>
                  <td className="p-3 text-xs">{label(a)}</td>
                  <td className="p-3 text-right font-black">{tk(r.amount)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-ink-slate-500">রিসিটে কোনো অনুমোদন/বাতিল ধাপ নেই। তোলার সাথে সাথে টাকা অ্যাকাউন্টে যোগ হয়। হিসাব যাচাই হয় দিন শেষে Owner-এর ক্লিয়ারেন্সে।</p>
    </section>
  );
}

function Manager({canManage, balance, sum, day, returnNote, allZero, onTransfer, onSubmit}: {canManage: boolean; balance: Record<string, number>; sum: (a: string, k: Entry['kind'][]) => number; day: DayStatus; returnNote: string; allZero: boolean; onTransfer: (from: string, amount: number, charge: number, ref: string) => void; onSubmit: () => void}) {
  const editable = canManage && (day === 'open' || day === 'returned');
  return (
    <section className="space-y-4">
      {!canManage && <div className="rounded-xl border border-line-blue-200 bg-surface-blue-50 p-3 text-sm text-ink-blue-700">👁 শুধু দেখার জন্য। টাকা পাঠানো ও জমা দেওয়া শুধু অ্যাকাউন্ট ম্যানেজার করতে পারেন।</div>}
      {day === 'returned' && <div role="alert" className="rounded-xl border border-line-red-200 bg-surface-red-50 p-3 text-sm text-ink-red-700"><b>Owner সংশোধনে ফেরত দিয়েছেন:</b> {returnNote}</div>}
      <h2 className="text-lg font-black text-ink-slate-800">দিন শেষে হিসাব ক্লোজ</h2>
      <div className="grid gap-3">
        {ACCOUNTS.filter(a => !a.mother).map(a => <TransferRow key={a.id} account={a} balance={balance[a.id]} received={sum(a.id, ['receipt'])} sent={-sum(a.id, ['transfer-out'])} editable={editable} onTransfer={onTransfer} />)}
      </div>
      <div className="rounded-2xl border border-line-teal-200 bg-surface-teal-50 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><p className="font-black text-ink-slate-800">⭐ মাদার: {label(MOTHER)}</p><p className="text-sm text-ink-slate-600">আজ মাদারে এসেছে {tk(sum('mother', ['transfer-in']))} · বর্তমান {tk(balance.mother)}</p></div>
          <button disabled={!editable || !allZero} onClick={onSubmit} className="bg-emerald-700 text-white px-5 py-2.5 rounded-xl text-sm font-black disabled:opacity-40">Submit for Clearance →</button>
        </div>
        {editable && !allZero && <p className="mt-2 text-xs text-ink-orange-700 font-bold">সব অ্যাকাউন্ট শূন্য না হওয়া পর্যন্ত জমা দেওয়া যাবে না (বাধ্যতামূলক)।</p>}
        {day === 'submitted' && <p className="mt-2 text-xs text-ink-slate-600">জমা হয়েছে। Owner-এর অনুমোদনের অপেক্ষায়, এখন কোনো পরিবর্তন করা যাবে না।</p>}
      </div>
    </section>
  );
}

function TransferRow({account, balance, received, sent, editable, onTransfer}: {account: Account; balance: number; received: number; sent: number; editable: boolean; onTransfer: (from: string, amount: number, charge: number, ref: string) => void}) {
  const [open, setOpen] = useState(false);
  const [charge, setCharge] = useState('');
  const [ref, setRef] = useState('');
  const c = Number(charge) || 0;
  const send = () => {
    if (!ref.trim()) return alert(account.type === 'Cash' ? 'জমা স্লিপ নম্বর দিন' : 'ট্রান্সফারের রেফারেন্স নম্বর দিন');
    if (c >= balance) return alert('চার্জ ব্যালেন্সের চেয়ে কম হতে হবে');
    onTransfer(account.id, balance, c, ref.trim()); setOpen(false); setCharge(''); setRef('');
  };
  return (
    <div className="rounded-2xl border border-line-slate-200 bg-surface-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div><p className="font-black text-ink-slate-800">{label(account)}</p><p className="text-xs text-ink-slate-500">আজ জমা {tk(received)} · মাদারে গেছে {tk(sent)}</p></div>
        <div className="flex items-center gap-3">
          <span className={`text-lg font-black ${balance ? 'text-ink-orange-700' : 'text-ink-green-700'}`}>{balance ? tk(balance) : '✓ 0 ৳'}</span>
          {editable && balance > 0 && !open && <button onClick={() => setOpen(true)} className="rounded-xl bg-emerald-700 text-white px-3 py-1.5 text-xs font-bold">{account.type === 'Cash' ? 'মাদারে জমা দিন' : 'মাদারে পাঠান'}</button>}
        </div>
      </div>
      {open && (
        <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_1fr_auto] items-end border-t border-line-slate-100 pt-3">
          <Field label={account.type === 'Cash' ? 'জমা স্লিপ নম্বর' : 'ট্রান্সফার রেফারেন্স'}><input className={inp} value={ref} onChange={e => setRef(e.target.value)} placeholder="যেমন TRX-88812" /></Field>
          <Field label="ব্যাংক চার্জ (যদি থাকে)"><input className={inp} inputMode="numeric" value={charge} onChange={e => setCharge(e.target.value.replace(/\D/g, ''))} placeholder="0" /></Field>
          <div className="flex gap-2"><button onClick={send} className="rounded-xl bg-emerald-700 text-white px-4 py-2 text-sm font-bold">{tk(balance)} পাঠান</button><button onClick={() => setOpen(false)} className="rounded-xl border border-line-slate-300 px-3 py-2 text-sm font-bold">✕</button></div>
          <p className="sm:col-span-3 text-[11px] text-ink-slate-500">পুরো ব্যালেন্স যাবে। মাদারে পৌঁছাবে {tk(balance - c)}{c ? `, চার্জ ${tk(c)}` : ''}। স্লিপের ছবি আপলোড আসল সিস্টেমে থাকবে।</p>
        </div>
      )}
    </div>
  );
}

function Owner({balance, sum, day, onApprove, onReturn}: {balance: Record<string, number>; sum: (a: string, k: Entry['kind'][]) => number; day: DayStatus; onApprove: (actual: number) => void; onReturn: (note: string) => void}) {
  const [actual, setActual] = useState('');
  const [note, setNote] = useState('');
  const opening = sum('mother', ['opening']), inflow = sum('mother', ['transfer-in']), expected = balance.mother;
  const actualN = actual === '' ? null : Number(actual);
  const diff = actualN === null ? null : actualN - expected;
  if (day !== 'submitted') {
    return (
      <section className="rounded-2xl border border-line-slate-200 bg-surface-white p-6 text-center">
        <h2 className="text-lg font-black text-ink-slate-800 mb-1">Owner ক্লিয়ারেন্স</h2>
        <p className="text-sm text-ink-slate-600">{day === 'approved' ? '✅ আজকের হিসাব অনুমোদিত ও স্থায়ীভাবে বন্ধ।' : day === 'returned' ? '↩️ সংশোধনে ফেরত দেওয়া হয়েছে। ম্যানেজার আবার জমা দিলে এখানে আসবে।' : 'অ্যাকাউন্ট ম্যানেজার এখনো Submit for Clearance করেননি।'}</p>
      </section>
    );
  }
  return (
    <section className="space-y-4">
      <h2 className="text-lg font-black text-ink-slate-800">Owner ক্লিয়ারেন্স — মাদার অ্যাকাউন্টের সাথে মিলান</h2>
      <div className="rounded-2xl border border-line-slate-200 bg-surface-white p-4 text-sm space-y-1.5">
        <Row k="মাদারের আগের ব্যালেন্স" v={tk(opening)} />
        <Row k="আজ সব অ্যাকাউন্ট থেকে এসেছে" v={`+ ${tk(inflow)}`} />
        <div className="border-t border-line-slate-200 pt-1.5"><Row k="সিস্টেম অনুযায়ী মাদারে থাকার কথা" v={tk(expected)} bold /></div>
        <p className="text-[11px] text-ink-slate-500 pt-1">{label(MOTHER)} · A/C {MOTHER.number}</p>
      </div>
      <div className="rounded-2xl border border-line-teal-200 bg-surface-white p-4">
        <Field label="ব্যাংক স্টেটমেন্ট / অ্যাপে মাদারের আসল ব্যালেন্স">
          <input className={inp} inputMode="numeric" value={actual} onChange={e => setActual(e.target.value.replace(/\D/g, ''))} placeholder={String(expected)} />
        </Field>
        {diff !== null && <p className={`mt-2 text-sm font-black ${diff === 0 ? 'text-ink-green-700' : 'text-ink-red-700'}`}>{diff === 0 ? '✓ পুরোপুরি মিলেছে' : `গরমিল: ${diff > 0 ? '+' : ''}${diff.toLocaleString('en-IN')} ৳`}</p>}
        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          <button disabled={diff !== 0} onClick={() => onApprove(actualN!)} className="rounded-xl bg-emerald-700 text-white px-4 py-2.5 text-sm font-black disabled:opacity-40">✅ Approve — দিন বন্ধ করুন</button>
          <div className="flex gap-2"><input className={inp} value={note} onChange={e => setNote(e.target.value)} placeholder="সংশোধনের কারণ" /><button onClick={() => { if (!note.trim()) return alert('কারণ লিখুন'); onReturn(note.trim()); }} className="shrink-0 rounded-xl border border-line-red-300 text-ink-red-700 px-3 py-2 text-sm font-bold">↩️ ফেরত</button></div>
        </div>
        <p className="mt-2 text-[11px] text-ink-slate-500">গরমিল থাকলে Approve বন্ধ থাকে, শুধু সংশোধনে ফেরত দেওয়া যায়।</p>
      </div>
    </section>
  );
}

const inp = 'w-full bg-surface-slate-100 rounded-xl px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-teal-500';
function Field({label, children}: {label: string; children: React.ReactNode}) { return <label className="block text-xs font-bold text-ink-slate-600">{label}<div className="mt-1">{children}</div></label>; }
function Row({k, v, bold}: {k: string; v: string; bold?: boolean}) { return <div className={`flex justify-between gap-2 ${bold ? 'font-black text-ink-slate-900' : 'text-ink-slate-700'}`}><span>{k}</span><span>{v}</span></div>; }
