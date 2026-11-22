'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { ApplicationReviewRow, ApplicationStatus } from '@/lib/marketplace/agency-application';

const endpoint = '/api/admin/agency-applications';
const labels: Record<ApplicationStatus | 'all', string> = {
  'review-pending': 'পর্যালোচনার অপেক্ষায়',
  approved: 'অনুমোদিত',
  rejected: 'প্রত্যাখ্যাত',
  all: 'সব আবেদন',
};
type Page = { applications: ApplicationReviewRow[]; hasMore: boolean };

export default function AgencyApplicationReview() {
  const [filter, setFilter] = useState<ApplicationStatus | 'all'>('review-pending');
  const [page, setPage] = useState(0);
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<Page | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [working, setWorking] = useState('');
  const inFlight = useRef(false);

  function refresh() {
    setResult(null);
    setError('');
    setRevision(value => value + 1);
  }

  useEffect(() => {
    const controller = new AbortController();
    fetch(endpoint + '?' + new URLSearchParams({ status: filter, page: String(page) }), {
      cache: 'no-store', credentials: 'same-origin',
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15_000)]),
    }).then(async response => {
      if (!response.ok) throw Error();
      const list: Page = await response.json();
      if (!Array.isArray(list.applications) || typeof list.hasMore !== 'boolean') throw Error();
      if (!controller.signal.aborted) setResult(list);
    }).catch(() => {
      if (!controller.signal.aborted) setError('আবেদনের তালিকা পাওয়া যায়নি। আবার চেষ্টা করুন।');
    });
    return () => controller.abort();
  }, [filter, page, revision]);

  async function review(event: FormEvent<HTMLFormElement>, reference: string) {
    event.preventDefault();
    if (inFlight.current) return;
    const form = new FormData(event.currentTarget, (event.nativeEvent as SubmitEvent).submitter);
    const decision = form.get('decision');
    if (decision !== 'approved' && decision !== 'rejected') return;
    inFlight.current = true;
    setWorking(reference);
    setNotice('');
    try {
      const response = await fetch(endpoint, {
        method: 'PATCH', credentials: 'same-origin', cache: 'no-store',
        headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(15_000),
        body: JSON.stringify({ reference, decision, evidence: form.get('evidence') }),
      });
      const body = await response.json();
      if (response.status === 409) {
        setNotice('এই আবেদনের সিদ্ধান্ত ইতিমধ্যে দেওয়া হয়েছে।');
        refresh();
        return;
      }
      if (body.error === 'LICENCE_REQUIRED') {
        setNotice('অনুমোদনের জন্য আবেদনে একটি লাইসেন্স বা নিবন্ধন নম্বর প্রয়োজন।');
        return;
      }
      if (!response.ok || body.receipt?.reference !== reference || body.receipt?.status !== decision) throw Error();
      setNotice(reference + ' · ' + labels[decision]);
      setPage(0);
      refresh();
    } catch {
      setNotice('সিদ্ধান্ত সংরক্ষণ নিশ্চিত হয়নি। অবস্থা দেখে আবার চেষ্টা করুন।');
      refresh();
    } finally {
      inFlight.current = false;
      setWorking('');
    }
  }

  function goTo(newPage: number) {
    setPage(newPage);
    refresh();
  }

  return <section className="space-y-4" aria-label="আবেদন পর্যালোচনা">
    <div className="flex flex-wrap items-end gap-3">
      <label className="grid gap-1">অবস্থা
        <select className="rounded border p-2" value={filter} onChange={event => {
          setFilter(event.target.value as typeof filter);
          setPage(0);
          refresh();
        }}>
          {Object.entries(labels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      <button className="rounded border px-3 py-2" type="button" onClick={refresh}>হালনাগাদ</button>
    </div>
    {notice && <p role="status">{notice}</p>}
    {error ? <p role="alert">{error}</p> : result === null ? <p role="status">লোড হচ্ছে…</p> :
      !result.applications.length && <p>এই অবস্থায় কোনো আবেদন নেই।</p>}
    {result?.applications.map(row => {
      const { details, countries, works, notes } = row.application;
      return <details key={row.reference} className="rounded border p-3">
        <summary className="cursor-pointer">
          <strong>{details.name}</strong> · {row.reference} · {labels[row.status]}
        </summary>
        <dl className="my-3 grid gap-2">
          <div><dt>প্রতিষ্ঠানের ধরন</dt><dd>{details.type === 'recruiting' ? 'রিক্রুটিং' : 'ট্রাভেল'}</dd></div>
          <div><dt>লাইসেন্স / নিবন্ধন</dt><dd>{details.licence || 'দেওয়া হয়নি'}</dd></div>
          <div><dt>যোগাযোগ</dt><dd className="break-words">{details.person} · {details.email} · {details.phone}</dd></div>
          <div><dt>অফিসের ঠিকানা</dt><dd>{details.address}</dd></div>
          <div><dt>দেশ ও সেবা</dt><dd>{countries.join(', ')} · {works.join(', ')}</dd></div>
          {notes && <div><dt>আবেদনকারীর নোট</dt><dd className="break-words">{notes}</dd></div>}
          {row.evidence && <div><dt>যাচাইয়ের রেফারেন্স / প্রত্যাখ্যানের কারণ</dt><dd className="break-words">{row.evidence}</dd></div>}
        </dl>
        {row.status === 'review-pending' && <form onSubmit={event => review(event, row.reference)} className="grid gap-2">
          <label className="grid gap-1">লাইসেন্স যাচাইয়ের রেফারেন্স অথবা প্রত্যাখ্যানের কারণ
            <textarea className="rounded border p-2" name="evidence" required maxLength={500} />
          </label>
          <div className="flex flex-wrap gap-2">
            <button className="rounded border px-3 py-2" type="submit" name="decision" value="approved"
              disabled={Boolean(working) || !details.licence}>যাচাই করে অনুমোদন দিন</button>
            <button className="rounded border px-3 py-2" type="submit" name="decision" value="rejected"
              disabled={Boolean(working)}>প্রত্যাখ্যান করুন</button>
          </div>
        </form>}
      </details>;
    })}
    <div className="flex gap-2">
      <button type="button" disabled={!page || !result} onClick={() => goTo(page - 1)}>আগের পৃষ্ঠা</button>
      <button type="button" disabled={!result?.hasMore} onClick={() => goTo(page + 1)}>পরের পৃষ্ঠা</button>
    </div>
  </section>;
}
