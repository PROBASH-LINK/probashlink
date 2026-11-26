'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowDownToLine, ArrowUpRight, BarChart3, CalendarDays, CheckCircle2, Clock3, RefreshCw, Send, Users } from 'lucide-react';
import toast from 'react-hot-toast';
import { Toaster } from '@/components/theme/ThemedToaster';
import { VISIBLE_REPORT_COUNTRIES } from '@/lib/finance/country-scope';
import { createReportScopeGate } from '@/lib/reports/country-report';
import { leadReportDates, leadReportHref, leadReportSearch, type LeadPerformanceReport as Report, type LeadReportFilters, type LeadReportMetric, type LeadReportPeriod, type LeadReportStaff } from '@/lib/reports/lead-performance';
import { createClient as createAuthClient } from '@/utils/supabase/client';
import { sendOfficialNotification } from '@/lib/operations/notification-client';
import {usePaymentLanguage} from '@/components/medical-payments/usePaymentLanguage';
import {useTheme} from '@/components/theme/ThemeProvider';
import masterTheme from '@/components/master-dashboard/master-control-center.module.css';
import {reportCountry,reportErrorText,reportText,reportValue,type ReportLanguage} from './report-i18n';
import css from './LeadPerformanceReport.module.css';

type Snapshot = { scope: string; data: Report };
type Flight = { scope: string; controller: AbortController | null; failed: boolean; nextAutoAt: number };

/** A scope change invalidates pending reads and PNG captures before effect cleanup. */
export function useLeadPerformance(filters: LeadReportFilters, hourly = false, onAutoRefresh?: () => void) {
  const autoRefreshMs = hourly ? 60 * 60 * 1000 : 15000;
  const query = leadReportSearch(filters).toString();
  const [auth, setAuth] = useState<{ revision: number; signedIn: boolean } | null>(null);
  const [authAttempt, setAuthAttempt] = useState(0);
  const identity = useRef<string | null | undefined>(undefined);
  const scope = `${auth?.revision ?? 'pending'}|${query}`;
  const fixedSnapshot = Boolean(filters.asOf);
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const gate = useRef(createReportScopeGate());
  const exportBusy = useRef(false);
  const flight = useRef<Flight>({ scope: '', controller: null, failed: false, nextAutoAt: 0 });
  useLayoutEffect(()=>{gate.current.setScope(scope);},[scope]);
  useEffect(() => {
    let active = true, unsubscribe: (() => void) | undefined;
    const scopeGate = gate.current;
    // Auth events revoke local display/capture bindings; the API grants access.
    void createAuthClient().then(client => {
      if (!active) return;
      const { data: { subscription } } = client.auth.onAuthStateChange((event, session) => {
        if (!active) return;
        const next = session?.user.id?.toLowerCase() || null;
        if (next === identity.current && event !== 'INITIAL_SESSION' && event !== 'USER_UPDATED' && event !== 'TOKEN_REFRESHED') return;
        identity.current = next;
        scopeGate.invalidate(); flight.current.controller?.abort(); exportBusy.current = false; setSnapshot(null);
        setLoading(Boolean(next)); setError(next ? null : 'সেশন শেষ হয়েছে। আবার সাইন ইন করুন।');
        setAuth(previous => ({ revision: (previous?.revision ?? 0) + 1, signedIn: Boolean(next) }));
      });
      unsubscribe = () => subscription.unsubscribe();
    }).catch(() => {
      if (!active) return;
      scopeGate.invalidate(); flight.current.controller?.abort(); exportBusy.current = false; setSnapshot(null); setLoading(false);
      setError('সেশন যাচাই করা যায়নি। আবার চেষ্টা করুন।');
      setAuth(previous => ({ revision: (previous?.revision ?? 0) + 1, signedIn: false }));
    });
    return () => { active = false; unsubscribe?.(); };
  }, [authAttempt]);
  const refresh = useCallback(async () => {
    if (!auth?.signedIn) return;
    if (exportBusy.current || (flight.current.scope === scope && flight.current.controller)) return;
    flight.current.controller?.abort();
    const controller = new AbortController();
    const current: Flight = { scope, controller, failed: false, nextAutoAt: Infinity };
    flight.current = current;
    const token = gate.current.begin(scope);
    setLoading(true); setError(null); setSnapshot(null);
    let timedOut = false;
    const timeout = setTimeout(() => { timedOut = true; controller.abort(); }, 60000);
    const cancelled = new Promise<never>((_, reject) => controller.signal.addEventListener('abort', () => reject(Error(timedOut ? 'রিপোর্ট আসতে বেশি সময় লাগছে। আবার চেষ্টা করুন।' : 'REPORT_CANCELLED')), { once: true }));
    try {
      const request = async () => {
        const response = await fetch(`/api/lead-center/report?${query}`, { cache: 'no-store', credentials: 'same-origin', signal: controller.signal });
        if (!response.ok) throw Error(response.status === 401 ? 'সেশন শেষ হয়েছে। আবার সাইন ইন করুন।' : response.status === 403 ? 'এই রিপোর্ট দেখার অনুমতি নেই।' : response.status === 400 ? 'সঠিক তারিখ ও ফিল্টার নির্বাচন করুন। সর্বোচ্চ ৩৬৭ দিনের রিপোর্ট দেখা যাবে।' : 'সম্পূর্ণ রিপোর্ট পাওয়া যায়নি। আবার চেষ্টা করুন।');
        const data: Report = await response.json();
        if (data?.complete !== true || !data.window?.asOf || !data.cohort || !Array.isArray(data.staff) || !Array.isArray(data.sources)) throw Error('অসম্পূর্ণ রিপোর্ট পাওয়া গেছে। আবার চেষ্টা করুন।');
        return data;
      };
      const data = await Promise.race([request(), cancelled]);
      if (!gate.current.accepts(token)) return;
      gate.current.complete(token); setSnapshot({ scope, data });
    } catch (failure) {
      if (!gate.current.accepts(token)) return;
      current.failed = true; setSnapshot(null);
      setError(failure instanceof Error ? failure.message : 'রিপোর্ট পাওয়া যায়নি। আবার চেষ্টা করুন।');
    } finally {
      clearTimeout(timeout);
      if (flight.current === current) { current.controller = null; current.nextAutoAt = Date.now() + autoRefreshMs; }
      if (gate.current.accepts(token)) setLoading(false);
    }
  }, [scope, query, auth, autoRefreshMs]);
  useEffect(() => {
    const scopeGate = gate.current;
    const first = setTimeout(() => void refresh(), 0);
    if (hourly) {
      let active = true;
      let timer: ReturnType<typeof setTimeout>;
      const schedule = () => {
        clearTimeout(timer);
        const remaining = flight.current.nextAutoAt - Date.now();
        timer = setTimeout(() => void tick(), Number.isFinite(remaining) && remaining > 0 ? remaining : autoRefreshMs);
      };
      const tick = async () => {
        clearTimeout(timer);
        if (!active) return;
        if (!fixedSnapshot && !flight.current.failed && !flight.current.controller && !exportBusy.current &&
            Date.now() >= flight.current.nextAutoAt && document.visibilityState !== 'hidden') {
          onAutoRefresh?.();
          await refresh();
        }
        if (active) schedule();
      };
      const resume = () => {
        if (document.visibilityState !== 'hidden' && Date.now() >= flight.current.nextAutoAt) void tick();
      };
      if (!fixedSnapshot) {
        schedule();
        document.addEventListener('visibilitychange', resume);
      }
      return () => {
        active = false; clearTimeout(first); clearTimeout(timer);
        document.removeEventListener('visibilitychange', resume);
        flight.current.controller?.abort(); scopeGate.invalidate();
      };
    }
    const timer = setInterval(() => {
      if (!fixedSnapshot && !flight.current.failed && Date.now() >= flight.current.nextAutoAt && document.visibilityState !== 'hidden') void refresh();
    }, 15000);
    return () => { clearTimeout(first); clearInterval(timer); flight.current.controller?.abort(); scopeGate.invalidate(); };
  }, [refresh, fixedSnapshot, hourly, autoRefreshMs, onAutoRefresh]);
  const data = snapshot?.scope === scope && !loading && !error ? snapshot.data : null;
  const retry = () => { if (!auth?.signedIn) setAuthAttempt(attempt => attempt + 1); else void refresh(); };
  const beginExport = () => {
    if (exportBusy.current) return null;
    const token = gate.current.capture();
    if (!gate.current.canExport(token)) return null;
    exportBusy.current = true;
    return token;
  };
  const canExport = (token: ReturnType<ReturnType<typeof createReportScopeGate>['capture']>) => gate.current.canExport(token);
  const finishExport = () => { exportBusy.current = false; };
  return { data, loading, error, refresh, retry, beginExport, canExport, finishExport };
}

type SortKey = 'uniqueContacted' | 'attempts' | 'connectedCalls' | 'leads' | 'currentOwned' | 'assigned' | 'accepted' | 'followupsOverdue' | 'medianResponseMinutes';
export function sortPerformanceStaff(rows: LeadReportStaff[], sort: SortKey) {
  return [...rows].sort((a, b) => {
    const difference = sort === 'medianResponseMinutes' ? (a[sort] ?? Infinity) - (b[sort] ?? Infinity) : b[sort] - a[sort];
    return (Number.isNaN(difference) ? 0 : difference) || a.name.localeCompare(b.name, 'en') || a.key.localeCompare(b.key, 'en');
  });
}
const historicalStaffLabel = 'পুরোনো পরিচয়ের সংরক্ষিত রিপোর্ট';
export function isHistoricalStaffKey(key: string | null | undefined) {
  return Boolean(key?.startsWith('legacy:'));
}
export function reportStaffLabel(key: string | null, options: Report['filters']['staffOptions'] = [], language?:ReportLanguage) {
  if (isHistoricalStaffKey(key)) return language?reportText(historicalStaffLabel,language):historicalStaffLabel;
  const known=options.find(option => option.value === key)?.label;
  if(known)return known;
  const fallback=key ? 'নির্বাচিত স্টাফ' : 'All staff';
  return language?reportText(fallback,language):fallback;
}
/** Keep every row and column; shrink raster density for large, complete snapshots. */
export function reportImageSize(node: HTMLElement) {
  const tableWidth = Math.max(0, ...Array.from(node.querySelectorAll('table')).map(table => table.scrollWidth));
  const width = Math.max(1280, node.scrollWidth, node.clientWidth, tableWidth + 128);
  const height = Math.max(node.scrollHeight, node.clientHeight);
  const pixelRatio = Math.min(2, 14000 / width, 14000 / height, Math.sqrt(40000000 / (width * height)));
  return { width, height, pixelRatio };
}

/** Reflow before html-to-image freezes each descendant's computed width. */
export function prepareDailyReportCapture(node: HTMLElement) {
  const parent = node.parentElement;
  if (!parent) throw Error('রিপোর্টের ছবি তৈরি করা যায়নি।');
  const width = reportImageSize(node).width;
  const host = document.createElement('div');
  const clone = node.cloneNode(true) as HTMLElement;
  host.setAttribute('aria-hidden', 'true');
  host.inert = true;
  Object.assign(host.style, { position: 'fixed', left: `${-width - 10000}px`, top: '0', width: `${width}px`, height: 'auto', overflow: 'visible', pointerEvents: 'none' });
  Object.assign(clone.style, { position: 'static', margin: '0', boxSizing: 'border-box', width: `${width}px`, minWidth: `${width}px`, maxWidth: 'none', height: 'auto', maxHeight: 'none', overflow: 'visible' });
  // The mounted copy inherits the same theme, but must not duplicate live IDs.
  clone.removeAttribute('id');
  clone.querySelectorAll('[id]').forEach(element => element.removeAttribute('id'));
  clone.querySelectorAll<HTMLElement>(`.${css.tableWrap}`).forEach(wrapper => {
    Object.assign(wrapper.style, { boxSizing: 'border-box', width: '100%', maxWidth: 'none', maxHeight: 'none', overflow: 'visible' });
    wrapper.scrollLeft = 0;
    wrapper.scrollTop = 0;
  });
  const tables = node.querySelectorAll('table');
  clone.querySelectorAll('table').forEach((table, index) => {
    Object.assign(table.style, { width: '100%', minWidth: `${tables[index]?.scrollWidth || 0}px`, maxWidth: 'none', tableLayout: 'auto' });
  });
  host.appendChild(clone);
  try {
    parent.appendChild(host);
    // Reading the mounted geometry forces the wider table and wrapper layout.
    const captureWidth = Math.max(width, clone.scrollWidth, clone.clientWidth);
    clone.style.width = `${captureWidth}px`;
    const height = Math.max(clone.scrollHeight, clone.clientHeight);
    const pixelRatio = Math.min(2, 14000 / captureWidth, 14000 / height, Math.sqrt(40000000 / (captureWidth * height)));
    return { node: clone, size: { width: captureWidth, height, pixelRatio }, cleanup: () => host.remove() };
  } catch (error) {
    host.remove();
    throw error;
  }
}

function Metric({ label, value, detail, href, tone }: { label: string; value: ReactNode; detail?: string; href?: string; tone?: 'green' | 'amber' }) {
  return <div className={`${css.metric} ${tone ? css[tone] : ''}`}><span>{label}</span>{href ? <a href={href} className={css.metricValue}>{value}<ArrowUpRight size={17} aria-hidden /></a> : <strong className={css.metricValue}>{value}</strong>}{detail && <small>{detail}</small>}</div>;
}

export default function LeadPerformanceReport({ initialCountry = null, initialFilters, onCountryChange, allowNotify = false, presentation='legacy', renderOverview }: { initialCountry?: string | null; initialFilters?: LeadReportFilters; onCountryChange?: (country: string) => void; allowNotify?: boolean; presentation?:'legacy'|'daily'; renderOverview?:(filters:LeadReportFilters,refreshRevision:number)=>ReactNode }) {
  const {language,setLanguage}=usePaymentLanguage();
  const {theme}=useTheme();
  const daily=presentation==='daily';
  const t=(bn:string,en:string)=>daily&&language==='en'?en:bn;
  const copy=(value:string)=>daily?reportText(value,language):value;
  const countryLabel=(value:string)=>daily?reportCountry(value,language):value;
  const valueLabel=(value:string)=>daily?reportValue(value,language):value.replaceAll('_',' ');
  const locale=daily&&language==='bn'?'bn-BD':'en-GB';
  const number=(value:number)=>value.toLocaleString(locale);
  const duration=(value:number|null)=>value===null?'—':value<60?`${number(Math.round(value))} ${t('মিনিট','min')}`:`${number(Math.round(value/60*10)/10)} ${t('ঘণ্টা','hr')}`;
  const timestamp=(value:string)=>new Intl.DateTimeFormat(locale,{timeZone:'Asia/Dhaka',dateStyle:'medium',timeStyle:'short'}).format(new Date(value));
  const day=(value:string)=>Number.isFinite(Date.parse(value))?new Intl.DateTimeFormat(locale,{timeZone:'Asia/Dhaka',dateStyle:'medium'}).format(new Date(`${value}T00:00:00Z`)):value;
  const currentLanguage=useRef(language);
  useEffect(()=>{currentLanguage.current=language;},[language]);
  const [filters, setFilters] = useState<LeadReportFilters>(() => initialFilters || ({ ...leadReportDates('today'), country: initialCountry, staff: null, source: null }));
  const [draft, setDraft] = useState(filters);
  const [period, setPeriod] = useState<LeadReportPeriod>(initialFilters ? 'custom' : 'today');
  const [sort, setSort] = useState<SortKey>('uniqueContacted');
  const [exporting, setExporting] = useState<'download' | 'notify' | null>(null);
  const [overviewRevision,setOverviewRevision]=useState(0);
  const refreshOverview = useCallback(() => setOverviewRevision(revision => revision + 1), []);
  useEffect(()=>{
    if(!daily||period==='custom'||filters.asOf||exporting)return;
    const roll=()=>{
      if(document.visibilityState==='hidden')return;
      const dates=leadReportDates(period);
      setFilters(previous=>previous.from===dates.from&&previous.to===dates.to?previous:{...previous,...dates});
      setDraft(previous=>previous.from===dates.from&&previous.to===dates.to?previous:{...previous,...dates});
    };
    const timer=setInterval(roll,60000);
    document.addEventListener('visibilitychange',roll);
    const first=setTimeout(roll,0);
    return()=>{clearTimeout(first);clearInterval(timer);document.removeEventListener('visibilitychange',roll);};
  },[daily,period,filters.asOf,exporting]);
  const report = useLeadPerformance(filters, daily, refreshOverview);
  const body = useRef<HTMLDivElement>(null);
  const draftScope = leadReportSearch(draft).toString();
  const currentDraft = useRef(draftScope); useLayoutEffect(()=>{currentDraft.current=draftScope;},[draftScope]);
  const dirty = draftScope !== leadReportSearch(filters).toString();
  const data = dirty ? null : report.data;
  const options = report.data?.filters;
  // Presentation only: complete report data and historical attribution remain intact.
  const visibleStaff = data?.staff.filter(row => row.identityState !== 'legacy') ?? [];
  const hiddenStaffCount = (data?.staff.length ?? 0) - visibleStaff.length;
  const sourceMaximum=Math.max(1,...(data?.sources.map(source=>source.leads)??[]));
  const visibleStaffOptions = options?.staffOptions.filter(option => !isHistoricalStaffKey(option.value)) ?? [];
  const frozen: LeadReportFilters | null = data ? { from: data.window.from, to: data.window.to, country: data.scope.country, staff: data.scope.staff, source: data.scope.source, asOf: data.window.asOf } : null;
  const href = (metric: LeadReportMetric, overrides: Partial<LeadReportFilters> = {}, status?: string) => leadReportHref({ ...frozen!, ...overrides }, metric, { status });
  const count = (value: number, metric: LeadReportMetric, overrides: Partial<LeadReportFilters> = {}, status?: string) => <a className={css.count} href={href(metric, overrides, status)}>{number(value)}</a>;
  const choose = (key: 'country' | 'staff' | 'source', value: string) => {
    const next = { ...draft, asOf: undefined, [key]: value || null }; setDraft(next); setFilters(next);
    if (key === 'country' && value) onCountryChange?.(value);
  };
  const choosePeriod = (value: LeadReportPeriod) => {
    setPeriod(value);
    if (value !== 'custom') { const next = { ...draft, asOf: undefined, ...leadReportDates(value) }; setDraft(next); setFilters(next); }
  };
  const refreshCurrent = () => {
    setOverviewRevision(revision=>revision+1);
    if(daily&&period!=='custom'){
      const dates=leadReportDates(period);
      if(filters.from!==dates.from||filters.to!==dates.to){const next={...filters,...dates,asOf:undefined};setFilters(next);setDraft(next);return;}
    }
    if (filters.asOf) { const next = { ...filters, asOf: undefined }; setFilters(next); setDraft(next); }
    else report.retry();
  };
  const exportReport = async (kind: 'download' | 'notify') => {
    const node = body.current;
    if (!data || !node || dirty) return;
    const token = report.beginExport();
    if (!token) return;
    const capturedScope = draftScope;
    let capture: ReturnType<typeof prepareDailyReportCapture> | undefined;
    setExporting(kind);
    try {
      const {toPng}=await import('html-to-image');
      if (!report.canExport(token) || currentDraft.current !== capturedScope || (daily&&currentLanguage.current!==language)) throw Error('রিপোর্টের ফিল্টার বা সেশন বদলেছে। নতুন রিপোর্ট থেকে আবার ডাউনলোড করুন।');
      await document.fonts?.ready;
      if (!report.canExport(token) || currentDraft.current !== capturedScope || (daily&&currentLanguage.current!==language)) throw Error('রিপোর্টের ফিল্টার বা সেশন বদলেছে। নতুন রিপোর্ট থেকে আবার ডাউনলোড করুন।');
      if (daily) capture = prepareDailyReportCapture(node);
      const captureNode = capture?.node || node;
      const size = capture?.size || reportImageSize(node);
      const image = await toPng(captureNode, { ...size, cacheBust: true, backgroundColor: daily?getComputedStyle(captureNode).backgroundColor:'#f5f8fc', style: { width: `${size.width}px`, maxWidth: 'none', height: 'auto', overflow: 'visible' }, filter: element => !(element.nodeType === 1 && (element as Element).hasAttribute('data-no-export')) });
      if (!report.canExport(token) || currentDraft.current !== capturedScope || (daily&&currentLanguage.current!==language)) throw Error('রিপোর্টের ফিল্টার বা সেশন বদলেছে। নতুন রিপোর্ট থেকে আবার ডাউনলোড করুন।');
      if (kind === 'notify') {
        const staff = reportStaffLabel(data.scope.staff, data.filters.staffOptions,daily?language:undefined);
        const caption=daily?`AL ISLAH • ${t('লিডের কাজের রিপোর্ট','Lead performance')}\n${day(data.window.from)} — ${day(data.window.to)} (${t('ঢাকা','Dhaka')})\n${countryLabel(data.scope.country || 'All countries')} | ${staff} | ${data.scope.source?valueLabel(data.scope.source):copy('All sources')}\n${t('লিড','Leads')}: ${number(data.cohort.leads)} | ${t('কল প্রচেষ্টা','Attempts')}: ${number(data.activity.attempts)} | ${t('স্বতন্ত্র যোগাযোগ','Unique contacted')}: ${number(data.activity.uniqueContacted)}\n${t('হিসাবের সময়','Snapshot')}: ${timestamp(data.window.asOf)} (${t('ঢাকা','Dhaka')})`:`AL ISLAH • Lead performance\n${data.window.from} — ${data.window.to} (Dhaka)\n${data.scope.country || 'All countries'} | ${staff} | ${data.scope.source || 'All sources'}\nLeads: ${data.cohort.leads} | Attempts: ${data.activity.attempts} | Unique contacted: ${data.activity.uniqueContacted}\nSnapshot: ${timestamp(data.window.asOf)} (Dhaka)`;
        await sendOfficialNotification(new URLSearchParams({ image, caption }), 'report');
        toast.success(copy('রিপোর্ট notification queue-তে যোগ হয়েছে।'));
      } else {
        const link = document.createElement('a'); link.download = `AL_ISLAH_Lead_Report_${data.scope.country || 'All'}_${data.window.from}_${data.window.to}.png`; link.href = image; link.click();
      }
    } catch (error) { const message=error instanceof Error ? error.message : 'রিপোর্টের ছবি তৈরি করা যায়নি।';toast.error(daily?reportErrorText(message,currentLanguage.current):message); }
    finally { capture?.cleanup(); report.finishExport(); setExporting(null); }
  };
  const staffLabel = reportStaffLabel(draft.staff, options?.staffOptions,daily?language:undefined);
  // Owner decision (26 Nov 2026): only approved destinations are offered. An active filter outside
  // that list (a ?country= link or a saved selection) stays shown as itself so the select is truthful.
  const unlistedCountry = draft.country && !(VISIBLE_REPORT_COUNTRIES as readonly string[]).includes(draft.country) ? draft.country : null;
  return <div className={`${daily?`${masterTheme.shell} ${css.daily} `:''}${css.root}`} data-theme={daily?theme:undefined} lang={daily?language:undefined}>
    <Toaster />
    <header className={css.heading}><div><span className={css.eyebrow}>{daily?t('AL ISLAH · মাস্টার রিপোর্ট','AL ISLAH · MASTER REPORTS'):copy("AL ISLAH · LEAD CENTER")}</span><h1>{daily?t('দৈনিক রিপোর্ট','Daily report'):copy("Lead performance report")}</h1><p>{daily?t('বিভাগ অনুযায়ী নির্বাচিত সময়ের কাজ ও বর্তমান অবস্থা দেখুন।','Review selected-period work and current status by department.'):copy("লিডের অবস্থা, যোগাযোগ ও স্টাফের কাজ—একই হিসাবের ভিত্তিতে।")}</p>{daily&&<span className={css.periodBadge}><CalendarDays size={14}/>{day(filters.from)} — {day(filters.to)} · {t('বাংলাদেশ সময়','Bangladesh time')}</span>}</div><div className={css.actions}>
      {daily&&<div className={css.languages} role="group" aria-label={t('রিপোর্টের ভাষা','Report language')}><button type="button" aria-pressed={language==='bn'} disabled={!!exporting} onClick={()=>setLanguage('bn')}>বাংলা</button><button type="button" aria-pressed={language==='en'} disabled={!!exporting} onClick={()=>setLanguage('en')}>EN</button></div>}
      <button type="button" onClick={refreshCurrent} disabled={report.loading || !!exporting || dirty}><RefreshCw size={16} />{copy("Refresh")}</button>
      <button type="button" className={css.primary} onClick={() => exportReport('download')} disabled={!data || !!exporting}><ArrowDownToLine size={16} />{exporting === 'download' ? copy('Preparing PNG…') : daily?t('লিড রিপোর্টের ছবি','Lead report PNG'):copy('Download PNG')}</button>
      {allowNotify && data?.scope.role === 'Admin' && <button type="button" onClick={() => exportReport('notify')} disabled={!data || !!exporting}><Send size={16} />{copy(exporting === 'notify' ? 'Preparing…' : 'Notify Admin')}</button>}
    </div></header>
    <form className={css.filters} onSubmit={event => { event.preventDefault(); const next = { ...draft, asOf: undefined }; setDraft(next); setFilters(next); }}>
      <div className={css.presets} role="group" aria-label={copy("Report period")}>{([['today', 'আজ'], ['yesterday','গতকাল'], ['week', 'শেষ ৭ দিন'], ['month', 'শেষ ৩০ দিন'], ['custom', 'নিজস্ব সময়']] as const).filter(([value])=>daily||value!=='yesterday').map(([value, label]) => <button key={value} type="button" aria-pressed={period === value} className={period === value ? css.active : ''} onClick={() => choosePeriod(value)} disabled={!!exporting}>{copy(label)}</button>)}<span>{copy("Asia/Dhaka")}</span></div>
      <div className={css.filterGrid}>
        <label>{copy("শুরুর তারিখ")}<input aria-label={copy("Start date")} type="date" required value={draft.from} disabled={!!exporting} onChange={event => { setPeriod('custom'); setDraft({ ...draft, from: event.target.value }); }} /></label>
        <label>{copy("শেষ তারিখ")}<input aria-label={copy("End date")} type="date" required min={draft.from} value={draft.to} disabled={!!exporting} onChange={event => { setPeriod('custom'); setDraft({ ...draft, to: event.target.value }); }} /></label>
        <label>{copy("দেশ")}<select aria-label={copy("Report country")} value={draft.country || ''} disabled={!!exporting} onChange={event => choose('country', event.target.value)}><option value="">{copy("All countries")}</option>{unlistedCountry && <option value={unlistedCountry}>{countryLabel(unlistedCountry)}</option>}{VISIBLE_REPORT_COUNTRIES.map(country => <option key={country} value={country}>{countryLabel(country)}</option>)}</select></label>
        <label>{copy("স্টাফ")}<select aria-label={copy("Report staff")} value={draft.staff || ''} disabled={!!exporting} onChange={event => choose('staff', event.target.value)}><option value="">{copy("All authorized staff")}</option>{draft.staff && isHistoricalStaffKey(draft.staff) && <option value={draft.staff} disabled>{copy(historicalStaffLabel)}</option>}{draft.staff && !isHistoricalStaffKey(draft.staff) && !visibleStaffOptions.some(option => option.value === draft.staff) && <option value={draft.staff}>{staffLabel}</option>}{visibleStaffOptions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
        <label>{copy("উৎস")}<select aria-label={copy("Report source")} value={draft.source || ''} disabled={!!exporting} onChange={event => choose('source', event.target.value)}><option value="">{copy("All sources")}</option>{draft.source && !options?.sourceOptions.includes(draft.source) && <option value={draft.source}>{valueLabel(draft.source)}</option>}{options?.sourceOptions.map(source => <option key={source} value={source}>{valueLabel(source)}</option>)}</select></label>
        <button type="submit" className={css.primary} disabled={!!exporting || !dirty}>{copy("Show report")}</button>
      </div>
      {isHistoricalStaffKey(draft.staff) && <div className={css.notice} role="status"><p>{copy("এই পুরোনো লিংকের নির্দিষ্ট হিসাব দেখানো হচ্ছে। পরিচয়ের নাম লুকানো আছে; ফিল্টার নিজে থেকে বদলানো হয়নি।")}</p><button type="button" onClick={() => choose('staff', '')} disabled={!!exporting}>{copy("স্টাফ ফিল্টার মুছুন")}</button></div>}
    </form>
    {dirty && <p className={css.notice} role="status">{copy("তারিখ পরিবর্তন হয়েছে। নতুন হিসাব দেখতে Show report চাপুন।")}</p>}
    {!dirty && report.error && <div className={css.error} role="alert"><strong>{daily?reportErrorText(report.error,language):report.error}</strong><p>{copy("অসম্পূর্ণ বা আগের হিসাব দেখানো ও export বন্ধ আছে।")}</p><button type="button" onClick={report.retry}>{copy("আবার চেষ্টা করুন")}</button></div>}
    {!dirty && report.loading && <div className={css.loading} role="status"><RefreshCw className={css.spinning} size={23} /><strong>{copy("সম্পূর্ণ রিপোর্ট তৈরি হচ্ছে…")}</strong><span>{copy("সব মিলিয়ে হিসাব নিশ্চিত হওয়ার পর ফলাফল দেখানো হবে।")}</span></div>}
    {!dirty&&renderOverview?.(filters,overviewRevision)}
    {data && <div className={css.reportBody} ref={body}>
      <div className={css.snapshotHeader}><div><span className={css.eyebrow}>{copy("PROBASHLINK · AL ISLAH")}</span><h2>{daily?t('লিড ও স্টাফের কাজ','Leads and staff activity'):`${day(data.window.from)} — ${day(data.window.to)}`}</h2>{daily&&<p>{day(data.window.from)} — {day(data.window.to)}</p>}<p>{countryLabel(data.scope.country || 'All countries')} · {reportStaffLabel(data.scope.staff, data.filters.staffOptions,daily?language:undefined)} · {data.scope.source?valueLabel(data.scope.source):copy('All sources')}</p></div><div><span className={css.complete}><CheckCircle2 size={14} />{copy("সম্পূর্ণ রিপোর্ট")}</span><p>{copy("Snapshot:")} {timestamp(data.window.asOf)} {copy("· Dhaka")}</p></div></div>
      {daily&&<section className={css.overview} aria-label={t('লিড বিভাগের সারসংক্ষেপ','Lead department summary')}>
       <Metric label={copy('নতুন লিড')} value={number(data.cohort.leads)} href={href('leads')} detail={t('নতুন লিডের দল','New-lead cohort')}/>
       <Metric label={copy('সফল যোগাযোগ হয়েছে')} value={number(data.cohort.contacted)} href={href('contacted_leads')} detail={t('নতুন লিডের দল','New-lead cohort')} tone="green"/>
       <Metric label={copy('সফল যোগাযোগ বাকি')} value={number(data.cohort.uncontacted)} href={href('uncontacted_leads')} detail={t('নতুন লিডের দল','New-lead cohort')} tone="amber"/>
       <Metric label={copy('কল প্রচেষ্টা')} value={number(data.activity.attempts)} href={href('call_attempts')} detail={t('নির্বাচিত সময়ের কাজ','Selected-period activity')}/>
       <Metric label={copy('সফল কল')} value={number(data.activity.connectedCalls)} href={href('connected_calls')} detail={t('নির্বাচিত সময়ের কাজ','Selected-period activity')}/>
       <Metric label={copy('স্বতন্ত্র সফল যোগাযোগ')} value={number(data.activity.uniqueContacted)} href={href('unique_contacted')} detail={t('নির্বাচিত সময়ের কাজ','Selected-period activity')} tone="green"/>
       <Metric label={copy('অর্পিত দায়িত্ব')} value={number(data.work.assigned)} href={href('assigned')} detail={t('নির্বাচিত সময়ের কাজ','Selected-period activity')}/>
       <Metric label={copy('সময় পেরোনো follow-up')} value={number(data.backlog.followupsOverdue)} href={href('followup_overdue')} detail={t('বর্তমান বাকি কাজ · সময়সীমার বাইরে','Current backlog · not period-limited')} tone="amber"/>
      </section>}
      <section className={css.section} aria-labelledby="lead-status-heading">
        <div className={css.sectionHeading}><div className={css.icon}><BarChart3 size={23} /></div><div><h2 id="lead-status-heading">{copy("Lead status snapshot")}</h2><p>{copy("নির্বাচিত সময়ে তৈরি লিডের বর্তমান অবস্থা ও প্রথম সফল যোগাযোগ।")}</p></div></div>
        <div className={css.metrics}>
          <Metric label={copy("নতুন লিড")} value={number(data.cohort.leads)} href={href('leads')} detail={copy("নির্বাচিত সময়ে তৈরি")} />
          <Metric label={copy("সফল যোগাযোগ হয়েছে")} value={number(data.cohort.contacted)} href={href('contacted_leads')} detail={copy("প্রথম সফল recorded outcome পাওয়া গেছে")} tone="green" />
          <Metric label={copy("সফল যোগাযোগ বাকি")} value={number(data.cohort.uncontacted)} href={href('uncontacted_leads')} detail={copy("সফল outcome এখনও নেই")} tone="amber" />
          <Metric label={copy("প্রথম সাড়ার মধ্যম সময়")} value={duration(data.cohort.medianResponseMinutes)} detail={t(`${number(data.cohort.responseEligible)} লিডের বৈধ সময়; ${number(data.cohort.responseInvalid)}টির সময় যাচাই প্রয়োজন`,`${number(data.cohort.responseEligible)} valid lead timestamps; ${number(data.cohort.responseInvalid)} need review`)} />
        </div>
        <div className={css.statuses}>{data.cohort.statuses.map(status => <a key={status.status} href={href('leads', {}, status.status)}><span>{valueLabel(status.status)}</span><strong>{number(status.count)}</strong>{daily&&<i className={css.statusFill} style={{width:`${Math.min(100,Math.max(0,status.count/Math.max(1,data.cohort.leads)*100))}%`}} aria-hidden="true"/>}</a>)}</div>
        {!data.cohort.leads && <p className={css.empty}>{copy("এই ফিল্টারে নতুন লিড নেই। পুরোনো লিডে যোগাযোগ ও বর্তমান বাকি কাজ নিচে আলাদা দেখা যাবে।")}</p>}
        <p className={css.note}>{copy("এগুলো snapshot-এর বর্তমান status; অতীত দিনের status পুনর্গঠন নয়। সফল যোগাযোগ স্টাফের recorded outcome থেকে গণনা করা হয়; Call Later সফল ধরা হয় না। প্রথম সাড়ার মধ্যম সময় নির্বাচিত সময়ে তৈরি লিডের; স্টাফ অনুযায়ী এটি লিডের বর্তমান owner-এর হিসাবে দেখানো হয়, কলকারী স্টাফের কাজের হিসাব নয়। সাড়ার সময়ের মধ্যে অফিস বন্ধের সময়ও থাকে।")}</p>
        <div className={css.subheading}><h3>{copy("উৎস অনুযায়ী ফলাফল")}</h3><span>{copy("Marketing-source outcomes")}</span></div>
        {daily&&data.sources.length>0&&<div className={css.sourceBars} aria-label={t('উৎস অনুযায়ী নতুন লিড','New leads by source')}>{data.sources.map(row=><a key={row.source} href={href('leads',{source:row.source})}><span>{valueLabel(row.source)}</span><strong>{number(row.leads)}</strong><i aria-hidden="true"><b style={{width:`${Math.min(100,Math.max(0,row.leads/sourceMaximum*100))}%`}}/></i></a>)}</div>}
        <div className={css.tableWrap} tabIndex={0} aria-label={copy("Source outcomes table; scroll horizontally for all columns")}><table><thead><tr><th>{copy("লিডের উৎস")}</th><th>{copy("নতুন লিড")}</th><th>{copy("যোগাযোগ হয়েছে")}</th><th>{copy("Interested")}</th><th>{copy("Visit planned")}</th><th>{copy("কল প্রচেষ্টা*")}</th><th>{copy("সফল কল*")}</th><th>{copy("স্বতন্ত্র যোগাযোগ*")}</th><th>{copy("প্রথম সাড়ার মধ্যম")}</th></tr></thead><tbody>{data.sources.map(row => <tr key={row.source}><th scope="row">{valueLabel(row.source)}</th><td>{count(row.leads, 'leads', { source: row.source })}</td><td>{count(row.contacted, 'contacted_leads', { source: row.source })}</td><td>{count(row.interested, 'leads', { source: row.source }, 'Interested')}</td><td>{count(row.visitPlanned, 'leads', { source: row.source }, 'Will Visit Office')}</td><td>{count(row.attempts, 'call_attempts', { source: row.source })}</td><td>{count(row.connectedCalls, 'connected_calls', { source: row.source })}</td><td>{count(row.uniqueContacted, 'unique_contacted', { source: row.source })}</td><td>{duration(row.medianResponseMinutes)}</td></tr>)}</tbody></table></div>
        {!data.sources.length && <p className={css.empty}>{copy("এই ফিল্টারে উৎসের ফলাফল নেই।")}</p>}
        <p className={css.note}>{copy("* কলের হিসাব নির্বাচিত সময়ে করা কাজ; পুরোনো লিডে করা কলও অন্তর্ভুক্ত। Interested ও Visit planned শুধু ঐ নির্দিষ্ট বর্তমান status।")}</p>
        <div className={css.limitations}><strong>{copy("সংযুক্ত তথ্যের সীমা")}</strong><p>{copy("Sales/Passport conversion এবং campaign/ad-set খরচ বা ROI এখন সংযুক্ত নয় — তাই এগুলো শূন্য হিসেবে দেখানো হয়নি।")} {data.coverage.countryReview > 0 && <span>{t(`দেশের পরিচয় পর্যালোচনায় ${number(data.coverage.countryReview)} লিড; নির্দিষ্ট দেশের হিসাবে সেগুলো অন্তর্ভুক্ত নয়।`,`${number(data.coverage.countryReview)} leads need country review and are excluded from country-specific results.`)}</span>}</p></div>
      </section>
      <section className={css.section} aria-labelledby="staff-performance-heading">
        <div className={css.sectionHeading}><div className={css.icon}><Users size={23} /></div><div><h2 id="staff-performance-heading">{copy("Staff Performance Leaderboard")}</h2><p>{copy("নির্বাচিত সময়ের কাজ ও snapshot-এর বর্তমান দায়িত্ব।")}</p></div></div>
        <div className={css.workMetrics}>
          <Metric label={copy("কল প্রচেষ্টা")} value={number(data.activity.attempts)} href={href('call_attempts')} detail={copy("কলের event সংখ্যা")} />
          <Metric label={copy("সফল কল")} value={number(data.activity.connectedCalls)} href={href('connected_calls')} detail={copy("এক লিডে একাধিক event হতে পারে")} />
          <Metric label={copy("স্বতন্ত্র সফল যোগাযোগ")} value={number(data.activity.uniqueContacted)} href={href('unique_contacted')} detail={copy("এক লিড একবার গণনা")} tone="green" />
          <Metric label={copy("অর্পিত দায়িত্ব")} value={number(data.work.assigned)} href={href('assigned')} detail={copy("সময়ে নথিবদ্ধ assignment")} />
          <Metric label={copy("গৃহীত দায়িত্ব")} value={number(data.work.accepted)} href={href('accepted')} detail={copy("সময়ে নথিবদ্ধ acceptance")} />
          <Metric label={copy("অফিসে আগমন")} value={number(data.work.arrived)} href={href('arrivals')} detail={copy("নথিবদ্ধ visit; বাস্তব উপস্থিতির পূর্ণ যাচাই নয়")} />
        </div>
        <div className={css.backlog} role="region" aria-label={copy('বর্তমানে বাকি কাজ')}><div><Clock3 size={18} /><strong>{copy("বর্তমানে বাকি কাজ")}</strong><span>{copy("এই অংশ নির্বাচিত lead-creation সময়ের মধ্যে সীমিত নয়")}</span></div><div className={css.backlogCounts}><span>{copy("বর্তমান দায়িত্ব")} {count(data.backlog.currentOwned, 'current_owned')}</span><span>{copy("আজকের সক্রিয় follow-up")} {count(data.backlog.followupsToday, 'followup_due')}</span><span>{copy("সময় পেরোনো follow-up")} {count(data.backlog.followupsOverdue, 'followup_overdue')}</span><span>{copy("গ্রহণের সময় পেরিয়েছে")} {count(data.backlog.awaitingAcceptance, 'accept_overdue')}</span><span>{copy("যোগাযোগের সময় পেরিয়েছে")} {count(data.backlog.contactOverdue, 'contact_overdue')}</span></div></div>
        <div className={css.subheading}><div><h3>{copy("স্টাফের তুলনামূলক কাজ")}</h3><p>{copy("ডিফল্ট ক্রম: স্বতন্ত্র সফল যোগাযোগ বেশি আগে; সমান হলে নামের ক্রম।")}</p></div><label data-no-export>{copy("সাজান")} <select aria-label={copy("Sort staff performance")} value={sort} onChange={event => setSort(event.target.value as SortKey)} disabled={!!exporting}>{([['uniqueContacted', 'স্বতন্ত্র সফল যোগাযোগ'], ['attempts', 'কল প্রচেষ্টা'], ['connectedCalls', 'সফল কল'], ['leads', 'নতুন লিড'], ['currentOwned', 'বর্তমান দায়িত্ব'], ['assigned', 'অর্পিত দায়িত্ব'], ['accepted', 'গৃহীত দায়িত্ব'], ['followupsOverdue', 'Overdue follow-up'], ['medianResponseMinutes', 'দ্রুত প্রথম সাড়া']] as const).map(([value, label]) => <option key={value} value={value}>{copy(label)}</option>)}</select></label></div>
        <div className={css.tableWrap} tabIndex={0} aria-label={copy("Staff performance table; scroll horizontally for all columns")}><table><thead><tr><th>#</th><th>{copy("স্টাফ")}</th><th>{copy("নতুন লিড")}</th><th>{copy("কল প্রচেষ্টা")}</th><th>{copy("সফল কল")}</th><th>{copy("স্বতন্ত্র যোগাযোগ")}</th><th>{copy("বর্তমান দায়িত্ব")}</th><th>{copy("অর্পিত")}</th><th>{copy("গৃহীত")}</th><th>{copy("আজ follow-up")}</th><th>{copy("Overdue follow-up")}</th><th>{copy("গ্রহণের সময় পেরিয়েছে")}</th><th>{copy("যোগাযোগের সময় পেরিয়েছে")}</th><th>{copy("প্রথম সাড়ার মধ্যম")}</th></tr></thead><tbody>{sortPerformanceStaff(visibleStaff, sort).map((row, index) => <tr key={row.key}><td className={css.rank}>{number(index + 1)}</td><th scope="row">{row.name}{row.identityState === 'unassigned' && <small className={css.review}>{copy("দায়িত্বহীন")}</small>}</th><td>{count(row.leads, 'leads', { staff: row.key })}</td><td>{count(row.attempts, 'call_attempts', { staff: row.key })}</td><td>{count(row.connectedCalls, 'connected_calls', { staff: row.key })}</td><td className={css.highlight}>{count(row.uniqueContacted, 'unique_contacted', { staff: row.key })}</td><td>{count(row.currentOwned, 'current_owned', { staff: row.key })}</td><td>{count(row.assigned, 'assigned', { staff: row.key })}</td><td>{count(row.accepted, 'accepted', { staff: row.key })}</td><td>{count(row.followupsToday, 'followup_due', { staff: row.key })}</td><td>{count(row.followupsOverdue, 'followup_overdue', { staff: row.key })}</td><td>{count(row.awaitingAcceptance, 'accept_overdue', { staff: row.key })}</td><td>{count(row.contactOverdue, 'contact_overdue', { staff: row.key })}</td><td>{duration(row.medianResponseMinutes)}</td></tr>)}</tbody></table></div>
        {!visibleStaff.length && <p className={css.empty}>{copy(hiddenStaffCount ? 'এখানে দেখানোর মতো বর্তমান স্টাফের সারি নেই। পুরোনো রেকর্ডের হিসাব উপরে ও বিস্তারিত তালিকায় আছে।' : 'এই ফিল্টারে স্টাফের কাজ বা বর্তমান দায়িত্ব নেই।')}</p>}
        <p className={css.note} data-historical-identity-note>{copy("পুরোনো পরিচয়ের নাম স্টাফ তালিকা ও স্টাফ নির্বাচন থেকে লুকানো আছে। মোট হিসাব ও বিস্তারিত তালিকায় তাদের সব রেকর্ড সংরক্ষিত আছে।")}{hiddenStaffCount > 0 && <> {t(`এই রিপোর্টে ${number(hiddenStaffCount)}টি পুরোনো পরিচয়ের নাম লুকানো।`,`${number(hiddenStaffCount)} historical identity names are hidden in this report.`)}</>}</p>
        <p className={css.note}>{copy("কলের কৃতিত্ব recorded caller-এর; নতুন লিড, সেই লিডের প্রথম সাড়ার মধ্যম সময় ও বর্তমান দায়িত্ব বর্তমান owner-এর হিসাবে। একই লিডে একাধিক স্টাফ যোগাযোগ করলে প্রতিটি স্টাফের হিসাবে আসতে পারে, কিন্তু উপরের মোটে একবার। এই ক্রম থেকে লিড বণ্টন বা অনুমতি পরিবর্তন হয় না।")}</p>
        <div className={css.limitations}><strong>{copy("ইতিহাস ও পরিচয়ের coverage")}</strong><p>{t(`নতুন লিডের মধ্যে দায়িত্ব অর্পণের ইতিহাস আছে ${number(data.coverage.trackedLeads)}টির; নেই ${number(data.coverage.untrackedLeads)}টির। ইতিহাস নেই মানেই দায়িত্ব গ্রহণ করেনি নয়। ${number(data.coverage.excludedSystemEvents)}টি SYSTEM/SLA ঘটনা কলের কাজ থেকে বাদ; ${number(data.coverage.unresolvedStaff)}টি পরিচয় পর্যালোচনাযোগ্য। ফলো-আপ শুধু সক্রিয় লিডের; গ্রহণ ও যোগাযোগের সময়-পেরোনো হিসাব ইতিহাসযুক্ত কাজের।`,`${number(data.coverage.trackedLeads)} new leads have assignment history; ${number(data.coverage.untrackedLeads)} do not. Missing history does not mean an assignment was not accepted. ${number(data.coverage.excludedSystemEvents)} SYSTEM/SLA events are excluded from call activity; ${number(data.coverage.unresolvedStaff)} identities need review. Follow-ups cover active lead statuses only; overdue acceptance and contact cover tracked work.`)}</p>{daily&&<p>{t(`নথিভুক্ত ভিজিটের রেকর্ড: ${number(data.coverage.visitRecords)}।`,`Recorded visit records: ${number(data.coverage.visitRecords)}.`)}</p>}</div>
      </section>
      <footer className={css.footer}><strong>{copy("PROBASHLINK")}</strong><span>{t('AL ISLAH · সব সময় Asia/Dhaka · হিসাবের সময়','AL ISLAH · All times Asia/Dhaka · Snapshot')} {timestamp(data.window.asOf)}</span></footer>
    </div>}
  </div>;
}
