'use client';
import {useCallback, useEffect, useState} from 'react';
import {bkashPurposes, formatTaka, statusLabels, type BkashIntent, type BkashPurpose} from '@/lib/bkash/model';

type Snapshot = {company: string; mode: string; intents: BkashIntent[]; localPreview: boolean};
const empty = {purpose: 'medical' as BkashPurpose, customerName: '', passportNo: '', mobile: '', amount: '', note: ''};
const errorCopy: Record<string, string> = {
  CUSTOMER_NAME_REQUIRED: 'কাস্টমারের নাম দিন।', INVALID_PASSPORT_NUMBER: 'পাসপোর্ট নম্বর সঠিক নয়।', INVALID_MOBILE: 'মোবাইল নম্বর সঠিক নয় (01XXXXXXXXX)।',
  INVALID_AMOUNT: 'টাকার অঙ্ক সঠিক নয়।', AMOUNT_OUT_OF_RANGE: 'অঙ্ক ১ থেকে ৫,০০,০০০ টাকার মধ্যে হতে হবে।', BKASH_NOT_CONFIGURED: 'bKash মার্চেন্ট এখনো কনফিগার হয়নি।',
  SIGN_IN_REQUIRED: 'সাইন ইন করুন।', ACCESS_DENIED: 'এই কাজের অনুমতি নেই।', BKASH_ACCESS_DENIED: 'এই কাজের অনুমতি নেই।',
};
export default function BkashPaymentsWorkspace() {
  const [snap, setSnap] = useState<Snapshot | null>(null); const [form, setForm] = useState(empty); const [busy, setBusy] = useState(false);
  const [error, setError] = useState(''); const [created, setCreated] = useState<{link: string; intent: BkashIntent} | null>(null); const [copied, setCopied] = useState('');
  const load = useCallback(async () => {
    try {const r = await fetch('/api/bkash', {cache: 'no-store'}); const v = await r.json(); if (!r.ok) throw Error(v.error); setSnap(v); setError('');}
    catch (e) {setError(errorCopy[e instanceof Error ? e.message : ''] ?? 'তালিকা লোড হয়নি।');}
  }, []);
  useEffect(() => {const t = setTimeout(() => {void load();}, 0); return () => clearTimeout(t);}, [load]);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); if (busy) return; setBusy(true); setError(''); setCreated(null);
    try {
      const r = await fetch('/api/bkash', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({action: 'create', ...form, passportNo: form.passportNo || undefined, mobile: form.mobile || undefined, note: form.note || undefined})});
      const v = await r.json(); if (!r.ok) throw Error(v.error);
      setCreated({link: v.link, intent: v.intent}); setForm(empty); await load();
    } catch (e) {setError(errorCopy[e instanceof Error ? e.message : ''] ?? 'লিংক তৈরি হয়নি। আবার চেষ্টা করুন।');}
    finally {setBusy(false);}
  }
  async function refresh(id: string) {
    try {const r = await fetch('/api/bkash', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({action: 'refresh', id})}); if (!r.ok) throw Error(); await load();}
    catch {setError('bKash থেকে অবস্থা আনা যায়নি।');}
  }
  async function copy(link: string, id: string) {
    const full = window.location.origin + link;
    try {await navigator.clipboard.writeText(full); setCopied(id); setTimeout(() => setCopied(''), 1500);} catch {window.prompt('লিংক কপি করুন', full);}
  }
  const tone = (s: BkashIntent['status']) => s === 'paid' ? 'bg-surface-teal-50 text-ink-teal-700' : s === 'checkout_created' ? 'bg-surface-slate-100 text-ink-slate-800' : s === 'created' ? 'bg-surface-slate-50 text-ink-slate-600' : 'bg-surface-slate-100 text-ink-red-700';
  return <div className="p-6 max-w-6xl mx-auto space-y-6">
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div><h1 className="text-2xl font-black text-ink-slate-900">bKash পেমেন্ট</h1><p className="text-sm text-ink-slate-500">কাস্টমারের জন্য পেমেন্ট লিংক তৈরি করুন; bKash-এ পেমেন্ট হলে রসিদ স্বয়ংক্রিয়ভাবে হবে।</p></div>
      {snap && <span className={`text-xs font-bold px-3 py-1 rounded-full ${snap.mode === 'live' ? 'bg-surface-teal-50 text-ink-teal-700' : 'bg-surface-slate-100 text-ink-yellow-800'}`}>{snap.mode === 'live' ? 'LIVE' : snap.mode === 'sandbox' ? 'SANDBOX' : 'LOCAL SIMULATOR'}</span>}
    </header>
    <form onSubmit={submit} className="grid gap-3 md:grid-cols-6 bg-surface-white text-ink-slate-800 rounded-2xl border border-line-slate-200 p-4 shadow-sm">
      <label className="text-xs font-bold text-ink-slate-600 md:col-span-2">কাজ<select value={form.purpose} onChange={e => setForm({...form, purpose: e.target.value as BkashPurpose})} className="mt-1 w-full border border-line-slate-300 bg-surface-white text-ink-slate-800 rounded-lg p-2 font-normal">{Object.entries(bkashPurposes).map(([k, v]) => <option key={k} value={k}>{v.bn}</option>)}</select></label>
      <label className="text-xs font-bold text-ink-slate-600 md:col-span-2">কাস্টমারের নাম<input required value={form.customerName} onChange={e => setForm({...form, customerName: e.target.value})} className="mt-1 w-full border border-line-slate-300 bg-surface-white text-ink-slate-800 rounded-lg p-2 font-normal"/></label>
      <label className="text-xs font-bold text-ink-slate-600">পাসপোর্ট নং<input value={form.passportNo} onChange={e => setForm({...form, passportNo: e.target.value.toUpperCase()})} className="mt-1 w-full border border-line-slate-300 bg-surface-white text-ink-slate-800 rounded-lg p-2 font-mono font-normal"/></label>
      <label className="text-xs font-bold text-ink-slate-600">মোবাইল<input value={form.mobile} onChange={e => setForm({...form, mobile: e.target.value})} placeholder="01XXXXXXXXX" className="mt-1 w-full border border-line-slate-300 bg-surface-white text-ink-slate-800 rounded-lg p-2 font-normal"/></label>
      <label className="text-xs font-bold text-ink-slate-600">টাকা<input required inputMode="decimal" value={form.amount} onChange={e => setForm({...form, amount: e.target.value})} placeholder="20000" className="mt-1 w-full border border-line-slate-300 bg-surface-white text-ink-slate-800 rounded-lg p-2 font-normal"/></label>
      <label className="text-xs font-bold text-ink-slate-600 md:col-span-4">নোট<input value={form.note} onChange={e => setForm({...form, note: e.target.value})} className="mt-1 w-full border border-line-slate-300 bg-surface-white text-ink-slate-800 rounded-lg p-2 font-normal"/></label>
      <button disabled={busy} className="md:col-span-1 self-end rounded-xl bg-[#E2136E] text-white font-bold py-2.5 disabled:opacity-60">{busy ? 'তৈরি হচ্ছে…' : 'লিংক তৈরি'}</button>
    </form>
    {error && <p className="text-sm text-ink-red-700">{error}</p>}
    {created && <div className="rounded-2xl border border-line-teal-200 bg-surface-teal-50 text-ink-teal-800 p-4 flex flex-wrap items-center gap-3">
      <div className="text-sm"><b>{created.intent.customerName}</b> · {formatTaka(created.intent.amountMinor)} · লিংক তৈরি হয়েছে</div>
      <code className="text-xs bg-surface-white text-ink-slate-800 border border-line-slate-300 rounded px-2 py-1 break-all flex-1 min-w-[200px]">{typeof window !== 'undefined' ? window.location.origin : ''}{created.link}</code>
      <button type="button" onClick={() => copy(created.link, created.intent.id)} className="text-sm font-bold rounded-lg border border-line-slate-300 px-3 py-1.5 bg-surface-white text-ink-slate-800">{copied === created.intent.id ? 'কপি হয়েছে' : 'কপি'}</button>
      <a href={created.link} target="_blank" rel="noreferrer" className="text-sm font-bold rounded-lg border border-line-slate-300 px-3 py-1.5 bg-surface-white text-ink-slate-800">খুলুন</a>
    </div>}
    <div className="overflow-x-auto rounded-2xl border border-line-slate-200 bg-surface-white text-ink-slate-800 shadow-sm">
      <table className="w-full text-sm">
        <thead className="bg-surface-slate-50 text-xs uppercase text-ink-slate-500"><tr><th className="text-left p-3">সময়</th><th className="text-left p-3">কাস্টমার</th><th className="text-left p-3">কাজ</th><th className="text-right p-3">টাকা</th><th className="text-left p-3">অবস্থা</th><th className="text-left p-3">TrxID / রসিদ</th><th className="p-3"></th></tr></thead>
        <tbody>
          {snap?.intents.length === 0 && <tr><td colSpan={7} className="p-6 text-center text-ink-slate-500">এখনো কোনো পেমেন্ট লিংক নেই।</td></tr>}
          {snap?.intents.map(i => <tr key={i.id} className="border-t border-line-slate-100">
            <td className="p-3 whitespace-nowrap text-ink-slate-500">{new Date(i.createdAt).toLocaleString('bn-BD', {dateStyle: 'short', timeStyle: 'short'})}</td>
            <td className="p-3"><div className="font-semibold">{i.customerName}</div><div className="text-xs font-mono text-ink-slate-500">{i.passportNo ?? ''} {i.mobile ?? ''}</div></td>
            <td className="p-3">{bkashPurposes[i.purpose].bn}</td>
            <td className="p-3 text-right font-bold whitespace-nowrap">{formatTaka(i.amountMinor)}</td>
            <td className="p-3"><span className={`text-xs font-bold px-2 py-1 rounded-full ${tone(i.status)}`}>{statusLabels[i.status].bn}</span></td>
            <td className="p-3 font-mono text-xs">{i.trxId ?? '—'}{i.receiptRef && <div className="text-ink-teal-700">{i.receiptRef}</div>}</td>
            <td className="p-3 text-right whitespace-nowrap">{i.status === 'checkout_created' && <button type="button" onClick={() => refresh(i.id)} className="text-xs font-bold text-ink-teal-700 underline">bKash-এ যাচাই</button>}</td>
          </tr>)}
        </tbody>
      </table>
    </div>
  </div>;
}
