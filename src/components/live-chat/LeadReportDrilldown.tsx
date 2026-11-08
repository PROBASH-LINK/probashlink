'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, ChevronLeft, ChevronRight, ClipboardList, Loader2, RefreshCw } from 'lucide-react';
import { leadReportSearch, type LeadReportDetail } from '@/lib/reports/lead-performance';
import { leadDrilldownBackHref, leadDrilldownHref, leadReportMetricDescriptions, parseLeadDrilldown } from '@/lib/reports/lead-report-drilldown';
import css from './LeadReportDrilldown.module.css';

const date = (value: string | null) => value ? new Date(value).toLocaleString('bn-BD', { timeZone: 'Asia/Dhaka', year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'নথিভুক্ত নেই';
const count = (value: number) => value.toLocaleString('bn-BD');

export default function LeadReportDrilldown({ search, ownerKey, selectedId, actorReady, actorUnavailable, onReconnect, onSelect }: {
  search: string; ownerKey: string; selectedId: string | null; actorReady: boolean; actorUnavailable: boolean; onReconnect: () => void; onSelect: (id: number, asOf?: string) => void;
}) {
  let input: ReturnType<typeof parseLeadDrilldown> | null = null;
  try { input = parseLeadDrilldown(new URLSearchParams(search)); } catch { /* Invalid links fail closed rather than opening an unrelated inbox. */ }
  const queryString = input ? leadReportSearch(input, { metric: input.metric, status: input.status, page: input.page, pageSize: input.pageSize }).toString() : '';
  const query = useQuery({
    queryKey: ['lead-report-detail', ownerKey, queryString],
    queryFn: async ({ signal }): Promise<LeadReportDetail> => {
      const response = await fetch(`/api/lead-center/report?${queryString}`, { cache: 'no-store', signal: AbortSignal.any([signal, AbortSignal.timeout(45_000)]) });
      if (!response.ok) throw new Error(response.status === 401 ? 'আবার সাইন ইন করুন।' : response.status === 403 ? 'এই রিপোর্ট দেখার অনুমতি নেই বা দায়িত্ব বদলেছে।' : response.status === 400 ? 'রিপোর্টের ফিল্টার সঠিক নয়। রিপোর্টে ফিরে আবার নির্বাচন করুন।' : 'সম্পূর্ণ তালিকা পাওয়া যায়নি। আবার চেষ্টা করুন।');
      return response.json();
    },
    enabled: actorReady && input !== null,
    staleTime: 0, gcTime: 0, retry: false,
  });
  // Hide cached rows during every refresh; a new scope must never show old totals.
  const data = actorReady && !query.isFetching && !query.isError ? query.data : undefined;
  const metric = input ? leadReportMetricDescriptions[input.metric] : null;
  const asOf = data?.window.asOf ?? input?.asOf;
  const back = input ? leadDrilldownBackHref(input, asOf) : '/management/dashboard/whatsapp-chat?view=reports';
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const staffMeaning = input && ['call_attempts', 'connected_calls', 'unique_contacted'].includes(input.metric) ? 'নথিভুক্ত কলকারী' : metric?.kind === 'work' || metric?.kind === 'visit' ? 'দায়িত্বের স্টাফ' : 'বর্তমান দায়িত্বপ্রাপ্ত';

  return <section className={`${css.panel} ${selectedId ? css.selected : ''}`} aria-label="Report detail list">
    <header className={css.header}><Link href={back} className={css.icon} aria-label="Back to work reports"><ArrowLeft size={21}/></Link><div><h1>{metric?.title ?? 'রিপোর্টের বিস্তারিত তালিকা'}</h1><p>Lead Center · শুধু তথ্য দেখা</p></div><button className={css.icon} disabled={!input || !actorReady || query.isFetching} onClick={() => void query.refetch()} aria-label="Refresh report details"><RefreshCw size={19} className={query.isFetching ? 'animate-spin' : ''}/></button></header>
    {input && <div className={css.scope}>
      <p><strong>সময়:</strong> {input.from} — {input.to} · ঢাকা</p>
      <p><strong>দেশ:</strong> {input.country ?? 'সব দেশ'} · <strong>উৎস:</strong> {input.source ?? 'সব উৎস'}</p>
      {input.staff && <p><strong>স্টাফ filter:</strong> {data?.rows[0]?.staff || 'নির্বাচিত স্টাফ'} · {staffMeaning}</p>}
      {input.status && <p><strong>বর্তমান status:</strong> {input.status}</p>}
      {asOf && <p><strong>তথ্যের cutoff:</strong> {date(asOf)} · ঢাকা</p>}
      <p>{metric?.note}</p>
    </div>}
    {!input ? <div role="alert" className={css.error}>রিপোর্টের লিংক বা ফিল্টার সঠিক নয়। <Link href={back}>রিপোর্টে ফিরুন</Link></div> : actorUnavailable ? <div role="alert" className={css.error}>সেশন যাচাই করা যায়নি। <button onClick={onReconnect}>আবার চেষ্টা করুন</button></div> : query.isError ? <div role="alert" className={css.error}>{query.error.message} <button onClick={() => void query.refetch()}>আবার চেষ্টা করুন</button></div> : !data ? <div role="status" className={css.empty}><Loader2 className="animate-spin"/>রিপোর্টের সম্পূর্ণ তালিকা যাচাই হচ্ছে…</div> : <>
      <div className={css.totals} aria-live="polite"><strong>মোট {count(data.total)} {metric?.unit}</strong><span>পৃথক লিড {count(data.uniqueLeads)}</span><small>এই পাতায় {count(data.rows.length)} রেকর্ড</small></div>
      <div className={css.rows}>
        {data.rows.length ? data.rows.map(row => <article key={row.rowId} className={`${css.row} ${String(row.leadId) === selectedId ? css.active : ''}`}>
          <div className={css.rowHeader}><Link href={leadDrilldownHref(input, { leadId: row.leadId, asOf })} onClick={event=>{if(event.button===0&&!event.metaKey&&!event.ctrlKey&&!event.shiftKey&&!event.altKey){event.preventDefault();onSelect(row.leadId,asOf);}}} aria-label={`Open lead ${row.leadId} ${row.name}`}>{row.name || 'নাম নথিভুক্ত নেই'} <span>Lead #{row.leadId}</span></Link><small>{metric?.unit} · {row.rowId}</small></div>
          <dl><div><dt>{staffMeaning}</dt><dd>{row.staff || 'নথিভুক্ত নেই'}</dd></div><div><dt>বর্তমান status</dt><dd>{row.status || 'নথিভুক্ত নেই'}</dd></div><div><dt>উৎস / দেশ</dt><dd>{row.source || 'Unknown'} · {row.country || 'পর্যালোচনা প্রয়োজন'}</dd></div>{metric?.time && <div><dt>{metric.time}</dt><dd>{date(row.occurredAt)}</dd></div>}{row.outcome && <div><dt>Call outcome</dt><dd>{row.outcome}</dd></div>}{row.responseMinutes != null && <div><dt>প্রথম সফল সাড়ার সময়</dt><dd>{count(row.responseMinutes)} মিনিট</dd></div>}</dl>
        </article>) : <div className={css.empty}><ClipboardList size={34}/><strong>{data.total === 0 ? 'এই ফিল্টারে কোনো রেকর্ড নেই' : 'এই পাতায় কোনো রেকর্ড নেই'}</strong>{data.total > 0 && <Link href={leadDrilldownHref(input, { page: 1, asOf })}>প্রথম পাতায় ফিরুন</Link>}</div>}
      </div>
      <footer className={css.pagination}><span>{data.page > 1 ? <Link href={leadDrilldownHref(input, { page: data.page - 1, asOf })} aria-label="Previous report page"><ChevronLeft size={20}/>আগের</Link> : <span aria-disabled="true"><ChevronLeft size={20}/>আগের</span>}</span><span>পাতা {count(data.page)} / {count(pages)}</span><span>{data.page < pages ? <Link href={leadDrilldownHref(input, { page: data.page + 1, asOf })} aria-label="Next report page">পরের<ChevronRight size={20}/></Link> : <span aria-disabled="true">পরের<ChevronRight size={20}/></span>}</span></footer>
    </>}
  </section>;
}
