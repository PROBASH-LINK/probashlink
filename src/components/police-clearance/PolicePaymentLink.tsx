'use client';
/* eslint-disable @next/next/no-img-element -- Use the approved static QR directly, without an image-proxy request. */

import {useEffect, useRef, useState} from 'react';
import {AlertCircle, ArrowRight, BookOpen, Check, Clock3, FileText, Loader2, LockKeyhole, ReceiptText, RefreshCw, ScanLine, ShieldCheck, Upload, UserRound, X} from 'lucide-react';
import {useTheme} from '@/components/theme/ThemeProvider';
import PaymentPassengerPhoto from '@/components/medical-payments/PaymentPassengerPhoto';
import {paymentReference} from '@/lib/medical-payments/model';
import {checkedPolicePaymentContext, checkedPoliceRow, POLICE_CANONICAL_MAX_BYTES, POLICE_FEE_MINOR, POLICE_PROOF_MAX_BYTES, type PolicePaymentContext, type PoliceRow} from '@/lib/police-clearance/model';
// This is the approved Passport Entry List payment form, without a second design.
import form from '@/components/passport-reader/passport-reader-registration.module.css';
import {preparePoliceFile, policeFileErrorMessage} from './prepare-police-file';
import PoliceSelectedImage from './PoliceSelectedImage';

type Language = 'en' | 'bn';
type Props = {token?: string; initialLanguage?: Language; onClose?: () => void; send?: typeof fetch};
const transport: typeof fetch = (url, init) => fetch(url, init);
const proofTypes = ['image/jpeg', 'image/png', 'image/webp'];
const validToken = (value: string) => /^[a-f0-9]{64}$/i.test(value);

export function PolicePaymentLink({token: suppliedToken, initialLanguage = 'en', onClose, send = transport}: Props) {
  const [fragmentToken, setFragmentToken] = useState<string | null>(null);
  useEffect(() => {
    if (suppliedToken !== undefined) return;
    const read = () => setFragmentToken(new URLSearchParams(window.location.hash.slice(1)).get('token') ?? '');
    read(); window.addEventListener('hashchange', read);
    return () => window.removeEventListener('hashchange', read);
  }, [suppliedToken]);
  const token = suppliedToken ?? fragmentToken;
  return <PolicePaymentContent key={token ?? 'loading'} token={token} initialLanguage={initialLanguage} onClose={onClose} send={send}/>;
}

function PolicePaymentContent({token, initialLanguage, onClose, send}: Omit<Props, 'token' | 'initialLanguage' | 'send'> & {token: string | null; initialLanguage: Language; send: typeof fetch}) {
  const {theme} = useTheme();
  const [language, setLanguage] = useState<Language>(initialLanguage);
  const [context, setContext] = useState<PolicePaymentContext | null>(null);
  const [photo, setPhoto] = useState<string | null>(null);
  const [amount, setAmount] = useState(''), [reference, setReference] = useState(''), [proof, setProof] = useState<File | null>(null);
  const [busy, setBusy] = useState<'load' | 'prepare' | 'submit' | 'receipt' | null>('load');
  const [error, setError] = useState(''), [qrLoaded, setQrLoaded] = useState(false), [qrFailed, setQrFailed] = useState(false);
  const controller = useRef<AbortController | null>(null), writing = useRef(false), requestId = useRef('');
  const fileInput = useRef<HTMLInputElement>(null);
  const t = (bn: string, en: string) => language === 'bn' ? bn : en;
  const payment = context?.payment ?? null;
  const signal = () => controller.current?.signal;
  async function post(path: string, body: Record<string, unknown> | FormData) {
    const response = await send(path, {method: 'POST', credentials: 'same-origin', cache: 'no-store', signal: signal(), ...(body instanceof FormData ? {body} : {headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)})});
    const value = await response.json();
    if (!response.ok) throw Error(typeof value?.error === 'string' ? value.error : 'PAYMENT_UNAVAILABLE');
    return value;
  }
  function samePayment(next: PoliceRow, current: PoliceRow) {
    if (next.id !== current.id || next.passportId !== current.passportId || next.passportNo !== current.passportNo || next.amountMinor !== POLICE_FEE_MINOR || next.revision < current.revision) throw Error('INVALID_POLICE_RESPONSE');
    return next;
  }
  async function read(current?: PoliceRow) {
    if (!token || !validToken(token)) throw Error('LINK_UNAVAILABLE');
    const next = checkedPolicePaymentContext(await post('/api/police-clearance/payment-link', {token}));
    if (current) samePayment(next.payment, current);
    return next;
  }
  useEffect(() => {
    if (token === null) return;
    const abort = new AbortController(); controller.current = abort;
    let objectUrl: string | undefined;
    void (async () => {
      try {
        const next = await read(); if (abort.signal.aborted) return;
        setContext(next); setError(''); setBusy(null);
        if (!next.photoAvailable) return;
        try {
          const response = await send('/api/police-clearance/payment-link/photo', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({token}), cache: 'no-store', signal: abort.signal});
          if (!response.ok || !proofTypes.includes(response.headers.get('content-type')?.split(';')[0] ?? '')) return;
          const blob = await response.blob(); if (abort.signal.aborted || blob.size < 1 || blob.size > POLICE_CANONICAL_MAX_BYTES) return;
          objectUrl = URL.createObjectURL(blob); setPhoto(objectUrl);
        } catch { /* A missing portrait does not change this saved payment. */ }
      } catch { if (!abort.signal.aborted) {setError('LINK_UNAVAILABLE'); setBusy(null);} }
    })();
    return () => {abort.abort(); if (objectUrl) URL.revokeObjectURL(objectUrl);};
    // Each token owns a separate mounted payment and request identity.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, send]);
  async function refresh() {
    if (writing.current) return;
    writing.current = true; setBusy('load'); setError('');
    try {const next = await read(payment ?? undefined); if (!signal()?.aborted) setContext(next);}
    catch {if (!signal()?.aborted) setError('PAYMENT_UNAVAILABLE');}
    finally {writing.current = false; if (!signal()?.aborted) setBusy(null);}
  }
  const normalizedAmount = amount.replace(/[০-৯]/g, digit => String('০১২৩৪৫৬৭৮৯'.indexOf(digit))).replace(/,/g, '').trim();
  const amountMatches = /^10000(?:\.0{1,2})?$/.test(normalizedAmount);
  const amountMismatch = Boolean(amount.trim()) && !amountMatches;
  let normalizedReference = ''; try {normalizedReference = paymentReference(reference);} catch { /* Remains incomplete. */ }
  const ready = payment?.state === 'awaiting_proof' && amountMatches && normalizedReference && proof && qrLoaded && !qrFailed && !busy;
  async function chooseProof(input: HTMLInputElement) {
    if (writing.current) return;
    const file = input.files?.[0] ?? null; requestId.current = ''; setProof(null); setError('');
    if (!file) return;
    writing.current = true; setBusy('prepare');
    try {
      const prepared = await preparePoliceFile(file, {maxBytes: POLICE_PROOF_MAX_BYTES, allowPdf: false});
      if (!signal()?.aborted) setProof(prepared);
    } catch (cause) {
      input.value = '';
      if (!signal()?.aborted) setError(cause instanceof Error && cause.message !== 'POLICE_INVALID_FILE' ? cause.message : 'INVALID_PAYMENT_PROOF');
    } finally {writing.current = false; if (!signal()?.aborted) setBusy(null);}
  }
  async function submit() {
    if (!ready || !proof || !payment || !token || writing.current) return;
    writing.current = true; setBusy('submit'); setError(''); requestId.current ||= crypto.randomUUID();
    const body = new FormData(); body.set('token', token); body.set('requestId', requestId.current); body.set('file', proof); body.set('reference', normalizedReference); body.set('amount', '10000.00');
    try {
      const value = await post('/api/police-clearance/payment-link/proof', body);
      const next = samePayment(checkedPoliceRow(value.payment), payment);
      if (next.state === 'awaiting_proof') throw Error('PAYMENT_SUBMISSION_UNCONFIRMED');
      if (signal()?.aborted) return;
      setContext(current => current ? {...current, payment: next} : current); setProof(null); if (fileInput.current) fileInput.current.value = '';
    } catch (cause) {
      if (signal()?.aborted) return;
      // Resolve an uncertain POST by reading the same saved payment, never replaying it.
      try {const saved = await read(payment); if (saved.payment.state !== 'awaiting_proof') {setContext(saved); setProof(null); return;}} catch { /* Preserve the original error and retry key. */ }
      setError(cause instanceof Error ? cause.message : 'PAYMENT_UNAVAILABLE');
    } finally {writing.current = false; if (!signal()?.aborted) setBusy(null);}
  }
  async function receipt() {
    if (!token || payment?.state !== 'paid' || writing.current) return;
    writing.current = true; setBusy('receipt'); setError('');
    try {
      const response = await send('/api/police-clearance/payment-link/receipt', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({token}), cache: 'no-store', signal: signal()});
      if (!response.ok || response.headers.get('content-type')?.split(';')[0] !== 'application/pdf') throw Error();
      const blob = await response.blob(); if (!blob.size || signal()?.aborted) return;
      const url = URL.createObjectURL(blob), anchor = document.createElement('a'); anchor.href = url; anchor.download = `police-receipt-${payment.receiptNumber ?? payment.passportNo}.pdf`; anchor.click(); setTimeout(() => URL.revokeObjectURL(url), 30_000);
    } catch {if (!signal()?.aborted) setError('RECEIPT_UNAVAILABLE');}
    finally {writing.current = false; if (!signal()?.aborted) setBusy(null);}
  }
  const errorMessage = policeFileErrorMessage(error, language) ?? (error === 'INVALID_PAYMENT_PROOF' ? t('সঠিক পেমেন্টের স্ক্রিনশট বেছে নিন।', 'Choose a valid payment screenshot.')
    : error === 'LINK_UNAVAILABLE' ? t('পেমেন্ট লিংকটি পাওয়া যায়নি। দায়িত্বপ্রাপ্ত স্টাফের সঙ্গে যোগাযোগ করুন।', 'This payment link is unavailable. Contact your assigned staff.')
    : error === 'RECEIPT_UNAVAILABLE' ? t('রসিদটি এখন পাওয়া যায়নি। আবার চেষ্টা করুন।', 'The receipt is unavailable. Please retry.')
    : error === 'PAYMENT_EVIDENCE_ALREADY_USED' ? t('এই রেফারেন্স বা ছবি আগে ব্যবহার হয়েছে। সঠিক তথ্য দিন; আবার টাকা পাঠাবেন না।', 'This reference or screenshot was already used. Provide the correct evidence; do not pay again.')
    : t('জমা নিশ্চিত হয়নি। অবস্থা হালনাগাদ করুন; আবার টাকা পাঠাবেন না।', 'Submission was not confirmed. Refresh the status; do not pay again.'));

  return <div className={form.overlay} data-theme={theme}><div className={form.dialog} data-step="payment" data-company="alislah" data-role="Admin" lang={language} role={onClose ? 'dialog' : undefined} aria-modal={onClose ? true : undefined} aria-label={t('পুলিশ ক্লিয়ারেন্স পেমেন্ট', 'Police Clearance Payment')}>
    <header className={form.header}><span className={form.headerIcon}><ShieldCheck size={20}/></span><div><h2>{t('পুলিশ ক্লিয়ারেন্স পেমেন্ট', 'Police Clearance Payment')}</h2><small>AL ISLAH INTERNATIONAL</small></div><div className={form.headerActions}><button type="button" className={form.languageButton} onClick={() => setLanguage(language === 'en' ? 'bn' : 'en')}>{language === 'en' ? 'বাংলা' : 'EN'}</button>{onClose && <button type="button" className={form.closeButton} aria-label={t('বন্ধ করুন', 'Close')} onClick={onClose}><X size={19}/></button>}</div></header>
    <div className={form.body}><section className={form.payment} aria-busy={Boolean(busy)}>
      {!payment && busy === 'load' && <div className={form.paymentState} role="status"><Loader2 className={form.spinner} size={24}/><p>{t('পেমেন্টের তথ্য আনা হচ্ছে…', 'Loading payment details…')}</p></div>}
      {payment && <><div className={form.paymentSummary}><div className={form.paymentBill}><span><ShieldCheck size={20}/>{t('পুলিশ ক্লিয়ারেন্স ফি', 'Police Clearance Fee')}</span><strong>৳ {language === 'bn' ? '১০,০০০' : '10,000'}</strong></div><div className={form.paymentPerson}><div className={form.paymentPersonHead}><PaymentPassengerPhoto src={photo} className={form.paymentPhoto} language={language}/><div><small>{t('যাত্রীর তথ্য', 'Passenger details')}</small><strong>{payment.name}</strong></div></div><div className={form.paymentMeta}><div><BookOpen size={17}/><div><span>{t('পাসপোর্ট নম্বর', 'Passport number')}</span><strong>{payment.passportNo}</strong></div></div><div><UserRound size={17}/><div><span>{t('দায়িত্বপ্রাপ্ত স্টাফ', 'Assigned staff')}</span><strong>{payment.staff || '—'}</strong></div></div></div></div></div>
        {payment.state === 'awaiting_proof' ? <div className={form.qrCheckout}><div className={form.qrInstructions}><ScanLine size={20}/><div><strong>{t('উপরে দেখানো অঙ্কটিই পরিশোধ করুন', 'Pay the exact amount shown above')}</strong><p>{t('বিকাশ বা বাংলা QR সমর্থিত ব্যাংক অ্যাপ থেকে QR কোড স্ক্যান করে পেমেন্ট করুন।', 'Scan the QR code using bKash or a Bangla QR supported bank app to pay.')}</p></div></div><div className={form.qrVisual}>{!qrFailed ? <div className={form.qrFrame}><img src={context!.configuration.qrImageUrl} alt={t('পেমেন্টের বাংলা কিউআর কোড', 'Bangla QR payment code')} onLoad={() => setQrLoaded(true)} onError={() => {setQrFailed(true); setQrLoaded(false);}}/></div> : <div className={form.qrUnavailable}><LockKeyhole size={23}/><span>{t('পেমেন্ট কিউআর প্রস্তুত নয়', 'Payment QR unavailable')}</span></div>}<a className={form.qrPdfLink} href="/payment-assets/bank-details.html" target="_blank" rel="noopener noreferrer"><FileText size={12}/>{t('বাংলা QR কোড দেখুন', 'View Bangla QR Code')}</a></div><div className={form.qrFields}><div className={form.qrEntryRow}><label className={form.field} data-invalid={amountMismatch || undefined}><span>{t('পরিশোধের অঙ্ক', 'Amount to Pay')}<b className={form.required}>*</b></span><input name="payment_amount" type="text" inputMode="decimal" value={amount} required disabled={Boolean(busy) || qrFailed} placeholder="0.00" autoComplete="off" aria-invalid={amountMismatch || undefined} aria-describedby="police-payment-message" onChange={event => {setAmount(event.target.value); requestId.current = ''; setError('');}}/></label><label className={form.field}><span>{t('ট্রানজেকশন আইডি / রেফারেন্স', 'Transaction ID / Reference')}<b className={form.required}>*</b></span><input name="payment_reference" value={reference} required disabled={Boolean(busy) || qrFailed} maxLength={100} autoComplete="off" spellCheck={false} aria-describedby="police-payment-message" onChange={event => {setReference(event.target.value); requestId.current = ''; setError('');}}/></label></div><label className={form.proofUpload} aria-disabled={Boolean(busy) || qrFailed}><strong><Upload size={15}/>{t('পেমেন্টের স্ক্রিনশট', 'Payment screenshot')}<b className={form.required}>*</b></strong><span>{proof?.name || (busy === 'prepare' ? t('ছবি প্রস্তুত হচ্ছে…', 'Preparing image…') : t('স্ক্রিনশট বাছুন', 'Choose screenshot'))}</span><input ref={fileInput} name="payment_proof" type="file" required disabled={Boolean(busy) || qrFailed} accept={proofTypes.join(',')} aria-label={t('পেমেন্টের স্ক্রিনশট', 'Payment screenshot')} onChange={event => void chooseProof(event.currentTarget)}/></label><PoliceSelectedImage file={proof} language={language}/><button type="button" className={`${form.button} ${form.primary} ${form.qrSubmit}`} disabled={!ready} onClick={() => void submit()}>{busy === 'submit' ? <Loader2 className={form.spinner} size={15}/> : <ArrowRight size={15}/>} {busy === 'submit' ? t('জমা হচ্ছে…', 'Submitting…') : t('পেমেন্ট জমা দিন', 'Submit Payment')}</button><p className={form.paymentNotice} id="police-payment-message" data-error={amountMismatch || qrFailed || undefined}>{amountMismatch ? t('অঙ্কটি উপরের পুলিশ ক্লিয়ারেন্স ফি-এর সঙ্গে মিলতে হবে।', 'The amount must match the Police Clearance fee above.') : qrFailed ? t('কিউআর লোড হয়নি। পেমেন্ট পাঠাবেন না; আবার চেষ্টা করুন।', 'The QR did not load. Do not pay; retry.') : t('অঙ্ক মিলিয়ে রেফারেন্স ও স্ক্রিনশট দিন।', 'Match the amount and provide a reference and screenshot.')}</p></div></div>
          : <div className={form.paymentState} role="status"><span className={form.paymentStateIcon}>{payment.state === 'paid' ? <Check size={23}/> : <Clock3 size={23}/>}</span><h3>{payment.state === 'paid' ? t('পেমেন্ট সম্পূর্ণ', 'Payment completed') : t('মাস্টারের যাচাইয়ের অপেক্ষায়', 'Awaiting Master confirmation')}</h3><p>{payment.state === 'paid' ? t('পেমেন্ট যাচাই হয়েছে। রসিদ পাওয়া যাবে।', 'Payment has been verified. Your receipt is available.') : t('পেমেন্টের তথ্য জমা হয়েছে। মাস্টার যাচাই করার পর রসিদ পাওয়া যাবে।', 'Payment details have been submitted. The receipt becomes available after Master verification.')}</p><div className={form.paymentActions}><button type="button" className={form.button} disabled={payment.state !== 'paid' || Boolean(busy)} onClick={() => void receipt()}>{payment.state === 'paid' ? <ReceiptText size={14}/> : <LockKeyhole size={14}/>} {t('পেমেন্ট রসিদ', 'Payment receipt')}</button><button type="button" className={form.button} disabled={Boolean(busy)} onClick={() => void refresh()}><RefreshCw size={14}/>{t('অবস্থা হালনাগাদ', 'Refresh status')}</button></div>{payment.state === 'paid' && payment.workflowState === 'documents' && <p><strong>{t('প্রয়োজনীয় নথি', 'Documents required')}</strong><br/>{t('এনআইডি / ভোটার আইডির ছবি, নাগরিকত্ব সনদ, বিদ্যুৎ বিলের কপি।', 'NID / voter ID image, citizenship certificate, electricity bill copy.')}</p>}</div>}
      </>}
      {error && <p className={form.error} role="alert"><AlertCircle size={15}/>{errorMessage}</p>}
      {(!payment || qrFailed || error) && busy !== 'load' && <div className={form.paymentActions}><button type="button" className={form.button} disabled={Boolean(busy)} onClick={() => {if (qrFailed) {setQrFailed(false); setQrLoaded(false);} void refresh();}}><RefreshCw size={14}/>{t('আবার চেষ্টা করুন', 'Retry')}</button></div>}
    </section>{payment?.state === 'paid' && token && <div className={form.paymentActions}><a className={`${form.button} ${form.primary}`} href={`/police-clearance/documents#token=${encodeURIComponent(token)}`}><FileText size={14}/>{payment.workflowState === 'completed' ? t('ক্লিয়ারেন্স কপি', 'Clearance copy') : payment.workflowState === 'documents' ? t('নথি জমা দিন', 'Submit documents') : t('নথি দেখুন', 'View documents')}</a></div>}</div><footer className={form.footer}>{onClose && <button type="button" className={form.button} onClick={onClose}>{t('বন্ধ করুন', 'Close')}</button>}<span className={form.paymentNotice}>{t('পুলিশ ক্লিয়ারেন্স পেমেন্ট', 'Police Clearance Payment')}</span></footer>
  </div></div>;
}

export default PolicePaymentLink;
