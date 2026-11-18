'use client';

import {useEffect, useRef, useState} from 'react';
import {Check, Clock3, FileText, LockKeyhole, ReceiptText, RefreshCw, ShieldCheck, UserRound, Wallet, ArrowUpRight} from 'lucide-react';
import {companies, isCompanyId, type CompanyId} from '@/lib/companies/catalog';
import type {MedicalPayment, MedicalPaymentState} from '@/lib/medical-payments/model';
import {useTheme} from '@/components/theme/ThemeProvider';
import masterTheme from '@/components/master-dashboard/master-control-center.module.css';
import {usePaymentLanguage} from './usePaymentLanguage';
import s from './medical-payments.module.css';

type Cursor = {createdAt: string; id: string; company:CompanyId};
type PaymentPage = {payments: MedicalPayment[]; nextCursor: Cursor | null; unavailable:CompanyId[]};
type Transport = (url: string, init?: RequestInit) => Promise<Response>;
const browserTransport: Transport = (url, init) => fetch(url, init);
const uuid = (value: unknown): value is string => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
const states: MedicalPaymentState[] = ['awaiting_proof', 'pending', 'completed'];

export function checkedMedicalPayment(value: unknown): MedicalPayment {
  const payment = value as MedicalPayment | null;
  if (!payment || !uuid(payment.id) || !isCompanyId(payment.company) || !Number.isSafeInteger(payment.passportId) || payment.passportId <= 0 ||
    !Number.isSafeInteger(payment.amountMinor) || payment.amountMinor <= 0 || payment.amountMinor > 100000000 || payment.currency !== 'BDT' || !states.includes(payment.state) ||
    !Number.isSafeInteger(payment.revision) || payment.revision < 1 || typeof payment.candidateName !== 'string' || typeof payment.passportNo !== 'string') throw Error('INVALID_PAYMENT_RESPONSE');
  for(const name of [payment.registeredByName,payment.submittedByName])if(name!==undefined&&name!==null&&(typeof name!=='string'||name.length>160))throw Error('INVALID_PAYMENT_RESPONSE');
  return payment;
}
export function checkedMedicalPaymentPage(value: unknown): PaymentPage {
  if (!value || typeof value !== 'object') throw Error('INVALID_PAYMENT_RESPONSE');
  const page = value as PaymentPage;
  if (!Array.isArray(page.payments) || !Object.hasOwn(page, 'nextCursor')) throw Error('INVALID_PAYMENT_RESPONSE');
  const payments = page.payments.map(checkedMedicalPayment);
  const cursor = page.nextCursor;
  if (cursor !== null && (!cursor || !isCompanyId(cursor.company) || !uuid(cursor.id) || typeof cursor.createdAt !== 'string' || !Number.isFinite(Date.parse(cursor.createdAt)))) throw Error('INVALID_PAYMENT_RESPONSE');
  if(!Array.isArray(page.unavailable)||page.unavailable.some(c=>!isCompanyId(c))||(page.unavailable.length>0&&cursor))throw Error('INVALID_PAYMENT_RESPONSE');
  return {payments, nextCursor: cursor, unavailable:page.unavailable};
}
export function medicalPaymentListUrl(state: MedicalPaymentState | '', cursor?: Cursor | null) {
  const query = new URLSearchParams({company: 'all'});
  if (state) query.set('state', state);
  if (cursor) query.set('cursor', JSON.stringify(cursor));
  return `/api/medical-payments?${query}`;
}
async function readResponse(response: Response): Promise<Record<string, unknown>> {
  let body: Record<string, unknown> = {};
  try { body = await response.json(); } catch { /* Fail closed on an unconfirmed response. */ }
  if (!response.ok) throw Error(typeof body.error === 'string' ? body.error : 'PAYMENT_REQUEST_FAILED');
  return body;
}

export default function MedicalPaymentsWorkspace({transport = browserTransport}: {transport?: Transport}) {
  const {theme} = useTheme();
  const {language, t} = usePaymentLanguage();
  const [filter, setFilter] = useState<MedicalPaymentState | ''>('pending'), [reload, setReload] = useState(0);
  const [payments, setPayments] = useState<MedicalPayment[]>([]), [nextCursor, setNextCursor] = useState<Cursor | null>(null);
  const [unavailable,setUnavailable]=useState<CompanyId[]>([]);
  const [selected, setSelected] = useState<MedicalPayment | null>(null), [bankVerified, setBankVerified] = useState(false);
  const [loading, setLoading] = useState(true), [moreBusy, setMoreBusy] = useState(false), [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null), [notice, setNotice] = useState(false);
  const listRequest = useRef<AbortController | null>(null), writeRequest = useRef<AbortController | null>(null), operation = useRef(false);
  const completionAttempt = useRef<{company:CompanyId; paymentId: string; revision: number; requestId: string} | null>(null);
  const status = (state: MedicalPaymentState) => state === 'pending' ? t('যাচাইয়ের অপেক্ষায়', 'Awaiting verification') : state === 'completed' ? t('পেমেন্ট সম্পূর্ণ', 'Payment completed') : t('স্ক্রিনশট জমা হয়নি', 'Awaiting screenshot');
  const money = (payment: MedicalPayment) => `৳ ${(payment.amountMinor / 100).toLocaleString(language === 'bn' ? 'bn-BD' : 'en-GB', {minimumFractionDigits: payment.amountMinor % 100 ? 2 : 0, maximumFractionDigits: 2})}`;
  const date = (value: string | null) => value && Number.isFinite(Date.parse(value)) ? new Date(value).toLocaleString(language === 'bn' ? 'bn-BD' : 'en-GB', {timeZone: 'Asia/Dhaka', dateStyle: 'medium', timeStyle: 'short'}) : '—';

  useEffect(() => {
    const abort = new AbortController(); listRequest.current = abort;
    void transport(medicalPaymentListUrl(filter), {credentials: 'same-origin', cache: 'no-store', signal: abort.signal})
      .then(readResponse).then(checkedMedicalPaymentPage)
      .then(page => {if (!abort.signal.aborted) {setPayments(page.payments); setNextCursor(page.nextCursor); setUnavailable(page.unavailable); setSelected(null); setBankVerified(false);}})
      .catch(cause => {if (!abort.signal.aborted) setError(cause instanceof Error ? cause.message : 'PAYMENT_REQUEST_FAILED');})
      .finally(() => {if (!abort.signal.aborted) setLoading(false);});
    return () => abort.abort();
  }, [filter, reload, transport]);
  useEffect(() => () => {listRequest.current?.abort(); writeRequest.current?.abort();}, []);

  const refresh = () => {if (operation.current || moreBusy) return; setLoading(true); setError(null); setNotice(false); setReload(value => value + 1);};
  const changeFilter = (value: MedicalPaymentState | '') => {if (operation.current || moreBusy) return; setFilter(value); setUnavailable([]); setLoading(true); setPayments([]); setNextCursor(null); setSelected(null); setBankVerified(false); setError(null); setNotice(false);};
  const loadMore = async () => {
    if (!nextCursor || moreBusy || loading || operation.current) return;
    setMoreBusy(true); setError(null); const abort = new AbortController(); listRequest.current = abort;
    try {
      const page = checkedMedicalPaymentPage(await readResponse(await transport(medicalPaymentListUrl(filter, nextCursor), {credentials: 'same-origin', cache: 'no-store', signal: abort.signal})));
      if (!abort.signal.aborted) {setPayments(previous => [...new Map([...previous.filter(p=>!page.unavailable.includes(p.company)), ...page.payments].map(payment => [payment.company+'/'+payment.id, payment])).values()]); setNextCursor(page.nextCursor); setUnavailable(page.unavailable);setSelected(old=>old&&page.unavailable.includes(old.company)?null:old);}
    } catch (cause) {if (!abort.signal.aborted) setError(cause instanceof Error ? cause.message : 'PAYMENT_REQUEST_FAILED');}
    finally {if (!abort.signal.aborted) setMoreBusy(false);}
  };
  const select = (payment: MedicalPayment) => {if (operation.current) return; setSelected(payment); setBankVerified(false); setError(null); setNotice(false);};
  const photoUrl = selected?.photoUrl?.startsWith(`/api/medical-payments/${selected.id}/photo?`) ? selected.photoUrl : null;
  const proofUrl = selected?.proofUrl?.startsWith(`/api/medical-payments/${selected.id}/proof?`) ? selected.proofUrl : null;
  const complete = async () => {
    if (!selected || selected.state !== 'pending' || !bankVerified || !proofUrl || operation.current) return;
    operation.current = true; setSaving(true); setError(null); setNotice(false);
    if (completionAttempt.current?.company !== selected.company || completionAttempt.current?.paymentId !== selected.id || completionAttempt.current.revision !== selected.revision) completionAttempt.current = {company:selected.company,paymentId: selected.id, revision: selected.revision, requestId: crypto.randomUUID()};
    const attempt = completionAttempt.current, abort = new AbortController(); writeRequest.current = abort;
    try {
      const response = await transport('/api/medical-payments', {method: 'POST', credentials: 'same-origin', cache: 'no-store', signal: abort.signal, headers: {'Content-Type': 'application/json'}, body: JSON.stringify({action: 'complete', company: selected.company, paymentId: selected.id, expectedRevision: attempt.revision, requestId: attempt.requestId})});
      const body = await readResponse(response), payment = checkedMedicalPayment(body.payment);
      if (payment.id !== selected.id || payment.company !== selected.company || payment.passportId !== selected.passportId || payment.state !== 'completed' || !payment.receiptNumber || payment.revision <= selected.revision) throw Error('PAYMENT_COMPLETION_UNCONFIRMED');
      if (!abort.signal.aborted) {setSelected(payment); setPayments(previous => previous.map(row => row.company === payment.company && row.id === payment.id ? payment : row).filter(row => !filter || row.state === filter)); setBankVerified(false); setNotice(true); completionAttempt.current = null;}
    } catch (cause) {if (!abort.signal.aborted) setError(cause instanceof Error ? cause.message : 'PAYMENT_REQUEST_FAILED');}
    finally {if (!abort.signal.aborted) {operation.current = false; setSaving(false);}}
  };
  const documentUrl = (kind: 'slip' | 'receipt') => `/api/medical-payments/${selected!.id}/document?company=${selected!.company}&type=${kind}&language=${language}`;
  const errorMessage = error === 'PAYMENT_STATE_CHANGED' || error === 'REQUEST_CONFLICT'
    ? t('রেকর্ডের অবস্থা পরিবর্তিত হয়েছে। হালনাগাদ করে আবার যাচাই করুন।', 'The record changed. Refresh and review its current status.')
    : t('ফল নিশ্চিত করা যায়নি। অবস্থা হালনাগাদ করুন অথবা একই যাচাই আবার চেষ্টা করুন।', 'The result could not be confirmed. Refresh the status or retry the same verification.');

  return <main className={`${masterTheme.shell} ${s.workspace}`} data-theme={theme} lang={language}>
    <header className={s.header}>
      <div className={s.heading}><div><h1><ShieldCheck size={22}/>{t('মেডিক্যাল পেমেন্ট যাচাই', 'Medical payment verification')}</h1><p>{t('ব্যাংকের জমা ও প্রমাণ মিলিয়ে নিশ্চিত করুন।', 'Verify the bank credit and payment evidence.')}</p></div></div>
      <div className={s.toolbar}><label><span>{t('অবস্থা', 'Status')}</span><select value={filter} disabled={saving || moreBusy} onChange={event => changeFilter(event.target.value as MedicalPaymentState | '')}><option value="pending">{t('যাচাইয়ের অপেক্ষায়', 'Awaiting verification')}</option><option value="awaiting_proof">{t('স্ক্রিনশট জমা হয়নি', 'Awaiting screenshot')}</option><option value="completed">{t('পেমেন্ট সম্পূর্ণ', 'Payment completed')}</option><option value="">{t('সব', 'All')}</option></select></label><button className={s.button} type="button" disabled={loading || saving || moreBusy} onClick={refresh}><RefreshCw size={15} className={loading ? s.spinner : undefined}/>{t('হালনাগাদ', 'Refresh')}</button></div>
    </header>
    {error && <p className={s.error} role="alert">{errorMessage}</p>}
    {!!unavailable.length && <p role="status" className={s.notice}>{t('আংশিক তালিকা। তথ্য পাওয়া যায়নি', 'Partial list. Unavailable companies')} — {unavailable.map(c=>companies[c].name).join(', ')}</p>}
    {notice && <p className={s.notice} role="status">{t('পেমেন্ট সম্পূর্ণ হয়েছে। রসিদ এখন পাওয়া যাবে।', 'Payment is completed. The receipt is now available.')}</p>}
    <div className={s.layout}>
      <section className={s.queue} aria-label={t('পেমেন্টের তালিকা', 'Payment queue')} aria-busy={loading || moreBusy}>
        <div className={s.queueHead}><h2>{t('পেমেন্টের তালিকা','Payments')}</h2><span className={s.count} role="status">{loading ? t('তথ্য আনা হচ্ছে…', 'Loading…') : `${payments.length.toLocaleString(language === 'bn' ? 'bn-BD' : 'en-GB')} ${t('টি রেকর্ড দেখানো হচ্ছে', 'records shown')}`}</span></div>
        {!loading && !unavailable.length && !payments.length && <p className={s.empty}>{t('এই অবস্থায় কোনো পেমেন্ট পাওয়া যায়নি।', 'No payments were found for this status.')}</p>}
        <ul className={s.queueList}>{payments.map(payment => <li key={payment.company+'/'+payment.id}><button type="button" className={s.paymentRow} aria-pressed={selected?.company === payment.company && selected.id === payment.id} disabled={saving || loading} onClick={() => select(payment)}><span><strong>{payment.candidateName}</strong><small>{payment.passportNo} · {companies[payment.company].name}</small>{payment.submittedByName&&<small>{t('জমা দিয়েছেন: ', 'Submitted by: ')}{payment.submittedByName}</small>}</span><span className={s.rowAmount}>{money(payment)}<small data-state={payment.state}>{status(payment.state)}</small></span></button></li>)}</ul>
        {nextCursor && <button className={`${s.button} ${s.more}`} type="button" disabled={moreBusy || loading || saving} onClick={loadMore}>{moreBusy ? t('আনা হচ্ছে…', 'Loading…') : t('আরও দেখুন', 'Load more')}</button>}
      </section>
      <section className={s.detail} aria-label={t('পেমেন্ট যাচাইয়ের তথ্য', 'Payment verification details')}>
        {!selected ? <div className={s.empty}><Clock3 size={26}/><p>{t('যাচাই করতে একটি পেমেন্ট নির্বাচন করুন।', 'Select a payment to review.')}</p></div> : <>
          <div className={s.detailHead}><div className={s.passengerHead}><span className={s.passengerAvatar}>{photoUrl?<img src={photoUrl} alt={t('যাত্রীর ছবি','Passenger photo')}/>:<UserRound size={23}/>}</span><div><h2>{selected.candidateName}</h2><p>{selected.passportNo} · {companies[selected.company].name}</p></div></div><span className={s.status} data-state={selected.state}>{status(selected.state)}</span></div>
          <div className={s.reviewBody}>
            <dl className={s.metadata}>
              <div className={s.amountSummary}><dt><Wallet size={15}/>{t('মেডিক্যাল ফি', 'Medical fee')}</dt><dd>{money(selected)}</dd></div>
              <div><dt>{t('ট্রানজেকশন আইডি / রেফারেন্স', 'Transaction ID / Reference')}</dt><dd>{selected.reference || '—'}</dd></div>
              <div><dt>{t('যাত্রী / এজেন্টের ফোন', 'Passenger / Agent phone')}</dt><dd>{selected.phone || '—'}</dd></div>
              <div className={s.actorField}><dt>{t('এন্ট্রি করেছেন', 'Registered by')}</dt><dd><UserRound size={15}/>{selected.registeredByName || t('নাম পাওয়া যায়নি','Name unavailable')}</dd></div>
              <div className={s.actorField}><dt>{t('পেমেন্ট জমা দিয়েছেন', 'Payment submitted by')}</dt><dd><UserRound size={15}/>{selected.submittedByName || t('নাম পাওয়া যায়নি','Name unavailable')}</dd></div>
              <div className={s.submittedTime}><dt>{t('জমা দেওয়ার সময়', 'Submitted at')}</dt><dd>{date(selected.submittedAt)}</dd></div>
            </dl>
            {proofUrl ? <div className={s.proof}><div className={s.proofHead}><strong><FileText size={16}/>{t('পেমেন্টের প্রমাণ', 'Payment evidence')}</strong><a href={proofUrl} target="_blank" rel="noopener noreferrer">{t('স্ক্রিনশট বড় করে দেখুন', 'Open full screenshot')}<ArrowUpRight size={13}/></a></div><img src={proofUrl} alt={t('জমা দেওয়া পেমেন্টের স্ক্রিনশট', 'Submitted payment screenshot')}/></div> : <p className={s.helper}>{t('পেমেন্টের স্ক্রিনশট এখনো জমা হয়নি।', 'A payment screenshot has not been submitted.')}</p>}
          </div>
          {selected.state === 'pending' && <div className={s.verification}><label><input type="checkbox" checked={bankVerified} disabled={saving || !proofUrl} onChange={event => setBankVerified(event.target.checked)}/><span>{t('ব্যাংকের হিসাবে এই অঙ্কের জমা ও ট্রানজেকশন রেফারেন্স মিলিয়ে যাচাই করেছি।', 'I have verified this amount and transaction reference against the bank credit.')}</span></label><button className={`${s.button} ${s.primary}`} type="button" disabled={!bankVerified || !proofUrl || saving} onClick={complete}><Check size={16}/>{saving ? t('নিশ্চিত করা হচ্ছে…', 'Confirming…') : t('পেমেন্ট সম্পূর্ণ করুন', 'Payment Complete')}</button></div>}
          {selected.state !== 'awaiting_proof' && <div className={s.documents}><a className={s.button} href={documentUrl('slip')} target="_blank" rel="noopener noreferrer"><FileText size={15}/>{t('মেডিকেল স্লিপ', 'Medical slip')}</a>{selected.state === 'completed' ? <a className={s.button} href={documentUrl('receipt')} target="_blank" rel="noopener noreferrer"><ReceiptText size={15}/>{t('পেমেন্ট রসিদ', 'Payment receipt')}</a> : <button type="button" className={s.button} disabled><LockKeyhole size={15}/>{t('পেমেন্ট রসিদ', 'Payment receipt')}</button>}</div>}
        </>}
      </section>
    </div>
  </main>;
}
