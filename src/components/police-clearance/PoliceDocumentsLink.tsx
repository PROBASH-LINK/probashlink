'use client';

import {useEffect, useRef, useState} from 'react';
import {AlertCircle, Check, Clock3, FileText, Loader2, RefreshCw, Send, ShieldCheck, Upload, X} from 'lucide-react';
import {useTheme} from '@/components/theme/ThemeProvider';
import {checkedPoliceDocumentContext, checkedPoliceRow, POLICE_DOCUMENT_MAX_BYTES, POLICE_DOCUMENT_MIMES, type PoliceDocument, type PoliceDocumentContext, type PoliceRow} from '@/lib/police-clearance/model';
import form from '@/components/passport-reader/passport-reader-registration.module.css';
import s from './police-documents.module.css';
import {preparePoliceFile, policeFileErrorMessage} from './prepare-police-file';
import PoliceSelectedImage from './PoliceSelectedImage';

type Language = 'en' | 'bn';
type Kind = 'national_id' | 'citizenship_certificate' | 'electricity_bill';
type Props = {caseId?: string; token?: string; initialLanguage?: Language; onClose?: () => void; send?: typeof fetch};
const transport: typeof fetch = (url, init) => fetch(url, init);
const kinds: Kind[] = ['national_id', 'citizenship_certificate', 'electricity_bill'];
const labels: Record<Kind, [string, string]> = {
  national_id: ['এনআইডি / ভোটার আইডি', 'NID / Voter ID'],
  citizenship_certificate: ['নাগরিকত্ব সনদ', 'Citizenship certificate'],
  electricity_bill: ['বিদ্যুৎ বিল', 'Electricity bill'],
};
const validCase = (value: string) => /^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(value);

/** The public token and authenticated staff/Master page share one document form. */
export function PoliceDocumentsLink({caseId, token, initialLanguage = 'en', onClose, send = transport}: Props) {
  const [address, setAddress] = useState<{caseId?: string; token?: string} | null>(null);
  useEffect(() => {
    if (caseId !== undefined || token !== undefined) return;
    const read = () => {
      const linkToken = new URLSearchParams(window.location.hash.slice(1)).get('token');
      setAddress(linkToken ? {token: linkToken} : {caseId: new URLSearchParams(window.location.search).get('case') ?? ''});
    };
    read(); window.addEventListener('hashchange', read);
    return () => window.removeEventListener('hashchange', read);
  }, [caseId, token]);
  const target = caseId !== undefined || token !== undefined ? {caseId, token} : address;
  return <PoliceDocumentsContent key={target?.token ?? target?.caseId ?? 'loading'} target={target} initialLanguage={initialLanguage} onClose={onClose} send={send}/>;
}

function PoliceDocumentsContent({target, initialLanguage, onClose, send}: {target: {caseId?: string; token?: string} | null; initialLanguage: Language; onClose?: () => void; send: typeof fetch}) {
  const {theme} = useTheme();
  const [language, setLanguage] = useState<Language>(initialLanguage), [context, setContext] = useState<PoliceDocumentContext | null>(null);
  const [busy, setBusy] = useState<string | null>('load'), [error, setError] = useState(''), [notice, setNotice] = useState('');
  const [files, setFiles] = useState<Partial<Record<Kind, File>>>({}), [finalFile, setFinalFile] = useState<File | null>(null), [startPrompt, setStartPrompt] = useState(false);
  const abort = useRef<AbortController | null>(null), working = useRef(false), requestIds = useRef<Record<string, string>>({});
  const t = (bn: string, en: string) => language === 'bn' ? bn : en;
  const publicMode = Boolean(target?.token), payment = context?.payment;
  const title = (kind: Kind) => t(...labels[kind]);
  const activeSignal = () => abort.current?.signal;
  const validTarget = () => Boolean(target && (publicMode ? /^[a-f0-9]{64}$/i.test(target.token ?? '') : validCase(target.caseId ?? '')));
  const casePath = target?.caseId ? `/api/police-clearance/${encodeURIComponent(target.caseId)}` : '';
  async function json(path: string, body?: Record<string, unknown> | FormData) {
    const response = await send(path, {method: body ? 'POST' : 'GET', credentials: 'same-origin', cache: 'no-store', signal: activeSignal(), ...(body instanceof FormData ? {body} : body ? {headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)} : {})});
    const value = await response.json();
    if (!response.ok) throw Error(typeof value?.error === 'string' ? value.error : 'DOCUMENTS_UNAVAILABLE');
    return value;
  }
  function sameCase(next: PoliceRow, previous?: PoliceRow) {
    if ((!publicMode && next.id !== target?.caseId) || previous && (next.id !== previous.id || next.passportId !== previous.passportId || next.passportNo !== previous.passportNo || next.revision < previous.revision)) throw Error('INVALID_POLICE_RESPONSE');
    return next;
  }
  async function read(previous?: PoliceRow) {
    if (!validTarget()) throw Error('LINK_UNAVAILABLE');
    const next = checkedPoliceDocumentContext(await json(publicMode ? '/api/police-clearance/document-link' : `${casePath}/documents`, publicMode ? {token: target!.token} : undefined));
    sameCase(next.payment, previous); return next;
  }
  useEffect(() => {
    if (!target) return;
    const controller = new AbortController(); abort.current = controller;
    void read().then(next => {if (!controller.signal.aborted) {setContext(next); setError('');}}).catch(() => {if (!controller.signal.aborted) setError('LINK_UNAVAILABLE');}).finally(() => {if (!controller.signal.aborted) setBusy(null);});
    return () => controller.abort();
    // Each token/case is mounted separately; no context crosses case identities.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target?.token, target?.caseId, send]);
  async function refresh() {
    if (working.current) return;
    working.current = true; setBusy('load'); setError(''); setNotice('');
    try {const next = await read(payment); if (!activeSignal()?.aborted) setContext(next);}
    catch {if (!activeSignal()?.aborted) setError('DOCUMENTS_UNAVAILABLE');}
    finally {working.current = false; if (!activeSignal()?.aborted) setBusy(null);}
  }
  async function choose(input: HTMLInputElement, kind: Kind | 'clearance') {
    if (working.current) return;
    const file = input.files?.[0] ?? null; setError(''); setNotice(''); delete requestIds.current[kind];
    const saveSelection = (selected: File | null) => {
      if (kind === 'clearance') setFinalFile(selected);
      else setFiles(current => {const next = {...current}; if (selected) next[kind] = selected; else delete next[kind]; return next;});
    };
    saveSelection(null); if (!file) return;
    working.current = true; setBusy(`prepare:${kind}`);
    try {
      const prepared = await preparePoliceFile(file, {maxBytes: POLICE_DOCUMENT_MAX_BYTES, allowPdf: true});
      if (!activeSignal()?.aborted) saveSelection(prepared);
    } catch (cause) {
      input.value = '';
      if (!activeSignal()?.aborted) setError(cause instanceof Error ? cause.message : 'INVALID_DOCUMENT');
    } finally {working.current = false; if (!activeSignal()?.aborted) setBusy(null);}
  }
  async function upload(kind: Kind) {
    const file = files[kind]; if (!file || !payment || !context?.permissions.canUpload || working.current) return;
    working.current = true; setBusy(kind); setError(''); setNotice(''); requestIds.current[kind] ||= crypto.randomUUID();
    const body = new FormData(); body.set('requestId', requestIds.current[kind]); body.set('kind', kind); body.set('file', file); if (publicMode) body.set('token', target!.token!);
    try {
      const next = checkedPoliceDocumentContext(await json(publicMode ? '/api/police-clearance/document-link/upload' : `${casePath}/documents`, body));
      sameCase(next.payment, payment); if (activeSignal()?.aborted) return;
      setContext(next); setFiles(current => {const copy = {...current}; delete copy[kind]; return copy;}); setNotice(t('নথি জমা হয়েছে।', 'Document saved.'));
    } catch {
      if (activeSignal()?.aborted) return;
      try {const saved = await read(payment); setContext(saved);} catch { /* Retain the same request identity for an explicit retry. */ }
      setError('UPLOAD_UNCONFIRMED');
    } finally {working.current = false; if (!activeSignal()?.aborted) setBusy(null);}
  }
  async function openFile(file: PoliceDocument) {
    if (working.current) return;
    working.current = true; setBusy(`file:${file.id}`); setError('');
    try {
      const response = await send(publicMode ? '/api/police-clearance/document-link/file' : `${casePath}/documents/${encodeURIComponent(file.id)}`, {method: publicMode ? 'POST' : 'GET', credentials: 'same-origin', cache: 'no-store', signal: activeSignal(), ...(publicMode ? {headers: {'Content-Type': 'application/json'}, body: JSON.stringify({token: target!.token, documentId: file.id})} : {})});
      const mime = response.headers.get('content-type')?.split(';')[0] ?? '';
      if (!response.ok || !(POLICE_DOCUMENT_MIMES as readonly string[]).includes(mime)) throw Error();
      const blob = await response.blob(); if (!blob.size || activeSignal()?.aborted) return;
      const url = URL.createObjectURL(blob), anchor = document.createElement('a'); anchor.href = url; anchor.download = file.name; anchor.click(); setTimeout(() => URL.revokeObjectURL(url), 30_000);
    } catch {if (!activeSignal()?.aborted) setError('FILE_UNAVAILABLE');}
    finally {working.current = false; if (!activeSignal()?.aborted) setBusy(null);}
  }
  async function start() {
    if (!payment || publicMode || !context?.permissions.canStart || !startPrompt || working.current) return;
    working.current = true; setBusy('start'); setError(''); setNotice(''); requestIds.current.start ||= crypto.randomUUID();
    try {
      const result = await json(`${casePath}/start`, {requestId: requestIds.current.start, revision: payment.revision});
      const row = sameCase(checkedPoliceRow(result.row), payment);
      if (!['group_queue', 'processing'].includes(row.workflowState)) throw Error('START_UNCONFIRMED');
      const saved = await read(row); if (activeSignal()?.aborted) return;
      setContext(saved); setStartPrompt(false);
    } catch {
      if (activeSignal()?.aborted) return;
      try {const saved = await read(payment); setContext(saved); if (['group_queue', 'processing'].includes(saved.payment.workflowState)) {setStartPrompt(false); return;}} catch { /* A queued state is not guessed from a click. */ }
      setError('START_UNCONFIRMED');
    } finally {working.current = false; if (!activeSignal()?.aborted) setBusy(null);}
  }
  async function complete() {
    if (!finalFile || !payment || publicMode || !context?.permissions.canComplete || working.current) return;
    working.current = true; setBusy('complete'); setError(''); setNotice(''); requestIds.current.clearance ||= crypto.randomUUID();
    const body = new FormData(); body.set('requestId', requestIds.current.clearance); body.set('revision', String(payment.revision)); body.set('file', finalFile);
    try {
      const result = await json(`${casePath}/complete`, body), row = sameCase(checkedPoliceRow(result.row), payment);
      if (row.workflowState !== 'completed' || !row.finalDocumentId) throw Error('COMPLETE_UNCONFIRMED');
      const saved = await read(row); if (activeSignal()?.aborted) return;
      setContext(saved); setFinalFile(null);
    } catch {
      if (activeSignal()?.aborted) return;
      try {const saved = await read(payment); setContext(saved); if (saved.payment.workflowState === 'completed') {setFinalFile(null); return;}} catch { /* Only the saved final certificate can complete the case. */ }
      setError('COMPLETE_UNCONFIRMED');
    } finally {working.current = false; if (!activeSignal()?.aborted) setBusy(null);}
  }
  const stage = !payment ? '' : payment.workflowState === 'completed' ? t('সম্পন্ন', 'Completed') : payment.workflowState === 'processing' ? t('কাজ চলছে', 'In Processing') : payment.workflowState === 'group_queue' ? payment.groupState === 'attention' ? t('পাঠানো নিশ্চিত হয়নি', 'Sending needs attention') : t('গ্রুপে পাঠানোর অপেক্ষায়', 'Waiting to send to group') : payment.state !== 'paid' ? t('পেমেন্ট নিশ্চিত হওয়া বাকি', 'Payment confirmation pending') : t('প্রয়োজনীয় নথি', 'Documents required');
  const errorMessage = policeFileErrorMessage(error, language) ?? (error === 'LINK_UNAVAILABLE' ? t('নথির লিংকটি পাওয়া যায়নি। দায়িত্বপ্রাপ্ত স্টাফের সঙ্গে যোগাযোগ করুন।', 'This document link is unavailable. Contact your assigned staff.') : error === 'INVALID_DOCUMENT' ? t('এই ফাইলটি নেওয়া যায়নি। একটি পরিষ্কার ছবি বা PDF বেছে নিন।', 'This file could not be accepted. Choose a clear image or PDF.') : error === 'UPLOAD_UNCONFIRMED' ? t('নথি জমা নিশ্চিত হয়নি। অবস্থা হালনাগাদ করে দেখুন।', 'The upload was not confirmed. Refresh the saved documents.') : error === 'FILE_UNAVAILABLE' ? t('নথি খোলা যায়নি। আবার চেষ্টা করুন।', 'The document could not be opened. Please retry.') : error === 'START_UNCONFIRMED' ? t('কাজ শুরুর অনুরোধ নিশ্চিত হয়নি। অবস্থা হালনাগাদ করুন।', 'The start-work request was not confirmed. Refresh the status.') : error === 'COMPLETE_UNCONFIRMED' ? t('শেষ করার তথ্য নিশ্চিত হয়নি। অবস্থা হালনাগাদ করুন।', 'Completion was not confirmed. Refresh the saved status.') : t('নথির সর্বশেষ অবস্থা পাওয়া যায়নি। আবার চেষ্টা করুন।', 'The latest document status is unavailable. Please retry.'));
  const finalDocument = context?.documents.find(document => document.kind === 'clearance');

  return <div className={form.overlay} data-theme={theme}><div className={`${form.dialog} ${s.frame}`} data-company="alislah" data-role="Admin" lang={language} role={onClose ? 'dialog' : undefined} aria-modal={onClose ? true : undefined} aria-label={t('পুলিশ ক্লিয়ারেন্সের নথি', 'Police Clearance Documents')}><header className={form.header}><span className={form.headerIcon}><ShieldCheck size={20}/></span><div><h2>{t('পুলিশ ক্লিয়ারেন্সের নথি', 'Police Clearance Documents')}</h2><small>AL ISLAH INTERNATIONAL</small></div><div className={form.headerActions}><button type="button" className={form.languageButton} onClick={() => setLanguage(language === 'en' ? 'bn' : 'en')}>{language === 'en' ? 'বাংলা' : 'EN'}</button>{onClose && <button type="button" className={form.closeButton} aria-label={t('বন্ধ করুন', 'Close')} onClick={onClose}><X size={19}/></button>}</div></header>
    <div className={`${form.body} ${s.body}`} aria-busy={Boolean(busy)}>{!context && busy === 'load' && <div className={s.loading} role="status"><Loader2 className={s.spinner} size={22}/>{t('নথির তথ্য আনা হচ্ছে…', 'Loading documents…')}</div>}
      {context && payment && <><div className={s.identity}><div><strong>{payment.name}</strong><span>{payment.passportNo}</span><small>{payment.staff || t('স্টাফ নেই', 'No assigned staff')}</small></div><span className={s.status} data-stage={payment.workflowState}>{stage}</span></div>
        <div className={s.existing}><span data-ready={context.existingFiles.passport}><Check size={14}/>{t('পাসপোর্ট কপি', 'Passport copy')}: {context.existingFiles.passport ? t('আগেই আছে', 'Already on file') : t('পাওয়া যায়নি', 'Unavailable')}</span><span data-ready={context.existingFiles.photo}><Check size={14}/>{t('ছবি', 'Photo')}: {context.existingFiles.photo ? t('আগেই আছে', 'Already on file') : t('পাওয়া যায়নি', 'Unavailable')}</span></div>
        <div className={s.documents}>{kinds.map(kind => {const saved = context.documents.find(document => document.kind === kind); return <section className={s.document} key={kind}><div className={s.documentHeading}><span className={s.documentIcon}>{saved ? <Check size={17}/> : <FileText size={17}/>}</span><div><h3>{title(kind)}</h3><small>{saved ? saved.name : t('ছবি অথবা PDF', 'Image or PDF')}</small></div>{saved && <button type="button" className={s.linkButton} disabled={Boolean(busy)} onClick={() => void openFile(saved)}>{t('খুলুন', 'Open')}</button>}</div>{context.permissions.canUpload && <div className={s.uploadRow}><label className={s.filePicker}><Upload size={14}/><span>{files[kind]?.name || (saved ? t('বদলাতে ফাইল বাছুন', 'Choose replacement') : t('ফাইল বাছুন', 'Choose file'))}</span><input key={`${kind}:${saved?.id ?? 'empty'}`} type="file" accept={POLICE_DOCUMENT_MIMES.join(',')} disabled={Boolean(busy)} aria-label={title(kind)} onChange={event => void choose(event.currentTarget, kind)}/></label><button type="button" disabled={!files[kind] || Boolean(busy)} onClick={() => void upload(kind)}>{busy === kind ? <Loader2 className={s.spinner} size={14}/> : <Upload size={14}/>} {t('জমা দিন', 'Upload')}</button></div>}<PoliceSelectedImage file={files[kind]} language={language}/></section>;})}</div>
        {payment.workflowState === 'group_queue' && <p className={s.notice} role="status"><Clock3 size={15}/>{payment.groupState === 'attention' ? t('গ্রুপে পাঠানো নিশ্চিত হয়নি। স্টাফের সঙ্গে যোগাযোগ করুন।', 'The group submission is unconfirmed. Contact your staff.') : t('নথিগুলো পুলিশ ক্লিয়ারেন্স গ্রুপে পাঠানোর অপেক্ষায় আছে।', 'The documents are waiting to be sent to the Police Clearance group.')}</p>}
        {context.permissions.canStart && !publicMode && <div className={s.start}>{startPrompt ? <><p>{t('সংরক্ষিত নথিগুলো পুলিশ ক্লিয়ারেন্স গ্রুপে পাঠিয়ে কাজ শুরু করবেন?', 'Send the saved documents to the Police Clearance group and start work?')}</p><div className={s.actions}><button type="button" disabled={Boolean(busy)} onClick={() => setStartPrompt(false)}>{t('বাতিল', 'Cancel')}</button><button type="button" className={s.primary} disabled={Boolean(busy)} onClick={() => void start()}>{busy === 'start' ? <Loader2 className={s.spinner} size={14}/> : <Send size={14}/>} {t('কাজ শুরু করুন', 'Start Work')}</button></div></> : <button type="button" className={s.primary} disabled={Boolean(busy)} onClick={() => setStartPrompt(true)}><Send size={14}/>{t('কাজ শুরু করুন', 'Start Work')}</button>}</div>}
        {context.permissions.canComplete && !publicMode && <section className={s.final}><h3>{t('পুলিশ ক্লিয়ারেন্স কপি', 'Police Clearance copy')}</h3><div className={s.uploadRow}><label className={s.filePicker}><Upload size={14}/><span>{finalFile?.name || t('ছবি অথবা PDF বাছুন', 'Choose image or PDF')}</span><input type="file" accept={POLICE_DOCUMENT_MIMES.join(',')} disabled={Boolean(busy)} onChange={event => void choose(event.currentTarget, 'clearance')} aria-label={t('পুলিশ ক্লিয়ারেন্স কপি', 'Police Clearance copy')}/></label><button type="button" className={s.primary} disabled={!finalFile || Boolean(busy)} onClick={() => void complete()}>{busy === 'complete' ? <Loader2 className={s.spinner} size={14}/> : <Check size={14}/>} {t('জমা দিন ও সম্পন্ন করুন', 'Submit & complete')}</button></div><PoliceSelectedImage file={finalFile} language={language}/><p>{t('কপিটি যাত্রী ও দায়িত্বপ্রাপ্ত স্টাফের কাছে পাঠানোর জন্য জমা হবে।', 'The copy will be submitted for sending to the passenger and assigned staff.')}</p></section>}
        {payment.workflowState === 'completed' && <section className={s.complete}><Check size={22}/><div><h3>{t('পুলিশ ক্লিয়ারেন্স সম্পন্ন', 'Police Clearance completed')}</h3><p>{t('তথ্য ইতিহাসে সংরক্ষিত আছে।', 'The record is retained in History.')}</p>{finalDocument && <button type="button" disabled={Boolean(busy)} onClick={() => void openFile(finalDocument)}><FileText size={14}/>{t('ক্লিয়ারেন্স কপি', 'Clearance copy')}</button>}</div></section>}
      </>}
      {busy?.startsWith('prepare:') && <p className={s.notice} role="status"><Loader2 className={s.spinner} size={15}/>{t('ছবি প্রস্তুত হচ্ছে…', 'Preparing image…')}</p>}{notice && <p className={s.notice} role="status"><Check size={15}/>{notice}</p>}{error && <p className={form.error} role="alert"><AlertCircle size={15}/>{errorMessage}</p>}
    </div><footer className={form.footer}>{onClose && <button type="button" className={form.button} onClick={onClose}>{t('বন্ধ করুন', 'Close')}</button>}<button type="button" className={form.button} disabled={Boolean(busy)} onClick={() => void refresh()}><RefreshCw size={14}/>{t('অবস্থা হালনাগাদ', 'Refresh status')}</button></footer>
  </div></div>;
}

export default PoliceDocumentsLink;
