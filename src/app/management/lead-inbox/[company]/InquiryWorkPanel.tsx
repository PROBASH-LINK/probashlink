import { useRef, useState } from 'react';
import { dhakaTime } from './ConversationHistory';
import { inquiryTimeZone, workStatusLabels, type WorkStatus } from '@/lib/lead-routing/inbox-work';

export type InquiryWork = { status: WorkStatus; followup: string | null; note: string | null; revision: string };

const dhakaInput = new Intl.DateTimeFormat('sv-SE', {
  timeZone: inquiryTimeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
  hourCycle: 'h23',
});

function inputTime(value: string | null) {
  return value ? dhakaInput.format(new Date(value)).replace(' ', 'T') : '';
}

type WorkDraft = { base: InquiryWork; status: WorkStatus; due: string; note: string };
function draftFrom(work: InquiryWork): WorkDraft {
  return { base: work, status: work.status, due: work.status === 'completed' ? '' : inputTime(work.followup), note: work.note ?? '' };
}

function SavedWork({work}: {work: InquiryWork}) {
  return <dl className="space-y-1 text-sm">
    <div><dt className="inline font-semibold">অবস্থা · </dt><dd className="inline">{workStatusLabels[work.status]}</dd></div>
    <div><dt className="inline font-semibold">পরবর্তী যোগাযোগ · </dt><dd className="inline">
      {work.status !== 'completed' && work.followup ? dhakaTime(work.followup) + ' (ঢাকা)' : 'নির্ধারিত নেই'}</dd></div>
    {work.note && <div><dt className="font-semibold">অভ্যন্তরীণ নোট</dt><dd className="whitespace-pre-wrap break-words">{work.note}</dd></div>}
  </dl>;
}

type Props = {
  work: InquiryWork; id: string; version: string; endpoint: string; editable: boolean;
  refresh: () => void; onSaved: (work: InquiryWork) => void;
};

export default function InquiryWorkPanel({ work, id, version, endpoint, editable, refresh, onSaved }: Props) {
  const [draft, setDraft] = useState<WorkDraft | null>(null);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [conflict, setConflict] = useState(false);
  const saving = useRef(false);
  const fields = draft ?? draftFrom(work);
  const stale = draft && (draft.base.revision !== work.revision || conflict);

  function edit(change: Partial<Pick<WorkDraft, 'status' | 'due' | 'note'>>) {
    setDraft(current => {
      const next = { ...(current ?? draftFrom(work)), ...change };
      if (next.status === 'completed') next.due = '';
      return next;
    });
    setNotice('');
  }

  async function save() {
    if (!draft || !editable || saving.current || stale) return;
    let due = draft.status === 'completed' || draft.base.status === 'completed' ? null : draft.base.followup;
    if (draft.status !== 'completed' && draft.due !== inputTime(due)) {
      if (draft.due && !Number.isFinite(Date.parse(draft.due + ':00+06:00'))) {
        setNotice('তারিখ ও ঢাকা সময় লিখুন।'); return;
      }
      due = draft.due ? new Date(draft.due + ':00+06:00').toISOString() : null;
    }
    saving.current = true;
    setBusy(true); setNotice('');
    try {
      const response = await fetch(endpoint, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'save_work', id, version, expected: draft.base.revision, status: draft.status, due, note: draft.note }),
      });
      if (response.status === 409) {
        setConflict(true); refresh(); return;
      }
      if (response.status === 403) {
        setNotice('এই অনুসন্ধানে পরিবর্তনের অনুমতি নেই।'); refresh(); return;
      }
      if (response.status === 400) {
        setNotice('অবস্থা, ফলো-আপের তারিখ ও নোট দেখে আবার চেষ্টা করুন।'); return;
      }
      if (!response.ok) throw Error();
      const saved: InquiryWork = await response.json();
      onSaved(saved); setDraft(null); setConflict(false); setNotice('লিডের তথ্য সংরক্ষিত হয়েছে।');
    } catch {
      setNotice('সংরক্ষণ নিশ্চিত হয়নি। আপনার লেখাটি এখানেই আছে।');
    } finally { saving.current = false; setBusy(false); }
  }

  return <section aria-label="ফলো-আপ ও অভ্যন্তরীণ নোট" className="space-y-3 rounded-lg border p-3">
    <h3 className="font-semibold">ফলো-আপ ও অভ্যন্তরীণ নোট</h3>
    {!editable ? <SavedWork work={work}/> : <form className="space-y-3" onSubmit={event => { event.preventDefault(); void save(); }}>
      <fieldset disabled={busy} className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <label>লিডের অবস্থা
            <select className="mt-1 block w-full rounded border p-2" value={fields.status}
              onChange={e => edit({ status: e.target.value as WorkStatus })}>
              {Object.entries(workStatusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label>পরবর্তী যোগাযোগ · ঢাকা সময়
            <input className="mt-1 block w-full rounded border p-2" type="datetime-local" disabled={fields.status === 'completed'} value={fields.due}
              onChange={e => edit({ due: e.target.value })}/>
          </label>
        </div>
        {fields.status === 'completed' && draft?.base.followup && <p className="text-sm">সংরক্ষণ করলে নির্ধারিত ফলো-আপ শেষ হবে।</p>}
        {fields.due && <button className="text-sm underline" type="button" onClick={() => edit({ due: '' })}>ফলো-আপের সময় সরান</button>}
        <label className="block">অভ্যন্তরীণ নোট
          <textarea className="mt-1 block w-full rounded border p-2" rows={3} maxLength={2000} value={fields.note}
            onChange={e => edit({ note: e.target.value })}/>
        </label>
        {stale && draft && <div className="space-y-2 rounded border p-3" role="alert">
          <p>লিডের তথ্য বদলেছে। আপনার লেখা উপরে আছে। নিচে সর্বশেষ সংরক্ষিত তথ্য দেখুন।</p>
          <SavedWork work={work}/>
          <div className="flex flex-wrap gap-3">
            <button type="button" className="underline" onClick={() => { setDraft(null); setConflict(false); setNotice(''); }}>
              সংরক্ষিত তথ্য নিন
            </button>
            {draft.base.revision !== work.revision && <button type="button" className="underline" onClick={() => {
              const original = draftFrom(draft.base);
              const fresh = draftFrom(work);
              const nextStatus = draft.status === original.status ? fresh.status : draft.status;
              const nextDue = draft.due === original.due ? fresh.due : draft.due;
              setDraft({ ...fresh, status: nextStatus, due: nextStatus === 'completed' ? '' : nextDue,
                note: draft.note === original.note ? fresh.note : draft.note });
              setConflict(false); setNotice('আপনার পরিবর্তন দেখে সংরক্ষণ করুন।');
            }}>আমার লেখা রাখুন</button>}
          </div>
        </div>}
        <button className="rounded border px-3 py-1" disabled={!draft || Boolean(stale)} type="submit">লিডের তথ্য সংরক্ষণ করুন</button>
      </fieldset>
    </form>}
    {notice && <p role="status" className="text-sm">{notice}</p>}
  </section>;
}
