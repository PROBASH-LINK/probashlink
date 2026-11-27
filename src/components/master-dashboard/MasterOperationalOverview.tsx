'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { companies, companyLabels, type CompanyId } from '@/lib/companies/catalog';
import type { AgencyOperations, IntegrationSummary, RegistrySummary } from '@/lib/master-dashboard/operational-summary';
import type { OnboardingItem, OnboardingPage, OnboardingDecision } from '@/lib/master-dashboard/local-onboarding';
import styles from './master-operational-overview.module.css';

type Section = 'overview' | 'approvals' | 'health';
type Language = 'bn' | 'en';
type Text = (bn: string, en: string) => string;
type Read<T> = { state: 'loading' | 'unavailable' | 'denied' | 'available'; data?: T };
const endpoint = '/api/master/operations-overview';
const reportedCompanies = Object.keys(companies) as CompanyId[];

function useSource<T>(path: string, revision: number): Read<T> {
  const [result, setResult] = useState<{ path: string; revision: number; value: Read<T> }>();
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      let value: Read<T>;
      try {
        const response = await fetch(path, { credentials: 'same-origin', cache: 'no-store', signal: controller.signal });
        if (response.ok) value = { state: 'available', data: await response.json() as T };
        else value = { state: response.status === 401 || response.status === 403 ? 'denied' : 'unavailable' };
      } catch { value = { state: 'unavailable' }; }
      if (!controller.signal.aborted) setResult({ path, revision, value });
    }
    void load();
    return () => controller.abort();
  }, [path, revision]);
  return result?.path === path && result.revision === revision ? result.value : { state: 'loading' };
}

function stateLabel(state: Read<unknown>['state'], t: Text) {
  if (state === 'loading') return t('লোড হচ্ছে…','Loading…');
  if (state === 'denied') return t('এই উৎসে প্রবেশাধিকার নেই','Source access denied');
  if (state === 'available') return t('রিপোর্ট পাওয়া গেছে','Report available');
  return t('তথ্য পাওয়া যায়নি','Unavailable');
}

function AgencyRow({ agency, section, revision, t }: { agency: CompanyId; section: Section; revision: number; t: Text }) {
  const read = useSource<AgencyOperations>(endpoint + '?source=agency&agency=' + agency, revision);
  const data = read.data;
  const isApproval = section === 'approvals', isHealth = section === 'health';
  const source = data?.source === 'management' ? t('ম্যানেজমেন্ট রিপোর্ট','Management report') :
    data?.source === 'central-company-gateway' ? t('সেন্ট্রাল এজেন্সি রিপোর্ট','Central agency report') : t('এজেন্সির নিজস্ব রিপোর্ট','Agency report');
  const receiptPath = agency === 'alislah' ? '/management/dashboard/money-receipt' :
    '/management/agencies/' + agency + '?module=receipts';
  return <tr>
    <th scope="row">{companyLabels[agency]}{data && <small>{source} · <time dateTime={data.asOf}>{new Date(data.asOf).toLocaleDateString()}</time></small>}</th>
    {!data ? <td colSpan={isHealth ? 1 : isApproval ? 2 : 8}>{stateLabel(read.state,t)}</td>
      : isHealth ? <td>{Object.values(data).some(value => value === null) ? t('আংশিক রিপোর্ট','Partial report') : stateLabel('available',t)}</td>
      : isApproval ? <><td>{data.pendingReceipts ?? t('অজানা','Unknown')}</td><td><Link href={receiptPath}>{t('রসিদের তালিকা','Receipt workspace')}</Link></td></>
      : <>{[data.staff, data.passports, data.medical, data.visas, data.flights, data.overdue, data.pendingReceipts, data.approvedBDT].map((n, i) =>
        <td key={i}>{n ?? t('অজানা','Unknown')}</td>)}</>}
  </tr>;
}

function Registry({ revision, t, health }: { revision: number; t: Text; health: boolean }) {
  const read = useSource<RegistrySummary>(endpoint + '?source=registry', revision);
  const row = read.data;
  if (!row) return <p role="status">{t('কেন্দ্রীয় Supabase এজেন্সি রেজিস্ট্রি','Central Supabase agency registry')} · {stateLabel(read.state,t)}</p>;
  return <>{health && <p>{t('এই অনুরোধে কেন্দ্রীয় Supabase রেজিস্ট্রি থেকে যাচাইকৃত ফল পাওয়া গেছে। প্রতিটি এজেন্সির রিপোর্টের অবস্থা নিচে দেখুন।','The Central Supabase registry returned a verified response for this request. Agency report availability is shown below.')}</p>}<dl className={styles.metrics}>{[
    [t('নিবন্ধিত এজেন্সি','Registered agencies'),row.agencies], [t('সক্রিয় করার সিদ্ধান্ত','Explicitly activated'),row.activeAgencies],
    [t('প্রবেশাধিকার স্থগিত','Agency access suspended'),row.suspendedAgencies],
    [t('অ্যাক্সেস পরিবর্তনের সিদ্ধান্ত নেই','No lifecycle decision'),row.inheritedAgencies],
    [t('সক্রিয় ভূমিকা পাওয়া অ্যাকাউন্ট','Accounts with active roles'),row.assignedUsers],
  ].map(([key,val]) => <div key={key}><dt>{key}</dt><dd>{val}</dd></div>)}</dl></>;
}

function MedicalWorker({ revision, t }: { revision: number; t: Text }) {
  const read = useSource<{ asOf: string; connected: number }>(endpoint + '?source=medical-browser', revision);
  return <section><h3>{t('মেডিকেল ব্রাউজার','Medical browser')}</h3><p>{read.data ?
    <>{t('যাচাইয়ের সময় সংযুক্ত Chrome ডিভাইস','Connected Chrome devices at last check')} · {read.data.connected}
      {' · '}<time dateTime={read.data.asOf}>{new Date(read.data.asOf).toLocaleString()}</time></> : stateLabel(read.state,t)}</p></section>;
}

function Messaging({ revision, t }: { revision: number; t: Text }) {
  const read = useSource<IntegrationSummary>(endpoint + '?source=messaging', revision);
  const data = read.data;
  return <section><h3>{t('Meta চ্যানেল ও অটোমেশন','Meta channels and automation')}</h3>
    {!data ? <p role="status">{stateLabel(read.state,t)}</p> : <>
      <p>{t('সর্বশেষ রিপোর্ট','Report time')} · <time dateTime={data.asOf}>{new Date(data.asOf).toLocaleString()}</time></p>
      {data.companies.map(company => <details key={company.agency}><summary>{companyLabels[company.agency]}</summary>
        {company.channels.length ? <ul>{company.channels.map((c,i) => <li key={i}>{c.channel} · {c.enabled ? t('সক্রিয়','Enabled') : t('বন্ধ','Disabled')} · {c.verified ? t('যাচাইকৃত','Verified') : t('যাচাই বাকি','Unverified')}</li>)}</ul>
          : <p>{t('চ্যানেলের তথ্য নেই।','No channel observations reported.')}</p>}
        <h4>{t('ওয়ার্কার কিউ','Worker queues')}</h4>{company.queues.length ? <ul>{company.queues.map((q,i) => <li key={i}>{q.source} · {q.state} · {q.total}</li>)}</ul>
          : <p>{t('এই রিপোর্টে কিউয়ের তথ্য নেই।','No queue observations in this report.')}</p>}
        <h4>{t('বার্তা প্রক্রিয়াকরণের ফল','Message processing outcomes')}</h4>{company.outcomes.length ? <ul>{company.outcomes.map((o,i) => <li key={i}>{o.state} · {o.total}</li>)}</ul>
          : <p>{t('এই রিপোর্টে ব্যর্থতা বা অনিশ্চিত ফলের রেকর্ড নেই।','No failure or uncertain outcomes reported in this snapshot.')}</p>}
      </details>)}</>}
  </section>;
}

function Onboarding({ revision, t }: { revision: number; t: Text }) {
  const [page, setPage] = useState(0), [refresh, setRefresh] = useState(0);
  const inbox = useSource<OnboardingPage>(endpoint + '/onboarding?page=' + page, revision + refresh);
  const [selected, select] = useState<{ item: OnboardingItem; decision: OnboardingDecision } | null>(null);
  const [evidence, setEvidence] = useState(''), [busy, setBusy] = useState(false), [notice, setNotice] = useState('');
  async function confirm() {
    if (!selected || busy || !evidence.trim()) return;
    setBusy(true);
    const { item, decision } = selected;
    try {
      const response = await fetch(endpoint + '/onboarding', { method: 'POST', credentials: 'same-origin', cache: 'no-store',
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ reference: item.reference, decision, evidence, confirmed: true }) });
      const result = await response.json();
      if (!response.ok || result.reference !== item.reference || result.decision !== decision) {
        setNotice(response.status === 409 ? t('অন্য একটি সিদ্ধান্ত ইতিমধ্যে সংরক্ষিত হয়েছে।','A decision was already recorded.') :
          response.status === 422 ? t('আবেদনের তথ্য ও যাচাইয়ের রেফারেন্স পরীক্ষা করুন।','Check the application details and verification reference.') :
          t('সিদ্ধান্তটি নিশ্চিত করা যায়নি।','Decision could not be confirmed.'));
      } else {
        select(null); setEvidence(''); setPage(0);
        setNotice(t('স্থানীয় আবেদনে পর্যালোচনার সিদ্ধান্ত সংরক্ষিত।','Review decision recorded in the local application inbox.'));
      }
    } catch { setNotice(t('সিদ্ধান্তের ফল পাওয়া যায়নি।','Decision outcome unavailable.')); }
    finally { setBusy(false); setRefresh(value => value + 1); }
  }
  const choose = (item: OnboardingItem, decision: OnboardingDecision) => { select({ item, decision }); setEvidence(''); setNotice(''); };
  return <section><h3>{t('এজেন্সি আবেদন পর্যালোচনা','Agency onboarding review')}</h3>
    <p>{t('স্থানীয় আবেদন ইনবক্স। সিদ্ধান্তটি আবেদনে সংরক্ষিত হয়। এজেন্সি চালুর জন্য আলাদা অনুমোদন প্রয়োজন।','Local intake inbox. The decision applies to the application. Agency activation requires separate authority.')}</p>
    {!inbox.data ? <p role="status">{stateLabel(inbox.state,t)}</p> : <>
      <p>{t('সিদ্ধান্তের অপেক্ষায়','Pending decisions')} · {inbox.data.pending}</p>
      {inbox.data.items.map(item => <div key={item.reference} className={styles.review}>
        <strong>{item.name}</strong><span>{item.reference} · {item.licence || t('লাইসেন্স অজানা','Licence unknown')}</span>
        <span>{item.complete ? t('যাচাইয়ের জন্য প্রস্তুত','Ready for verification') : t('আরও তথ্য প্রয়োজন','Information required')}</span>
        <div><button type="button" disabled={!item.complete || busy} onClick={() => choose(item,'approved')}>{t('অনুমোদন','Approve')}</button>
        <button type="button" disabled={busy} onClick={() => choose(item,'rejected')}>{t('প্রত্যাখ্যান','Reject')}</button></div>
      </div>)}
      {(page > 0 || inbox.data.more) && <div><button disabled={busy || !page} onClick={() => { select(null); setPage(page - 1); }}>{t('আগের পৃষ্ঠা','Previous page')}</button>
        <button disabled={busy || !inbox.data.more} onClick={() => { select(null); setPage(page + 1); }}>{t('পরের পৃষ্ঠা','Next page')}</button></div>}
    </>}
    {selected && inbox.data && <form className={styles.confirm} onSubmit={event => { event.preventDefault(); void confirm(); }}>
      <strong>{selected.item.name} · {selected.item.reference} · {selected.decision === 'approved' ? t('অনুমোদন','Approve') : t('প্রত্যাখ্যান','Reject')}</strong>
      <label>{selected.decision === 'approved' ? t('যাচাইয়ের রেফারেন্স','Verification reference') : t('প্রত্যাখ্যানের কারণ','Reason for rejection')}
        <input required maxLength={500} value={evidence} disabled={busy} onChange={event => setEvidence(event.target.value)} /></label>
      <div><button disabled={busy || !evidence.trim()}>{t('সিদ্ধান্ত নিশ্চিত করুন','Confirm decision')}</button>
        <button type="button" disabled={busy} onClick={() => select(null)}>{t('বাতিল','Cancel')}</button></div>
    </form>}
    <p role="status">{notice}</p>
  </section>;
}

export default function MasterOperationalOverview({ section, language = 'bn' }: { section: Section; language?: Language }) {
  const t: Text = (bn, en) => language === 'bn' ? bn : en;
  const [revision, setRevision] = useState(0);
  const overview = section === 'overview', approvals = section === 'approvals';
  const headers = overview ? [t('স্টাফ','Staff'),t('পাসপোর্ট','Passports'),t('মেডিকেল FIT','Medical FIT'),t('ভিসা স্ট্যাম্পিং','Visa stamped'),
    t('ফ্লাইট নিশ্চিত','Flight confirmed'),t('বকেয়া ফলোআপ','Overdue follow-ups'),t('অপেক্ষমাণ রসিদ','Pending receipts'),t('অনুমোদিত রসিদ (BDT)','Approved receipts (BDT)')] :
    approvals ? [t('অপেক্ষমাণ রসিদ','Pending receipts'),t('পর্যালোচনা','Review')] : [t('রিপোর্টের অবস্থা','Report availability')];
  return <div className={styles.panel}>
    <header><h1 id="platform-section-title">{overview ? t('নির্বাহী সারসংক্ষেপ','Executive overview') : approvals ? t('অনুমোদন কেন্দ্র','Approval center') : t('সিস্টেম ও ইন্টিগ্রেশন','System and integration health')}</h1>
      <button type="button" onClick={() => setRevision(value => value + 1)}>{t('হালনাগাদ করুন','Refresh')}</button></header>
    {(overview || section === 'health') && <Registry revision={revision} t={t} health={section === 'health'}/>}
    {approvals && <Onboarding t={t} revision={revision}/>}
    <section><h3>{overview ? t('এজেন্সি কার্যক্রম ও রসিদ','Agency operations and receipts') : approvals ? t('আর্থিক অনুমোদন','Financial approvals') : t('এজেন্সি রিপোর্টিং','Agency reporting')}</h3>
      <p>{t('এই পাঁচ এজেন্সির জন্য রিপোর্ট উৎস সংযুক্ত আছে।','Reporting adapters are available for these five agencies.')}</p>
      <div className={styles.scroll} tabIndex={0} role="region" aria-label={t('এজেন্সি রিপোর্ট','Agency reports')}><table><thead><tr><th>{t('এজেন্সি','Agency')}</th>
        {headers.map(label => <th key={label}>{label}</th>)}</tr></thead><tbody>
        {reportedCompanies.map(agency => <AgencyRow key={agency} agency={agency} section={section} revision={revision} t={t}/>)}
      </tbody></table></div>
    </section>
    {overview && <p>{t('টিমের মোট সংখ্যার জন্য যাচাইকৃত সমন্বিত রেজিস্ট্রি নেই।','A verified cross-agency team count is unavailable.')} <Link href="/admin?section=health">{t('সিস্টেমের অবস্থা','System health')}</Link>
      {' · '}<Link href="/admin?section=approvals">{t('অনুমোদন কেন্দ্র','Approval center')}</Link></p>}
    {approvals && <section><h3>{t('প্রবেশাধিকার ও অন্যান্য পর্যালোচনা','Access and operational reviews')}</h3>
      <p>{t('এজেন্সি অ্যাক্সেস ও স্টাফ ভূমিকা পরিবর্তন সরাসরি অডিটে যায়। অপেক্ষমাণ অনুরোধের আলাদা উৎস পাওয়া যায়নি।','Agency access and role changes are audited directly. A pending-request queue is unavailable.')}</p>
      <Link href="/management/dashboard/remote-staff/applications">{t('রিমোট স্টাফের আবেদন','Remote staff applications')}</Link>
    </section>}
    {section === 'health' && <><MedicalWorker t={t} revision={revision}/><Messaging t={t} revision={revision}/><section><h3>{t('ডকুমেন্ট ও API','Documents and APIs')}</h3>
      <p>{t('ডকুমেন্ট খোলার অনুমতি প্রতিটি রেকর্ডে যাচাই হয়। প্ল্যাটফর্মজুড়ে ডকুমেন্ট সামঞ্জস্য ও API ব্যর্থতার পূর্ণ রিপোর্ট পাওয়া যায়নি।','Document access is checked per record. Fleet-wide document compatibility and API failure totals are unavailable.')}</p>
      <Link href="/management/dashboard/passports/workflow">{t('পাসপোর্টের ডকুমেন্ট দেখুন','Inspect documents in passport workflows')}</Link>
    </section></>}
  </div>;
}
