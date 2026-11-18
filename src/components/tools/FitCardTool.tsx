'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { ArrowRight, ArrowUpRight, Check, ChevronRight, Clipboard, FileCheck2, FileDown, FileSearch, Info, Loader2, Search, ShieldCheck } from 'lucide-react';
import {companies,type CompanyId} from '@/lib/companies/catalog';
import {useMasterHref} from '@/components/master-dashboard/MasterModuleNavigation';
import { passportLookupEndpoint, normalizePassportNumber, type PassportLookup } from '@/lib/tools/passport';
import { validateWafidVerification, type WafidVerificationInput } from '@/lib/tools/passport-summary-model';
import styles from './fit-card.module.css';

const emptyVerification = (): WafidVerificationInput => ({ passportNumber: '', nationality: '', result: '', reference: '', medicalCenter: '', examinedOn: '', expiresOn: '', confirmed: false });
const lookupErrors: Record<string, string> = {
  INVALID_PASSPORT_NUMBER: 'পাসপোর্ট নম্বরটি ইংরেজি অক্ষর ও সংখ্যা দিয়ে লিখুন, মাঝখানে স্পেস ছাড়া (৫–২০ অক্ষর)।',
  PASSPORT_NOT_FOUND: 'আপনার দেখার অনুমতি থাকা রেকর্ডে এই পাসপোর্ট পাওয়া যায়নি। নম্বরটি মিলিয়ে আবার খুঁজুন।',
  PASSPORT_AMBIGUOUS: 'একই পাসপোর্ট নম্বরে একাধিক রেকর্ড আছে। Passport list-এ সঠিক রেকর্ড যাচাই করুন।',
  SIGN_IN_REQUIRED: 'সেশন শেষ হয়েছে। আবার লগইন করে খুঁজুন।',
  ACCESS_DENIED: 'এই তথ্য দেখার অনুমতি পাওয়া যায়নি। আপনার অ্যাকাউন্টের প্রবেশাধিকার যাচাই করুন।',
};
const verificationErrors: Record<string, string> = {
  WAFID_CHECK_REQUIRED: 'Wafid-এ ফল দেখে মিলিয়ে নেওয়ার ঘরটিতে টিক দিন।',
  PASSPORT_CONFIRMATION_MISMATCH: 'যে পাসপোর্টটি খুঁজেছেন, নিশ্চিত করার ঘরে ঠিক সেই নম্বর লিখুন।',
  INVALID_VERIFICATION_DETAILS: 'জাতীয়তা লিখুন এবং Reference / সেন্টারের তথ্য নির্ধারিত সীমার মধ্যে রাখুন।',
  WAFID_RESULT_REQUIRED: 'Wafid-এ দেখা FIT, UNFIT অথবা PENDING ফল নির্বাচন করুন।',
  INVALID_VERIFICATION_DATE: 'পরীক্ষার তারিখ ভবিষ্যতের হতে পারবে না। মেয়াদ শেষের তারিখ পরীক্ষার তারিখের আগে হতে পারবে না।',
  PASSPORT_RECHECK_FAILED: 'PDF তৈরির আগে রেকর্ড ও আপনার প্রবেশাধিকার আবার যাচাই করা যায়নি। পুনরায় পাসপোর্ট খুঁজুন।',
  PASSPORT_RECORD_CHANGED: 'খোঁজার পরে অফিসের রেকর্ড বদলেছে। নতুন তথ্য পেতে আবার খুঁজুন এবং Wafid-এর তথ্য মিলিয়ে নিন।',
  PDF_RENDER_FAILED: 'PDF তৈরি করা যায়নি। আবার চেষ্টা করুন।',
};
function dateLabel(value: string | null, withTime = false) {
  if (!value) return 'নথিভুক্ত নেই';
  const date = new Date(value.length === 10 ? `${value}T12:00:00+06:00` : value);
  if (!Number.isFinite(date.getTime())) return 'তারিখ যাচাই প্রয়োজন';
  return new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Dhaka', ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}) }).format(date);
}
const recorded = (value: string | null) => value?.trim() || 'নথিভুক্ত নেই';

export default function FitCardTool({company='alislah'}:{company?:CompanyId} = {}) {
  const masterHref=useMasterHref();
  const brand=companies[company].name;
  const toolsHref=masterHref(company==='alislah'?'/management/dashboard/tools':`/management/companies/${company}?module=tools`);
  const passportsHref=company==='alislah'?'/management/dashboard/passports':`/management/companies/${company}?module=passports`;
  const downloadRequest=useRef<AbortController|null>(null);
  const [passportNumber, setPassportNumber] = useState('');
  const [lookup, setLookup] = useState<PassportLookup | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [prefilled, setPrefilled] = useState(false);
  const [verification, setVerification] = useState<WafidVerificationInput>(emptyVerification);
  const [verificationError, setVerificationError] = useState('');
  const [downloading, setDownloading] = useState(false);
  const [downloaded, setDownloaded] = useState(false);
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const pending = useRef<AbortController | null>(null);
  const resultHeading = useRef<HTMLHeadingElement>(null);
  const verificationAlert = useRef<HTMLParagraphElement>(null);
  let currentVerificationError = '';
  if (lookup) {
    try { validateWafidVerification(lookup, verification); }
    catch (err) { currentVerificationError = verificationErrors[err instanceof Error ? err.message : ''] || 'পাসপোর্ট নম্বর, জাতীয়তা ও ফল যাচাই করুন।'; }
  }
  const canDownload = !!lookup && !currentVerificationError;

  useEffect(() => {
    // A short-lived same-origin handoff fills the field only. The lookup still
    // requires an explicit Search and freshly checks the caller's access.
    const timer = window.setTimeout(() => {
      try {
        const key = `${company}:tools:passport-prefill`;
        const raw = sessionStorage.getItem(key);
        sessionStorage.removeItem(key);
        if (!raw || raw.length > 1000) return;
        const input = JSON.parse(raw) as { passportNumber?: unknown; createdAt?: unknown };
        if (typeof input.createdAt !== 'string') return;
        const age = Date.now() - Date.parse(input.createdAt);
        if (!Number.isFinite(age) || age < 0 || age > 5 * 60_000) return;
        setPassportNumber(normalizePassportNumber(input.passportNumber)); setPrefilled(true);
      } catch { /* Missing, stale or invalid handoffs never trigger a lookup. */ }
    }, 0);
    return () => { window.clearTimeout(timer); pending.current?.abort(); downloadRequest.current?.abort(); };
  }, [company]);

  function clearVerification() {
    setVerification(emptyVerification()); setVerificationError(''); setDownloaded(false); setCopyState('idle');
  }
  function changePassport(value: string) {
    pending.current?.abort(); pending.current = null; downloadRequest.current?.abort();
    setPassportNumber(value.toUpperCase()); setLookup(null); setError(''); setLoading(false); setPrefilled(false); clearVerification();
  }
  function changeVerification<K extends keyof WafidVerificationInput>(key: K, value: WafidVerificationInput[K]) {
    setVerification(current => ({ ...current, [key]: value, ...(key === 'confirmed' ? {} : { confirmed: false }) }));
    setVerificationError(''); setDownloaded(false);
  }
  async function search(e: FormEvent) {
    e.preventDefault();
    let normalized: string;
    try { normalized = normalizePassportNumber(passportNumber); } catch { setError(lookupErrors.INVALID_PASSPORT_NUMBER); return; }
    pending.current?.abort();
    const controller = new AbortController(); pending.current = controller;
    setLoading(true); setError(''); setLookup(null); setPrefilled(false); clearVerification();
    try {
      const response = await fetch(passportLookupEndpoint(company), { method: 'POST', credentials: 'same-origin', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ passportNumber: normalized }), signal: controller.signal });
      const data = await response.json();
      if (pending.current !== controller) return;
      if (!response.ok) {
        setError(lookupErrors[String(data.error)] || (response.status === 403 ? lookupErrors.ACCESS_DENIED : 'রেকর্ড এখন পাওয়া যাচ্ছে না। সংযোগ যাচাই করে আবার চেষ্টা করুন।'));
        return;
      }
      if ((data.company ?? 'alislah') !== company || data.passport?.passportNumber !== normalized) throw Error('PASSPORT_DATA_UNAVAILABLE');
      setLookup(data as PassportLookup); setPassportNumber(normalized);
      requestAnimationFrame(() => resultHeading.current?.focus());
    } catch (err) {
      if (pending.current === controller && !(err instanceof DOMException && err.name === 'AbortError')) setError('সংযোগের কারণে রেকর্ড খোঁজা শেষ হয়নি। আবার চেষ্টা করুন।');
    } finally {
      if (pending.current === controller) { setLoading(false); pending.current = null; }
    }
  }
  async function copyPassport() {
    if (!lookup) return;
    try { await navigator.clipboard.writeText(lookup.passport.passportNumber); setCopyState('copied'); }
    catch { setCopyState('failed'); }
  }
  async function download(e: FormEvent) {
    e.preventDefault(); if (!lookup || downloading) return;
    setVerificationError(''); setDownloaded(false);
    try { validateWafidVerification(lookup, verification); }
    catch (err) {
      setVerificationError(verificationErrors[err instanceof Error ? err.message : ''] || 'পাসপোর্ট নম্বর, জাতীয়তা, দেখা ফল ও তারিখগুলো যাচাই করুন। ফল দেখে মিলিয়ে নেওয়া নিশ্চিত করতে হবে।');
      requestAnimationFrame(() => verificationAlert.current?.focus());
      return;
    }
    downloadRequest.current?.abort();
    const controller=new AbortController();downloadRequest.current=controller;
    setDownloading(true);
    try {
      const { generatePassportSummaryPdf } = await import('@/lib/tools/passport-summary-pdf');
      await generatePassportSummaryPdf({lookup,verification,company,signal:controller.signal});
      if(!controller.signal.aborted)setDownloaded(true);
    } catch (err) {
      if(controller.signal.aborted)return;
      const code = err instanceof Error ? err.message : '';
      if (code === 'PASSPORT_RECORD_CHANGED' || code === 'PASSPORT_RECHECK_FAILED') { setLookup(null); clearVerification(); setError(verificationErrors[code]); }
      else setVerificationError(verificationErrors[code] || 'PDF তৈরি করা যায়নি। তথ্য ও সংযোগ যাচাই করে আবার চেষ্টা করুন।');
    }
    finally { setDownloading(false); }
  }

  return <div className={styles.page}>
    <nav className={styles.breadcrumb} aria-label="Breadcrumb"><Link href={toolsHref}>Tools</Link><ChevronRight size={13} aria-hidden="true"/><span aria-current="page">Fit Card Summary</span></nav>
    <header className={styles.header}><div className={styles.toolIcon}><FileCheck2 size={28} aria-hidden="true"/></div><div><p className={styles.eyebrow}>{brand} TOOLS</p><h1>মেডিকেল সারসংক্ষেপ</h1><p className={styles.subtitle}>পাসপোর্ট খুঁজুন, Wafid-এর ফল মিলিয়ে চিকিৎসকের পর্যালোচনার জন্য {brand} summary তৈরি করুন।</p></div><span className={styles.headerTag}>Fit Card Tool</span></header>
    <ol className={styles.steps} aria-label="সারসংক্ষেপ তৈরির ধাপ"><li data-current={!lookup}><span>১</span> রেকর্ড খুঁজুন</li><li data-current={!!lookup && !downloaded}><span>২</span> Wafid-এ মিলিয়ে দেখুন</li><li data-current={downloaded}><span>৩</span> নিজস্ব PDF</li></ol>
    <div className={styles.searchLayout}>
      <section className={styles.searchCard} aria-labelledby="passport-search-title"><div className={styles.sectionTitle}><Search size={18} aria-hidden="true"/><h2 id="passport-search-title">পাসপোর্ট দিয়ে খুঁজুন</h2></div><form onSubmit={search} aria-busy={loading}><label htmlFor="fit-passport-number">পাসপোর্ট নম্বর</label><div className={styles.searchRow}><input id="fit-passport-number" value={passportNumber} onChange={e => changePassport(e.target.value)} autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={24} placeholder="সম্পূর্ণ পাসপোর্ট নম্বর লিখুন" aria-describedby={error ? 'passport-search-error passport-search-help' : 'passport-search-help'} aria-invalid={!!error} disabled={downloading} required/><button className={styles.primary} disabled={loading || downloading || !passportNumber.trim()}>{loading ? <Loader2 size={17} className={styles.spin} aria-hidden="true"/> : <Search size={17} aria-hidden="true"/>}{loading ? 'খোঁজা হচ্ছে…' : 'খুঁজুন'}</button></div><p id="passport-search-help" className={styles.help}>অফিসের রেকর্ডে থাকা ঠিক একই নম্বর ব্যবহার করুন।</p></form>{prefilled && <p className={styles.prefill} role="status">AI Command Center থেকে নম্বর এসেছে। রেকর্ড দেখতে খুঁজুন চাপুন।</p>}{error && <p id="passport-search-error" className={styles.error} role="alert">{error}</p>}</section>
      <aside className={styles.explainer}><div className={styles.explainerIcon}><FileSearch size={22} aria-hidden="true"/></div><div><h2>রেকর্ড ও যাচাই এক জায়গায়</h2><p>নাম, বয়স, পেশা ও নথিভুক্ত মেডিকেল অবস্থা দেখুন। অফিসিয়াল ফল দেখে মিলিয়ে আলাদা সারসংক্ষেপ নামান।</p><span>অফিসিয়াল মেডিকেল সনদের বিকল্প নয়</span></div></aside>
    </div>
    {loading && <div className={styles.loading} role="status"><Loader2 size={22} className={styles.spin} aria-hidden="true"/><span>আপনার অনুমতি অনুযায়ী রেকর্ড খোঁজা হচ্ছে…</span></div>}
    {lookup && <>
      <section className={styles.recordCard} aria-labelledby="passport-result-title"><div className={styles.recordHeader}><div><p className={styles.eyebrow}>অফিসে নথিভুক্ত তথ্য</p><h2 id="passport-result-title" ref={resultHeading} tabIndex={-1}>{lookup.passport.name || 'নাম নথিভুক্ত নেই'}</h2><p className={styles.passportCode}>{lookup.passport.passportNumber}</p></div><button type="button" className={styles.secondary} onClick={copyPassport}><Clipboard size={15} aria-hidden="true"/>{copyState === 'copied' ? 'নম্বর কপি হয়েছে' : 'পাসপোর্ট নম্বর কপি'}</button></div>
        {copyState !== 'idle' && <p className={styles.copyNotice} role="status">{copyState === 'copied' ? 'Wafid-এর Passport NO ঘরে নম্বরটি পেস্ট করতে পারেন।' : 'কপি করা যায়নি। উপরের পাসপোর্ট নম্বরটি নির্বাচন করে নিজে কপি করুন।'}</p>}
        <dl className={styles.identityGrid}><div><dt>বয়স</dt><dd>{recorded(lookup.passport.age)}</dd></div><div><dt>পেশা / Trade</dt><dd>{recorded(lookup.passport.trade)}</dd></div><div><dt>গন্তব্য</dt><dd>{recorded(lookup.passport.destination)}</dd></div><div><dt>তথ্যের উৎস</dt><dd>{lookup.source.label}</dd></div></dl>
        <div className={styles.medicalSection}><div className={styles.medicalHeading}><h3>নথিভুক্ত মেডিকেল অবস্থা</h3><span>Wafid-এ এখানে যাচাই হয়নি</span></div><dl className={styles.medicalGrid}><div><dt>Medical status</dt><dd>{recorded(lookup.passport.medical.status)}</dd></div><div><dt>Medical Examination Date</dt><dd>{dateLabel(lookup.passport.medical.issueDate)}</dd></div><div><dt>অগ্রগতি</dt><dd>{recorded(lookup.passport.medical.progress)}</dd></div><div><dt>Fit Card রেকর্ড</dt><dd>{recorded(lookup.passport.medical.fitCardStatus)}</dd></div></dl></div>
        <div className={styles.recordNotice}><Info size={17} aria-hidden="true"/><p>{lookup.notice}</p></div>
        <div className={styles.recordFooter}><p>রেকর্ড দেখা হয়েছে: <time dateTime={lookup.checkedAt}>{dateLabel(lookup.checkedAt, true)}</time> · ঢাকা সময়</p><Link href={passportsHref}>Passport list খুলুন <ArrowUpRight size={15} aria-hidden="true"/></Link></div>
      </section>
      <section className={styles.verificationCard} aria-labelledby="wafid-verification-title"><div className={styles.verificationHeader}><span className={styles.numberedIcon}>২</span><div><h2 id="wafid-verification-title">Wafid-এর ফল দেখে মিলিয়ে নিন</h2><p>অফিসিয়াল ওয়েবসাইটে পাসপোর্ট নম্বর, জাতীয়তা ও CAPTCHA দিয়ে ফল দেখুন।</p></div><a href="https://wafid.com/en/medical-status-search/" target="_blank" rel="noopener noreferrer" className={styles.secondary}>Wafid-এ যাচাই করুন <ArrowUpRight size={16} aria-hidden="true"/><span className={styles.srOnly}> নতুন ট্যাবে খুলবে</span></a></div>
        <form onSubmit={download} className={styles.verificationForm} aria-busy={downloading}>
          <div className={styles.formIntro}><ShieldCheck size={20} aria-hidden="true"/><p>অফিসিয়াল ফলটিতে যা দেখেছেন শুধু সেটিই লিখুন। নিচের তথ্য PDF-এ <strong>আপনার নিজে মিলিয়ে দেখা ফল</strong> হিসেবে থাকবে; এটি স্বয়ংক্রিয় Wafid যাচাই নয়।</p></div>
          <fieldset disabled={downloading} className={styles.fieldset}><legend className={styles.srOnly}>নিজে যাচাই করা Wafid ফল</legend><div className={styles.formGrid}>
            <label>পাসপোর্ট নম্বর আবার লিখুন <span>*</span><input value={verification.passportNumber} onChange={e => changeVerification('passportNumber', e.target.value.toUpperCase())} maxLength={24} autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="ফলের পাসপোর্ট নম্বর" required/><small>উপরের রেকর্ডের নম্বরের সঙ্গে হুবহু মিলতে হবে।</small></label>
            <label>Wafid-এ ব্যবহৃত জাতীয়তা <span>*</span><input value={verification.nationality} onChange={e => changeVerification('nationality', e.target.value)} maxLength={60} autoComplete="off" placeholder="ফলে থাকা জাতীয়তা লিখুন" required/><small>জাতীয়তা অফিসের এই রেকর্ড থেকে নেওয়া হয়নি।</small></label>
            <label>Wafid-এ দেখা ফল <span>*</span><select value={verification.result} onChange={e => changeVerification('result', e.target.value as WafidVerificationInput['result'])} required><option value="">ফল নির্বাচন করুন</option><option value="FIT">FIT</option><option value="UNFIT">UNFIT</option><option value="PENDING">PENDING</option></select></label>
            <label>Reference / slip নম্বর <small className={styles.optional}>ঐচ্ছিক</small><input value={verification.reference} onChange={e => changeVerification('reference', e.target.value)} maxLength={100} autoComplete="off" placeholder="অফিসিয়াল ফলে থাকলে লিখুন"/></label>
            <label className={styles.wideField}>মেডিকেল সেন্টার <small className={styles.optional}>ঐচ্ছিক</small><input value={verification.medicalCenter} onChange={e => changeVerification('medicalCenter', e.target.value)} maxLength={180} autoComplete="off" placeholder="ফলে দেওয়া সেন্টারের নাম"/></label>
            <label>মেডিকেল পরীক্ষার তারিখ <small className={styles.optional}>ঐচ্ছিক</small><input type="date" value={verification.examinedOn} onChange={e => changeVerification('examinedOn', e.target.value)}/></label>
            <label>মেয়াদ শেষের তারিখ <small className={styles.optional}>ঐচ্ছিক</small><input type="date" value={verification.expiresOn} onChange={e => changeVerification('expiresOn', e.target.value)}/></label>
          </div><label className={styles.confirmation}><input type="checkbox" checked={verification.confirmed} onChange={e => changeVerification('confirmed', e.target.checked)} required/><span>Wafid-এ এই passport ও nationality দিয়ে ফল দেখে মিলিয়েছি।</span></label></fieldset>
          {(verificationError || (verification.confirmed && currentVerificationError)) && <p ref={verificationAlert} tabIndex={-1} className={styles.error} role="alert">{verificationError || currentVerificationError}</p>}
          <div className={styles.downloadArea}><div><h3>চিকিৎসকের পর্যালোচনার জন্য স্বাক্ষরবিহীন সারসংক্ষেপ</h3><p>পাসপোর্টের তথ্য ও আপনার মিলিয়ে দেখা ফল দিয়ে {brand} PDF হবে। চিকিৎসক নিজে পূরণ করার জন্য নাম, registration, clinic, তারিখ, স্বাক্ষর ও সিলের জায়গা ফাঁকা থাকবে। ডাউনলোড করা খসড়াটি চিকিৎসকের অনুমোদন বা মেডিকেল সনদ নয়।</p></div><button className={styles.primary} disabled={downloading || !canDownload}>{downloading ? <Loader2 size={17} className={styles.spin} aria-hidden="true"/> : <FileDown size={18} aria-hidden="true"/>}{downloading ? 'PDF তৈরি হচ্ছে…' : 'সারসংক্ষেপ PDF নামান'}</button></div>
          {downloaded && <p className={styles.success} role="status"><Check size={18} aria-hidden="true"/> স্বাক্ষরবিহীন PDF তৈরি হয়েছে। ব্রাউজারের Downloads থেকে চিকিৎসকের পর্যালোচনার জন্য নিতে পারেন। অফিসের কোনো রেকর্ড পরিবর্তন করা হয়নি।</p>}
        </form>
      </section>
    </>}
    {!lookup && !loading && <section className={styles.emptyState}><FileCheck2 size={33} strokeWidth={1.4} aria-hidden="true"/><h2>প্রথমে একটি পাসপোর্ট খুঁজুন</h2><p>রেকর্ড পাওয়া গেলে অফিসের তথ্য এবং Wafid-এর ফল মিলিয়ে দেখার ধাপ এখানে আসবে।</p><Link href={toolsHref}>সব Tools দেখুন <ArrowRight size={14} aria-hidden="true"/></Link></section>}
  </div>;
}
