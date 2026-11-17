'use client';

import {useEffect, useMemo, useRef, useState} from 'react';
import {AlertCircle, Building2, CalendarDays, Clock3, Download, History, RefreshCw, Users} from 'lucide-react';
import {companyLabels, type CompanyId} from '@/lib/companies/catalog';
import {useMasterLanguage} from '@/components/master-dashboard/MasterDashboardPreferences';
import {validateDailyAssignmentReport, type DailyAssignmentReportData} from '@/lib/reports/daily-assignment';
import type {DailyCompanyPngFile} from '@/lib/reports/daily-company-image';
import css from './HourlyAssignmentReport.module.css';

type CompanyFilter = CompanyId | 'all';
type ReportCompany = DailyAssignmentReportData['companies'][number];
type StaffRow = ReportCompany['staff'][number];
type DayRow = StaffRow['totals'];
type Snapshot = {scope: string; report: DailyAssignmentReportData};
type Props = {previewReport?: DailyAssignmentReportData; initialCompany?: CompanyFilter};
const companyIds: CompanyId[] = ['alislah', 'thawabet', 'srp', 'mahmuda', 'ayman'];
const REFRESH = 300_000;
const dhakaDate = (date = new Date()) => new Intl.DateTimeFormat('en-CA', {timeZone: 'Asia/Dhaka'}).format(date);
const nextRefresh = () => Math.min(Date.now()+REFRESH,Date.parse(`${dhakaDate()}T00:00:00+06:00`)+86_400_000+1000);
const initialSelection = (report?: DailyAssignmentReportData) => ({date: report?.window.date || dhakaDate()});
const rangeLabel = () => '00:00 – 24:00';
const valueFor = (staff: StaffRow) => staff.totals;
const unresolvedReplySender = (staff: StaffRow) => staff.key === 'reply-sender-unresolved';
const staffHeadcount = (company: ReportCompany) => company.staff.filter(staff => !unresolvedReplySender(staff)).length;

function sumMetric(companies: ReportCompany[], metric: 'leadAssignments' | 'chatAssignments' | 'staffReplies') {
  let count = 0;
  for (const company of companies) {
    const coverage = metric === 'staffReplies' ? company.coverage.replies : company.coverage[metric];
    if (coverage === 'unavailable') return null;
    for (const staff of company.staff) {
      const value = valueFor(staff)?.[metric];
      if (value === null || value === undefined) return null;
      count += value;
    }
  }
  return count;
}

export default function DailyAssignmentReport({previewReport, initialCompany = 'all'}: Props) {
  const {language} = useMasterLanguage();
  const t = (bn: string, en: string) => language === 'bn' ? bn : en;
  const [initial] = useState(() => initialSelection(previewReport));
  const [date, setDate] = useState(initial.date);
  const [company, setCompany] = useState<CompanyFilter>(initialCompany);
  const [followLatest, setFollowLatest] = useState(true);
  const [revision, setRevision] = useState(0);
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [loading, setLoading] = useState(!previewReport);
  const [error, setError] = useState<string | null>(null);
  const [exportingCompany, setExportingCompany] = useState<CompanyId | null>(null);
  const [pngFailure, setPngFailure] = useState<{company: CompanyId; context: string} | null>(null);
  const [pngParts, setPngParts] = useState<{company: CompanyId; context: string; files: DailyCompanyPngFile[]} | null>(null);
  const exportLock = useRef(false);
  const [clock, setClock] = useState(() => Date.now());
  const requestId = useRef(0);
  const scope = `${date}|${company}`;
  const number = (value: number | null | undefined) => value === null || value === undefined ? '—' : new Intl.NumberFormat(language === 'bn' ? 'bn-BD' : 'en-GB').format(value);

  useEffect(() => {
    if (previewReport) return;
    const id = ++requestId.current;
    const controller = new AbortController();
    let ended = false;
    let timer: ReturnType<typeof setTimeout>;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    let lastRefresh = 0;
    let busy = false;
    const current = () => !ended && requestId.current === id;
    const load = async () => {
      if (busy || !current()) return;
      busy = true;
      setLoading(true); setError(null); setSnapshot(null);
      const call = new AbortController();
      const stop = () => call.abort();
      controller.signal.addEventListener('abort', stop, {once: true});
      timeout = setTimeout(() => call.abort(), 25_000);
      try {
        const response = await fetch(`/api/admin/reports/hourly-assignments?${new URLSearchParams({date, company})}`, {
          cache: 'no-store', credentials: 'same-origin', signal: call.signal,
        });
        if (!response.ok) throw new Error(response.status === 401 ? 'SIGN_IN_REQUIRED' : response.status === 403 ? 'ACCESS_DENIED' : response.status === 400 ? 'INVALID_DATE' : 'REPORT_UNAVAILABLE');
        const report: unknown = await response.json();
        if (!validateDailyAssignmentReport(report, {date, company})) throw new Error('INCOMPLETE_REPORT');
        if (current()) setSnapshot({scope, report});
      } catch (failure) {
        if (current()) setError(failure instanceof Error ? failure.message : 'REPORT_UNAVAILABLE');
      } finally {
        clearTimeout(timeout);
        controller.signal.removeEventListener('abort', stop);
        busy = false; lastRefresh = Date.now();
        if (current()) {setLoading(false); setClock(Date.now());}
      }
    };
    const schedule = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        setClock(Date.now());
        if (followLatest) {const latest = initialSelection(); setDate(latest.date);}
        if (document.visibilityState !== 'hidden') void load();
        schedule();
      }, Math.max(1000, nextRefresh() - Date.now() + 1000));
    };
    const resume = () => {
      if (document.visibilityState !== 'hidden') {
        setClock(Date.now());
        if (followLatest) {const latest = initialSelection(); setDate(latest.date);}
        if (Date.now()-lastRefresh >= REFRESH || (followLatest && date !== dhakaDate())) void load();
      }
    };
    void load(); schedule();
    document.addEventListener('visibilitychange', resume);
    return () => {
      ended = true; controller.abort(); clearTimeout(timeout); clearTimeout(timer);
      document.removeEventListener('visibilitychange', resume);
    };
  }, [date, company, revision, scope, previewReport, followLatest]);

  const data = previewReport || (snapshot?.scope === scope && !loading && !error ? snapshot.report : null);
  const visibleCompanies = useMemo(() => data?.companies.filter(row => company === 'all' || row.id === company) || [], [data, company]);
  const asOf = new Date(data?.window.asOf || clock);
  const today = dhakaDate(asOf);
  const partial = date === today;
  const staffCount = visibleCompanies.reduce((sum, item) => sum + staffHeadcount(item), 0);
  const staffName = (staff: StaffRow) => unresolvedReplySender(staff) ? t('উত্তরের প্রেরক শনাক্ত হয়নি', 'Unresolved reply sender') : staff.name;
  const staffHint = (staff: StaffRow) => unresolvedReplySender(staff) ? t('কোনো স্টাফের নামে যোগ করা হয়নি', 'Not attributed to a staff member') : !staff.active ? t('নিষ্ক্রিয় বা সংরক্ষিত পরিচয়', 'Inactive or historical identity') : null;
  const updated = data ? new Intl.DateTimeFormat(language === 'bn' ? 'bn-BD' : 'en-GB', {timeZone: 'Asia/Dhaka', hour: '2-digit', minute: '2-digit', hour12: true}).format(asOf) : null;
  const amount = (item: ReportCompany, row: DayRow | undefined, key: keyof Pick<DayRow, 'leadAssignments' | 'chatAssignments' | 'uniqueNumbers' | 'staffReplies' | 'unansweredChats'>) => {
    const coverage = key === 'staffReplies' ? item.coverage.replies : key === 'uniqueNumbers' ? item.coverage.numbers : key === 'unansweredChats' ? item.coverage.unanswered : item.coverage[key];
    return coverage === 'unavailable' ? '—' : number(row?.[key]);
  };
  const exportContext = `${scope}|day|${language}`;
  async function savePngPart(item: ReportCompany, file: DailyCompanyPngFile) {
    try {
      const {downloadDailyCompanyPng} = await import('@/lib/reports/daily-company-image');
      downloadDailyCompanyPng(file);
    } catch {setPngFailure({company: item.id, context: exportContext});}
  }
  async function exportCompanyPng(item: ReportCompany) {
    if (!data || loading || exportLock.current) return;
    exportLock.current = true; setExportingCompany(item.id); setPngFailure(null); setPngParts(null);
    try {
      const {createDailyCompanyReportPng, downloadDailyCompanyPng} = await import('@/lib/reports/daily-company-image');
      const files = await createDailyCompanyReportPng({company: item, date: data.window.date, asOf: data.window.asOf, language, sample: Boolean(previewReport)});
      if (files.length === 1) downloadDailyCompanyPng(files[0]);
      else setPngParts({company: item.id, context: exportContext, files});
    } catch {setPngFailure({company: item.id, context: exportContext});}
    finally {exportLock.current = false; setExportingCompany(null);}
  }
  const coverageNotes: Record<string, [string, string]> = {
    current_lead_on_staff_only: ['পুরোনো তারিখ দেখলেও বর্তমানে LEAD ON থাকা স্টাফদের নিয়েই তালিকা, মোট হিসাব ও PNG তৈরি হয়।', 'The roster, totals and PNG use staff whose Lead switch is currently ON, including when viewing an earlier date.'],
    assignment_events_include_reassignments: ['একই লিড বা চ্যাট আবার কাউকে দিলে সেটিও বরাদ্দ হিসেবে গণনা হয়।', 'Assigning the same lead or chat again counts as another assignment.'],
    lead_and_chat_counts_overlap: ['একই ব্যক্তির লিড ও চ্যাট দুটোই থাকতে পারে; দুই সংখ্যা যোগ করে মোট মানুষ ধরবেন না।', 'A person can have both a lead and a chat; the two counts are not a total of people.'],
    historical_assignment_capture_partial: ['পুরোনো বরাদ্দের কিছু ইতিহাস নেই। পাওয়া ইতিহাসের হিসাব দেখানো হয়েছে।', 'Some older assignments were not recorded. The figures include the available history.'],
    historical_reply_sender_unavailable: ['পুরোনো উত্তরের প্রেরক বা সফলভাবে পাঠানোর সময় নির্ভরযোগ্যভাবে পাওয়া যায়নি।', 'The sender or successful send time of older replies is not reliably recorded.'],
    historical_number_snapshot_unavailable: ['পুরোনো বরাদ্দের সময়কার নম্বর সংরক্ষিত নেই; বর্তমান নম্বর দিয়ে আগের হিসাব করা হয়নি।', 'Numbers at the time of older assignments were not retained; current numbers are not used to reconstruct them.'],
    activation_day_partial: ['এই দিনের মাঝামাঝি থেকে পূর্ণ তথ্য সংরক্ষণ শুরু হয়েছে।', 'Complete recording started partway through this day.'],
    baselines_excluded_from_assignments: ['আগে থেকেই দায়িত্বে থাকা লিড নতুন বরাদ্দ হিসেবে ধরা হয়নি।', 'Leads already owned when recording began are not counted as new assignments.'],
    replies_use_actual_sender: ['যে স্টাফ উত্তর পাঠিয়েছেন, উত্তরটি তাঁর হিসাবে থাকে; চ্যাটের বর্তমান দায়িত্বপ্রাপ্তের নামে নয়।', 'Replies count for the staff member who sent them, not the current conversation owner.'],
    replies_exclude_ai_system_customer: ['শুধু স্টাফের পাঠানো উত্তর গণনা হয়; গ্রাহক, AI ও সিস্টেমের মেসেজ বাদ।', 'Only human staff replies count; customer, AI and system messages are excluded.'],
    replies_sent_not_delivery: ['সফলভাবে পাঠানোর রেকর্ড গণনা হয়; গ্রাহক পেয়েছেন বা পড়েছেন—এমন দাবি নয়।', 'A successful send record counts; it does not mean the recipient received or read it.'],
    replies_exclude_pending_failed: ['পাঠানোর অপেক্ষায় থাকা বা ব্যর্থ উত্তর গণনা হয় না।', 'Queued and failed replies do not count.'],
    reply_send_time_unavailable: ['কিছু উত্তরের পাঠানোর নির্ভরযোগ্য সময় পাওয়া যায়নি; সংশ্লিষ্ট দিনের পূর্ণ উত্তরের সংখ্যা দেখানো হয়নি।', 'Some replies have no reliable send time; affected days do not show a complete reply count.'],
    reply_sender_unresolved: ['উত্তরের প্রেরক নিশ্চিত না হলে কোনো LEAD ON স্টাফের নামে উত্তরটি যোগ করা হয় না।', 'Replies with unresolved senders are not attributed to any Lead ON staff member.'],
    unanswered_uses_day_cutoff: ['উত্তর বাকি হিসাব অতীত দিনের শেষ পর্যন্ত, আর চলতি দিনের জন্য এখন পর্যন্ত ধরা হয়।', 'Awaiting staff reply is measured at the end of a past day, or up to now for the current day.'],
    unanswered_same_assignment_epoch: ['ওই দিনে বরাদ্দ হওয়া চ্যাটের সর্বশেষ দায়িত্ব যাচাই করা হয়; সময়সীমায় অন্য স্টাফের কাছে গেলে আগের স্টাফের বাকি হিসেবে থাকে না।', 'Only chats assigned in the selected day and still owned by that staff member at the cutoff can remain awaiting reply.'],
    unanswered_actual_assigned_staff_reply: ['বরাদ্দের পর দায়িত্বপ্রাপ্ত স্টাফের সফল উত্তর থাকলে চ্যাটটি উত্তর বাকি হিসেবে গণনা হয় না। অন্য স্টাফ বা AI-এর উত্তর এই শর্ত পূরণ করে না।', 'A successful reply from the assigned staff member since assignment clears this count. Another staff member’s or an AI reply does not.'],
    unanswered_history_unavailable: ['আগের বরাদ্দ ও উত্তরের নির্ভরযোগ্য ইতিহাস না থাকলে উত্তর বাকি সংখ্যা দেখানো হয় না।', 'Awaiting-reply counts are unavailable when reliable assignment and reply history is missing.'],
    unanswered_identity_or_time_unresolved: ['প্রেরক বা পাঠানোর সময় নিশ্চিত না হলে সংশ্লিষ্ট উত্তর বাকি সংখ্যায় “—” থাকে; অনুমান করা হয় না।', 'Uncertain sender identity or send time makes the affected awaiting-reply count unavailable rather than guessed.'],
    unique_numbers_per_staff_day: ['ইউনিক নম্বর প্রতিটি স্টাফ ও দিনের মধ্যে আলাদাভাবে গণনা হয়; যোগফল ইউনিক মোট নয়।', 'Unique numbers are counted separately for each staff member and day; their sum is not a unique total.'],
    invalid_or_missing_numbers_excluded: ['ফাঁকা বা অকার্যকর নম্বর ইউনিক নম্বরের হিসাবে নেই।', 'Missing or invalid numbers are excluded from unique-number counts.'],
    unresolved_staff_separate: ['পরিচয় বা বর্তমান LEAD ON অবস্থা নিশ্চিত না হলে সেই স্টাফ এই তালিকায় আসেন না।', 'Staff with unresolved identities or unconfirmed current Lead ON status are excluded from this roster.'],
  };
  const noteText = (note: string) => coverageNotes[note] ? t(...coverageNotes[note]) : t('এই তথ্যের ইতিহাস অসম্পূর্ণ হতে পারে।', 'The history for this measure may be incomplete.');
  const errorText = error === 'SIGN_IN_REQUIRED' ? t('সেশন শেষ হয়েছে। আবার সাইন ইন করুন।', 'Your session has ended. Sign in again.') : error === 'ACCESS_DENIED' ? t('এই রিপোর্ট দেখার অনুমতি নেই।', 'You do not have permission to view this report.') : error === 'INVALID_DATE' ? t('সঠিক তারিখ নির্বাচন করুন।', 'Choose a valid report date.') : t('সম্পূর্ণ রিপোর্ট পাওয়া যায়নি। আবার চেষ্টা করুন।', 'The complete report could not be loaded. Please try again.');

  return <section className={css.root} aria-label={t('দৈনিক স্টাফ বরাদ্দ রিপোর্ট', 'Daily staff assignment report')}>
    <header className={css.heading}>
      <div className={css.headingIdentity}><span className={css.heroIcon}><Clock3 size={24} aria-hidden="true"/></span><div><p className={css.eyebrow}>{t('মাস্টার রিপোর্ট', 'MASTER REPORTS')}</p><h1>{t('দৈনিক স্টাফ বরাদ্দ', 'Daily staff assignments')}</h1><p className={css.description}>{t('বর্তমানে LEAD ON থাকা স্টাফদের চ্যাট বরাদ্দ, উত্তর ও উত্তর বাকি—পুরো দিনের হিসাবে দেখুন।', 'Daily chat assignments, replies and awaiting replies for staff whose Lead switch is currently ON.')}</p></div></div>
      <div className={css.refreshBlock}><button type="button" className={css.refresh} disabled={loading || Boolean(previewReport)} onClick={() => setRevision(value => value + 1)}><RefreshCw size={15} className={loading ? css.spinning : undefined} aria-hidden="true"/>{t('আবার দেখুন', 'Refresh')}</button><span><i aria-hidden="true"/>{previewReport ? t('নমুনা ভিউ', 'Sample view') : t('প্রতি ৫ মিনিটে আপডেট', 'Refreshes every 5 minutes')}</span></div>
    </header>

    {previewReport && <div className={css.sampleNotice}><AlertCircle size={17} aria-hidden="true"/><span>{t('নমুনা প্রিভিউ · এখানে দেখানো সংখ্যা কাল্পনিক; আসল কোম্পানির রিপোর্ট নয়।', 'Sample preview · Figures shown here are fictional, not actual company results.')}</span></div>}

    <div className={css.filters}>
      <label><span><CalendarDays size={14} aria-hidden="true"/>{t('তারিখ', 'Date')}</span><input type="date" value={date} max={dhakaDate()} disabled={Boolean(previewReport)} onChange={event => {setFollowLatest(false); setDate(event.target.value);}}/></label>
      <label><span><Building2 size={14} aria-hidden="true"/>{t('কোম্পানি', 'Company')}</span><select value={company} onChange={event => setCompany(event.target.value as CompanyFilter)}><option value="all">{t('সব কোম্পানি', 'All companies')}</option>{companyIds.map(id => <option key={id} value={id}>{companyLabels[id]}</option>)}</select></label>
      <div className={css.timezone}><strong>{t('বাংলাদেশ সময়', 'Bangladesh time')}</strong><span>{t('রাত ১২টা থেকে পরের রাত ১২টা · ২৪ ঘণ্টা', 'Midnight to next midnight · 24 hours')}</span>{!previewReport && <button type="button" className={css.latestHour} aria-pressed={followLatest} onClick={() => {setDate(dhakaDate()); setFollowLatest(true);}}>{t('আজকের হিসাব', 'Today')}</button>}</div>
    </div>

    {!previewReport && error ? <div className={css.failure} role="alert"><AlertCircle size={24} aria-hidden="true"/><strong>{errorText}</strong><button type="button" onClick={() => setRevision(value => value + 1)}>{t('আবার চেষ্টা করুন', 'Try again')}</button></div> : !data || loading ? <div className={css.loading} role="status"><RefreshCw size={24} className={css.spinning} aria-hidden="true"/><strong>{t('দিনের রিপোর্ট লোড হচ্ছে', 'Loading the daily report')}</strong><span>{t('সর্বশেষ তথ্য পাওয়া পর্যন্ত আগের সংখ্যা দেখানো হচ্ছে না।', 'Previous figures are hidden until the latest report is available.')}</span></div> : <>
      <div className={css.periodHeading}><div><span className={css.periodTag}>{partial ? t('চলতি দিন', 'CURRENT DAY') : t('নির্বাচিত দিন', 'SELECTED DAY')}</span><h2>{rangeLabel()}{partial && <small>{t('এখন পর্যন্ত', 'so far')}</small>}</h2></div><p>{t('সর্বশেষ আপডেট', 'Last updated')} <strong>{updated}</strong></p></div>
      <div className={css.metrics}>
        <article><span className={css.metricIcon}><History size={18} aria-hidden="true"/></span><div><span>{t('স্টাফের উত্তর', 'Staff replies')}</span><strong>{number(sumMetric(visibleCompanies, 'staffReplies'))}</strong><small>{t('স্টাফের সফলভাবে পাঠানো উত্তর', 'Replies successfully sent by staff')}</small></div></article>
        <article><span className={css.metricIcon}><Users size={18} aria-hidden="true"/></span><div><span>{t('LEAD ON স্টাফ', 'Lead ON staff')}</span><strong>{number(staffCount)}</strong><small>{t(`${number(visibleCompanies.length)}টি কোম্পানি · শূন্য বরাদ্দও দেখা যায়`, `${visibleCompanies.length} companies · Zero assignments included`)}</small></div></article>
      </div>

      <div className={css.companyHeading}><div><h2>{t('কোম্পানি ও স্টাফের বিস্তারিত', 'Company and staff details')}</h2><p>{t('নির্বাচিত দিনের মোট হিসাব · বাংলাদেশ সময় রাত ১২টা–পরের রাত ১২টা।', 'Daily totals · Bangladesh midnight to next midnight.')}</p></div></div>

      {!visibleCompanies.length && <p className={css.empty}>{t('এই নির্বাচনে কোম্পানির তথ্য পাওয়া যায়নি।', 'No company data is available for this selection.')}</p>}
      {visibleCompanies.map(item => <section key={item.id} className={css.companyPanel}>
        <header className={css.companyHeader}><div className={css.companyIdentity}><span className={css.companyMark}>{item.name.slice(0, 2)}</span><div><h3>{item.name}</h3><p>{number(staffHeadcount(item))} {t('জন LEAD ON স্টাফ', 'Lead ON staff')}{Object.values(item.coverage).includes('partial') && <span className={css.partialCoverage}>{t(' · আংশিক ইতিহাস', ' · Partial history')}</span>}</p></div></div><div className={css.companyActions}><div className={css.companySummary}><span>{t('স্টাফের উত্তর', 'Staff replies')} <strong>{number(sumMetric([item], 'staffReplies'))}</strong></span></div><button type="button" className={css.downloadPng} disabled={exportingCompany !== null} aria-busy={exportingCompany === item.id} aria-label={`${item.name} · ${t('এই দিনের রিপোর্ট PNG ডাউনলোড করুন', 'Download this day’s report as PNG')}`} title={t('কোম্পানির রিপোর্ট PNG ডাউনলোড করুন', 'Download company report as PNG')} onClick={() => {void exportCompanyPng(item);}}>{exportingCompany === item.id ? <RefreshCw size={14} className={css.spinning} aria-hidden="true"/> : <Download size={14} aria-hidden="true"/>}{exportingCompany === item.id ? t('তৈরি হচ্ছে', 'Preparing') : 'PNG'}</button></div></header>
        {pngFailure?.company === item.id && pngFailure.context === exportContext && <p className={css.exportError} role="alert">{t('PNG তৈরি বা ডাউনলোড করা যায়নি। আবার চেষ্টা করুন।', 'The PNG could not be created or downloaded. Please try again.')}</p>}
        {pngParts?.company === item.id && pngParts.context === exportContext && <div className={css.exportParts} role="status"><p>{t(`তালিকাটি বড় হওয়ায় ${number(pngParts.files.length)}টি PNG অংশ তৈরি হয়েছে। সব স্টাফ অন্তর্ভুক্ত আছেন—প্রতিটি অংশ ডাউনলোড করুন।`, `This long list has ${pngParts.files.length} PNG parts. All staff are included—download each part.`)}</p><div>{pngParts.files.map(file => <button type="button" key={file.filename} onClick={() => {void savePngPart(item, file);}}><Download size={13} aria-hidden="true"/>PNG {number(file.page)} / {number(file.pages)}</button>)}</div></div>}
        {!item.staff.length ? <p className={css.empty}>{t('এই কোম্পানিতে বর্তমানে LEAD ON থাকা কোনো স্টাফ নেই।', 'No staff in this company currently have Lead ON.')}</p> : <>
          <div className={css.tableWrap}><table>
            <caption className={css.srOnly}>{item.name} · {date} · {rangeLabel()}</caption>
            <thead><tr><th scope="col">{t('স্টাফ', 'Staff')}</th><th scope="col">{t('চ্যাট বরাদ্দ', 'Chat assignments')}</th><th scope="col">{t('স্টাফের উত্তর', 'Staff replies')}</th><th scope="col">{t('উত্তর বাকি', 'Awaiting staff reply')}</th></tr></thead>
            <tbody>{item.staff.map(staff => {const row = valueFor(staff); return <tr key={staff.key}>
              <th scope="row"><span className={css.staffIdentity}><span className={css.avatar}>{unresolvedReplySender(staff) ? '?' : staff.name.slice(0, 1)}</span><span>{staffName(staff)}{staffHint(staff) && <small>{staffHint(staff)}</small>}</span></span></th>
              <td><strong className={css.primaryCount}>{amount(item, row, 'chatAssignments')}</strong></td>
              <td>{amount(item, row, 'staffReplies')}</td>
              <td>{amount(item, row, 'unansweredChats')}</td>
            </tr>;})}</tbody>
          </table></div>
          <div className={css.mobileStaff}>{item.staff.map(staff => {const row = valueFor(staff); return <article key={staff.key}>
            <div className={css.staffIdentity}><span className={css.avatar}>{unresolvedReplySender(staff) ? '?' : staff.name.slice(0, 1)}</span><div><h4>{staffName(staff)}</h4>{staffHint(staff) && <small>{staffHint(staff)}</small>}</div></div>
            <dl className={css.mainCounts}>
              <div><dt>{t('চ্যাট বরাদ্দ', 'Chat assignments')}</dt><dd className={css.primaryCount}>{amount(item, row, 'chatAssignments')}</dd></div>
              <div><dt>{t('স্টাফের উত্তর', 'Staff replies')}</dt><dd>{amount(item, row, 'staffReplies')}</dd></div>
              <div><dt>{t('উত্তর বাকি', 'Awaiting staff reply')}</dt><dd>{amount(item, row, 'unansweredChats')}</dd></div>
            </dl>
          </article>;})}</div>
        </>}
        {item.coverage.notes.length > 0 && <details className={css.coverage}><summary><AlertCircle size={14} aria-hidden="true"/>{t('হিসাব ও তথ্যের সীমা', 'Counting rules and data coverage')}</summary>{item.coverageFrom && <p>{t('পূর্ণ ইতিহাস সংরক্ষণ শুরু', 'Complete recording started')}: {new Intl.DateTimeFormat(language === 'bn' ? 'bn-BD' : 'en-GB', {timeZone:'Asia/Dhaka', day:'2-digit', month:'short', year:'numeric', hour:'2-digit', minute:'2-digit'}).format(new Date(item.coverageFrom))}</p>}<ul>{item.coverage.notes.map((note, index) => <li key={index}>{noteText(note)}</li>)}</ul></details>}
      </section>)}
      <aside className={css.explanation}><strong>{t('সংখ্যাগুলো পড়বেন যেভাবে', 'How to read these figures')}</strong><p>{t('একটি চ্যাটের দায়িত্ব কাউকে দেওয়া হলে একটি চ্যাট বরাদ্দ গণনা হয়; একই চ্যাট আবার বরাদ্দ হলেও নতুন বরাদ্দ হিসেবে ধরা হয়। স্টাফ নিজে যে উত্তর পাঠিয়েছেন, সেটিই তাঁর হিসাবে থাকে; গ্রাহক ও AI-এর মেসেজ বাদ।', 'Assigning responsibility for a chat counts as one chat assignment; reassigning it counts as another assignment. Human staff replies count for the actual sender; customer and AI messages are excluded.')}</p><p>{t('উত্তর বাকি হলো ওই দিনে বরাদ্দ হওয়া এমন চ্যাট, যা দিনের শেষে—অথবা চলতি দিনে এখন পর্যন্ত—একই স্টাফের দায়িত্বে আছে এবং বরাদ্দের পর তিনি সফল উত্তর পাঠাননি। এটি চ্যাট বরাদ্দ থেকে উত্তরের সংখ্যা বিয়োগ করে করা হিসাব নয়।', 'Awaiting staff reply counts chats assigned in the selected day that are still assigned to that staff member at the day’s end—or now for the current day—and have no successful reply from them since assignment. It is not chat assignments minus reply count.')}</p><span>{t('০ = নথিভুক্ত সংখ্যা শূন্য · — = নির্ভরযোগ্য তথ্য পাওয়া যায়নি', '0 = a recorded zero · — = reliable data is unavailable')}</span></aside>
    </>}
  </section>;
}
