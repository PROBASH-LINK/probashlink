'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { CircleAlert, Clock3, FileCheck2, LoaderCircle, RefreshCw } from 'lucide-react';
import { companyLabels, type CompanyId } from '@/lib/companies/catalog';
import { medicalFieldKeys, medicalFieldLabels, type MedicalCheckState, type MedicalEnqueueResult, type MedicalJobStatus } from '@/lib/medical-reports/types';
import { MedicalPanelError, medicalPanelRequest, type MedicalPanelMutation } from './medical-check-client';
import {useMedicalBrowser} from '@/components/master-dashboard/MedicalBrowserBridge';
import css from './medical-check.module.css';

const statusLabels: Record<MedicalJobStatus, string> = {
  queued: 'সারিতে', running: 'চেক চলছে', saved: 'FIT সংরক্ষিত', not_fit: 'FIT নয় / অপেক্ষমাণ',
  not_found: 'ফল পাওয়া যায়নি', blocked: 'CAPTCHA-তে বাদ', failed: 'চেক ব্যর্থ', conflict: 'রেকর্ড বদলেছে',
};
function time(value: string | null): string {
  if (!value || !Number.isFinite(Date.parse(value))) return 'এখনো নেই';
  return new Date(value).toLocaleString('bn-BD', { timeZone: 'Asia/Dhaka', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
}
function queuedMessage(result: MedicalEnqueueResult): string {
  return result.status === 'queued'
    ? `${result.queued}টি পাসপোর্টের চেক সারিতে যোগ হয়েছে। সম্পন্ন হলে ফল এখানে দেখা যাবে।`
    : 'নতুন কাজ যোগ হয়নি। উপযুক্ত Pending পাসপোর্ট নেই, অথবা চেক ইতিমধ্যে সারিতে আছে।';
}

function MedicalBrowserConnection() {
  const browser=useMedicalBrowser();
  const devices=browser.state?.devices.filter(device=>!device.revoked)??[];
  return <div className={css.connection} aria-label="Chrome মেডিকেল চেক সংযোগ">
    <div className={css.connectionHeading}><strong>Chrome সংযোগ</strong><span role="status">{browser.loading?'সংযোগ যাচাই হচ্ছে':browser.connected?'Chrome সংযুক্ত':'Chrome সংযোগের অপেক্ষায়'}</span>
      {browser.available&&<button type="button" className={css.secondary} disabled={browser.loading||browser.busy} onClick={()=>void browser.refresh()}>সংযোগ যাচাই</button>}
    </div>
    {!browser.available?<p>এই সুবিধা ব্যবহার করতে <Link href="/admin/ai/workspace?company=alislah">Master Dashboard</Link> খুলুন।</p>:<>
      <p>লগইন করা Master Dashboard-এর ট্যাব খোলা থাকলে সংযুক্ত Chrome কাজ করবে। ট্যাব বা Chrome বন্ধ থাকলে কাজ অপেক্ষা করবে।</p>
      {!browser.connected&&<details className={css.setup}><summary>Chrome যুক্ত করার নিয়ম</summary><ol>
        <li><a href="/downloads/probashlink-medical-chrome.zip" download>মেডিকেল চেক এক্সটেনশন ডাউনলোড করুন</a> এবং ZIP ফাইলটি খুলুন।</li>
        <li>Chrome-এ <code>chrome://extensions</code> খুলে Developer mode চালু করুন। Load unpacked থেকে এক্সটেনশনের ফোল্ডারটি বেছে নিন।</li>
        <li>ইনস্টল শেষে Master Dashboard একবার রিলোড করুন। তারপর এক্সটেনশনের আইকনে ক্লিক করে <strong>এই Chrome সংযুক্ত করুন</strong> চাপুন। এখানে সংযোগ যাচাই করুন।</li>
      </ol></details>}
      {devices.length>0&&<ul className={css.devices}>{devices.map((device,index)=><li key={device.id}><span>Chrome {index+1}<small>সর্বশেষ যোগাযোগ: {time(device.lastSeenAt)}</small></span><button type="button" className={css.secondary} disabled={browser.busy} onClick={()=>void browser.revoke(device.id)}>সংযোগ বিচ্ছিন্ন করুন</button></li>)}</ul>}
    </>}
    {browser.error&&<p className={css.connectionError} role="alert">{browser.error}</p>}
  </div>;
}

/** Keyed by company at each workspace entry; no previous company's state survives a switch. */
export default function MedicalCheckPanel({ company, refreshToken }: { company: CompanyId; refreshToken?: string }) {
  const browser=useMedicalBrowser();
  const [state, setState] = useState<MedicalCheckState | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [retry, setRetry] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const alive = useRef(false);
  const reading = useRef(false);
  const mutating = useRef(false);
  const pending = useRef<{ body: MedicalPanelMutation; uncertain: boolean } | null>(null);

  const refresh = useCallback(() => {
    if (reading.current || mutating.current) return;
    reading.current = true;
    return medicalPanelRequest(company).then(next => {
      if (alive.current) { setState(next as MedicalCheckState); if (!pending.current) setError(''); }
    }).catch(issue => {
      if (alive.current) setError(issue instanceof Error ? issue.message : 'বর্তমান অবস্থা পাওয়া যায়নি।');
    }).finally(() => { reading.current = false; if (alive.current) setLoading(false); });
  }, [company]);

  useEffect(() => {
    alive.current = true;
    void refresh();
    const timer = window.setInterval(() => { if (document.visibilityState === 'visible') void refresh(); }, 20000);
    return () => { alive.current = false; window.clearInterval(timer); };
  }, [refresh]);
  useEffect(() => { if (refreshToken) void refresh(); }, [refreshToken, refresh]);

  async function mutate(body?: MedicalPanelMutation) {
    if (mutating.current || reading.current) return;
    if (!pending.current) {
      if (!body) return;
      pending.current = { body, uncertain: false };
    }
    const attempt = pending.current;
    mutating.current = true; setBusy(true); setError(''); setNotice('');
    try {
      const result = await medicalPanelRequest(company, attempt.body);
      if (!alive.current) return;
      if (attempt.body.operation === 'configure') {
        setState(result as MedicalCheckState);
        setNotice((result as MedicalCheckState).enabled ? '১২ ঘণ্টার চেক চালু আছে। Chrome সংযুক্ত ও Master Dashboard খোলা থাকলে সময়মতো কাজ শুরু হবে।' : 'স্বয়ংক্রিয় মেডিকেল চেক বন্ধ আছে।');
      } else setNotice(queuedMessage(result as MedicalEnqueueResult));
      pending.current = null; setRetry(false);
    } catch (issue) {
      // A later rejection cannot prove an earlier timed-out request did not commit.
      attempt.uncertain ||= !(issue instanceof MedicalPanelError) || issue.uncertain;
      if (alive.current) {
        setError(issue instanceof Error ? issue.message : 'অনুরোধের ফল পাওয়া যায়নি।');
        setRetry(attempt.uncertain);
      }
      if (!attempt.uncertain) pending.current = null;
    } finally {
      mutating.current = false;
      if (alive.current) { setBusy(false); void refresh(); }
    }
  }

  const locked = loading || busy || retry || !state;
  return <section className={css.panel} aria-label={`${companyLabels[company]} Wafid মেডিকেল চেক`} aria-busy={busy || loading}>
    <div className={css.heading}>
      <div className={css.title}><FileCheck2 size={21} /><div><h3>Wafid মেডিকেল চেক</h3><p>{companyLabels[company]} · বাংলাদেশি পাসপোর্ট · প্রতি ১২ ঘণ্টা · Chrome</p></div></div>
      <div className={css.controls}>
        <span className={css.badge} data-enabled={state?.enabled&&browser.connected}>{state ? state.enabled ? browser.connected?'সময়সূচি চালু · Chrome যুক্ত':'সময়সূচি চালু · Chrome অপেক্ষায়' : 'সময়সূচি বন্ধ' : 'অবস্থা যাচাই হচ্ছে'}</span>
        <button type="button" className={css.secondary} disabled={locked} onClick={() => void mutate({ operation: 'configure', requestId: crypto.randomUUID(), data: { enabled: !state!.enabled } })}>{state?.enabled ? 'বন্ধ করুন' : 'চালু করুন'}</button>
        <button type="button" className={css.primary} disabled={locked || !state?.enabled || !browser.connected} onClick={() => void mutate({ operation: 'enqueue', requestId: crypto.randomUUID(), data: {} })}>{busy ? <LoaderCircle size={15} className={css.spin} /> : <FileCheck2 size={15} />}এখন চেক করুন</button>
        <button type="button" className={css.icon} disabled={busy || loading} onClick={() => void refresh()} aria-label="মেডিকেল চেকের বর্তমান অবস্থা দেখুন"><RefreshCw size={16} /></button>
      </div>
    </div>
    <p className={css.description}>Chrome Medical Pending পাসপোর্টগুলো Wafid-এ চেক করবে। পরিচয় মিলে FIT পেলেই ফল ও রিপোর্টে পাওয়া তথ্য সংরক্ষণ হবে—Marital Status-সহ সাতটি ঘরে। কোনো তথ্য না পাওয়া গেলে আগের তথ্য থাকবে। ১২ ঘণ্টা পেরিয়ে গেলে পরেরবার Master Dashboard খোলা ও Chrome সংযুক্ত পেলেই নতুন চেক শুরু হবে।</p>
    <MedicalBrowserConnection/>
    {error && <div className={css.error} role="alert"><CircleAlert size={16} /><span>{error}</span>{retry && <button type="button" disabled={busy} onClick={() => void mutate()}>একই অনুরোধ আবার যাচাই</button>}</div>}
    {notice && <p className={css.notice} role="status">{notice}</p>}
    {state && <>
      <p className={css.schedule}>সর্বশেষ চেক শুরু: {time(state.lastRunAt)} · পরবর্তী চেক: {state.enabled?(state.nextRunAt?time(state.nextRunAt):'Chrome সংযুক্ত হলে শুরু হবে'):'সময়সূচি বন্ধ'}। সময় ঢাকা অনুযায়ী দেখানো হচ্ছে।</p>
      <div className={css.counts} aria-label="সংরক্ষিত মেডিকেল চেকের হিসাব">{(Object.keys(statusLabels) as MedicalJobStatus[]).map(status => <div key={status}><strong>{state.counts[status]}</strong><span>{statusLabels[status]}</span></div>)}</div>
      <details className={css.results}><summary>সাম্প্রতিক ফলাফল <span>সর্বশেষ {state.jobs.length}টি কাজ</span></summary>
        {!state.jobs.length ? <p className={css.empty}>এখনো কোনো চেকের কাজ নেই।</p> : <div className={css.jobs}>{state.jobs.map(job => <article key={job.id} className={css.job}>
          <div className={css.jobHeading}><strong dir="ltr">{job.passportNumber}</strong><span data-saved={Boolean(job.receipt)}>{job.status === 'saved' && !job.receipt ? 'সংরক্ষণের রসিদ পাওয়া যায়নি' : statusLabels[job.status]}</span><small>{time(job.checkedAt)}</small></div>
          {job.status === 'blocked' && <p>সেদিনের নির্ধারিত চেষ্টা শেষ হওয়ায় পাসপোর্টটি বাদ গেছে। পরের দিন নির্ধারিত চেকের সময় Master Dashboard খোলা ও Chrome সংযুক্ত থাকলে নতুন করে চেষ্টা হবে।</p>}
          {job.status === 'conflict' && <p>রেকর্ড বা অনুমতি বদলেছে; এই চেক থেকে পাসপোর্টের তথ্য পরিবর্তন হয়নি।</p>}
          {job.receipt && <details className={css.receipt}><summary>সংরক্ষিত FIT ও রিপোর্টের তথ্য</summary><dl>{medicalFieldKeys.map(field => <div key={field}><dt>{medicalFieldLabels[field]}</dt><dd>{job.receipt!.fields[field] ?? 'রিপোর্টে পাওয়া যায়নি'}{job.receipt!.preservedFields.includes(field) && <small>আগের সংরক্ষিত তথ্য; নতুন রিপোর্টে পাওয়া যায়নি</small>}</dd></div>)}</dl><p>Chrome-এ Wafid রিপোর্টের পরিচয় মিলিয়ে সংরক্ষিত · {time(job.receipt.savedAt)}</p></details>}
        </article>)}</div>}
      </details>
      <div className={css.footnote}><Clock3 size={14} /><span>Chrome এজেন্টের সর্বশেষ যোগাযোগ: {time(state.worker.lastHeartbeat)}{state.worker.running ? ' · একটি চেক চলছে' : ''}। CAPTCHA-র চেষ্টা শেষ হলে আজ বাদ দিয়ে পরের দিন আবার চেষ্টা হবে।</span></div>
    </>}
  </section>;
}
