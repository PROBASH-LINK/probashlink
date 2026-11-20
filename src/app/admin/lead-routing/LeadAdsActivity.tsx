'use client';

import {useEffect, useState} from 'react';
import {getReportResponse, stamp} from '@/lib/lead-routing/master-communication-report';
import s from './routing.module.css';

type Lead = {id: string; form: string; agency: string | null; staff: string | null; createdAt: string};
type Result = {enabledForms: number; total: number; inquiries: Lead[]; next: string | null};

export default function LeadAdsActivity({agency}: {agency: string}) {
  const [open, setOpen] = useState(false);
  const [before, setBefore] = useState('');
  const [revision, setRevision] = useState(0);
  const [page, setPage] = useState<Result | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    const query = new URLSearchParams({view: 'lead-ads'});
    if (agency !== 'all') query.set('agency', agency);
    if (before) query.set('before', before);
    async function read() {
      try {
        const response = await getReportResponse('/api/admin/communication?' + query, controller.signal);
        const body = await response.json();
        if (!Number.isInteger(body?.enabledForms) || !Number.isInteger(body?.total) || !Array.isArray(body?.inquiries)) {
          throw Error('Lead Ads-এর তথ্য পাওয়া যায়নি।');
        }
        if (!controller.signal.aborted) {
          setPage(body);
          setError('');
        }
      } catch (cause) {
        if (!controller.signal.aborted) {
          setPage(null);
          setError(cause instanceof Error ? cause.message : 'Lead Ads-এর তথ্য পড়া যায়নি।');
        }
      }
    }
    void read();
    return () => controller.abort();
  }, [open, agency, before, revision]);

  function refresh(cursor = '') {
    setPage(null);
    setError('');
    setBefore(cursor);
    setRevision(value => value + 1);
  }

  return <details className={s.detail} onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>Facebook Lead Ads · ফর্মের অনুসন্ধান</summary>
    {open && <>
      {error ? <p role="alert">{error}</p> : !page ? <p role="status">ফর্মের অনুসন্ধান লোড হচ্ছে…</p> : <>
        <p>Page-এর অনুমোদিত সক্রিয় ফর্ম · {page.enabledForms} · নির্বাচিত এজেন্সির অনুসন্ধান · {page.total}</p>
        {page.inquiries.length > 0 && <div className={s.scroll}><table className={s.reportTable}>
          <thead><tr><th>অনুসন্ধান</th><th>ফর্ম ID</th><th>এজেন্সি</th><th>Staff</th><th>জমার সময় · ঢাকা</th></tr></thead>
          <tbody>{page.inquiries.map(lead => <tr key={lead.id}>
            <th scope="row">#{lead.id}</th><td>{lead.form}</td><td>{lead.agency ?? 'বরাদ্দ বাকি'}</td>
            <td>{lead.staff ?? 'বরাদ্দ বাকি'}</td><td>{stamp(lead.createdAt)}</td>
          </tr>)}</tbody>
        </table></div>}
        {page.next && <button type="button" onClick={() => refresh(page.next!)}>আগের অনুসন্ধান</button>}
      </>}
      <button type="button" onClick={() => refresh()}>{before ? 'সাম্প্রতিক অনুসন্ধান' : 'হালনাগাদ করুন'}</button>
    </>}
  </details>;
}
