'use client';
/* eslint-disable @next/next/no-img-element -- The protected payment-proof URL must use the viewer's session directly. */

import {useEffect, useRef, useState} from 'react';
import {Check, FileText, Loader2, X} from 'lucide-react';
import {useCompanyAdminLanguage} from '@/components/company-admin/CompanyAdminPreferences';
import {useTheme} from '@/components/theme/ThemeProvider';
import {checkedPoliceRow, checkedPoliceSnapshot, type PolicePassport, type PoliceRow, type PoliceSnapshot} from '@/lib/police-clearance/model';
import PolicePaymentLink from './PolicePaymentLink';
import PoliceDocumentsLink from './PoliceDocumentsLink';
import placement from '@/components/passports/TakamolStartPlacement.module.css';
import workflow from '@/components/passports/connected-workflow.module.css';
import dialogStyle from '@/components/workflow/workflow-dialog.module.css';
import s from './police-clearance.module.css';

type Props = {country?: string; send?: typeof fetch; initiallyOpen?: boolean};
const transport: typeof fetch = (url, init) => fetch(url, init);
type DialogState = {kind: 'add'} | {kind: 'review'; row: PoliceRow} | null;

export function PoliceClearanceSection({country = 'Saudi Arabia', send = transport, initiallyOpen = false}: Props) {
  return <PoliceClearanceContent key={country} country={country} send={send} initiallyOpen={initiallyOpen}/>;
}

function PoliceClearanceContent({country, send, initiallyOpen}: Required<Props>) {
  const {language} = useCompanyAdminLanguage(), {theme} = useTheme();
  const t = (bn: string, en: string) => language === 'bn' ? bn : en;
  const [open, setOpen] = useState(initiallyOpen), [snapshot, setSnapshot] = useState<PoliceSnapshot | null>(null);
  const [busy, setBusy] = useState(true), [error, setError] = useState(''), [dialogError, setDialogError] = useState('');
  const [history, setHistory] = useState(false), [documentsCase, setDocumentsCase] = useState<string | null>(null);
  const [dialog, setDialog] = useState<DialogState>(null), [passportNo, setPassportNo] = useState(''), [passport, setPassport] = useState<PolicePassport | null>(null), [lookedUp, setLookedUp] = useState(false);
  const [paymentToken, setPaymentToken] = useState<string | null>(null), [proofLoaded, setProofLoaded] = useState(false), [reviewed, setReviewed] = useState(false);
  const nativeDialog = useRef<HTMLDialogElement>(null), controllers = useRef(new Set<AbortController>()), working = useRef(false), requestId = useRef(''), mounted = useRef(true);
  useEffect(() => {const pending = controllers.current; mounted.current = true; return () => {mounted.current = false; for (const controller of pending) controller.abort();};}, []);
  async function request(path: string, body?: Record<string, unknown>) {
    const controller = new AbortController(); controllers.current.add(controller);
    try {
      const response = await send(path, {method: body ? 'POST' : 'GET', credentials: 'same-origin', cache: 'no-store', signal: controller.signal, ...(body ? {headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)} : {})});
      const value = await response.json();
      if (!response.ok) throw Error(typeof value?.error === 'string' ? value.error : 'POLICE_UNAVAILABLE');
      if (controller.signal.aborted) throw new DOMException('Aborted', 'AbortError');
      return value;
    } finally {controllers.current.delete(controller);}
  }
  async function readSnapshot() {
    const next = checkedPoliceSnapshot(await request(`/api/police-clearance?country=${encodeURIComponent(country)}`));
    if (next.country !== country) throw Error('INVALID_POLICE_RESPONSE');
    if (mounted.current) setSnapshot(next);
    return next;
  }
  async function load() {
    if (working.current) return;
    working.current = true; setBusy(true); setError('');
    try {await readSnapshot();} catch {if (mounted.current) setError(t('তথ্য আনা যায়নি। আবার চেষ্টা করুন।', 'Records could not be loaded. Please retry.'));}
    finally {working.current = false; if (mounted.current) setBusy(false);}
  }
  useEffect(() => {
    // Own the initial read separately so Strict Mode's cancelled first read cannot
    // suppress its replacement, or publish a stale result after country changes.
    const controller = new AbortController();
    void (async () => {
      try {
        const response = await send(`/api/police-clearance?country=${encodeURIComponent(country)}`, {credentials: 'same-origin', cache: 'no-store', signal: controller.signal});
        const value = await response.json();
        if (!response.ok) throw Error('POLICE_UNAVAILABLE');
        const next = checkedPoliceSnapshot(value); if (next.country !== country) throw Error('INVALID_POLICE_RESPONSE');
        if (!controller.signal.aborted) {setSnapshot(next); setError('');}
      } catch {if (!controller.signal.aborted) setError(t('তথ্য আনা যায়নি। আবার চেষ্টা করুন।', 'Records could not be loaded. Please retry.'));}
      finally {if (!controller.signal.aborted) setBusy(false);}
    })();
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [country, send]);
  useEffect(() => {if (dialog && nativeDialog.current && !nativeDialog.current.open) nativeDialog.current.showModal();}, [dialog]);
  function closeDialog() {if (working.current) return; nativeDialog.current?.close(); setDialog(null); setDialogError('');}
  function openAdd() {
    if (!snapshot?.canAdd || busy) return;
    setPassportNo(''); setPassport(null); setLookedUp(false); setDialogError(''); requestId.current = ''; setDialog({kind: 'add'});
  }
  function openReview(row: PoliceRow) {
    if (!snapshot?.canApprove || row.state !== 'pending' || !row.proofId || busy) return;
    setProofLoaded(false); setReviewed(false); setDialogError(''); requestId.current = ''; setDialog({kind: 'review', row});
  }
  async function lookup() {
    if (working.current || !passportNo.trim()) return;
    working.current = true; setBusy(true); setDialogError(''); setPassport(null); setLookedUp(false); requestId.current = '';
    try {
      const query = passportNo.trim().toUpperCase();
      const value = await request(`/api/police-clearance/passport?passportNo=${encodeURIComponent(query)}`);
      const candidate = value.passport as PolicePassport | null;
      if (candidate !== null && (!candidate || !Number.isSafeInteger(candidate.passportId) || candidate.passportId < 1 || typeof candidate.name !== 'string' || !candidate.name || typeof candidate.passportNo !== 'string' || candidate.passportNo.toUpperCase() !== query || typeof candidate.country !== 'string' || !(candidate.staff === null || typeof candidate.staff === 'string') || typeof candidate.alreadyAdded !== 'boolean' || !(candidate.jobId === null || typeof candidate.jobId === 'string'))) throw Error('INVALID_POLICE_RESPONSE');
      if (mounted.current) {setPassport(candidate); setLookedUp(true);}
    } catch {if (mounted.current) setDialogError(t('পাসপোর্টটি পাওয়া যায়নি। নম্বরটি দেখে আবার চেষ্টা করুন।', 'The passport lookup failed. Check the number and retry.'));}
    finally {working.current = false; if (mounted.current) setBusy(false);}
  }
  async function add() {
    if (!passport || passport.alreadyAdded || !snapshot?.canAdd || working.current) return;
    working.current = true; setBusy(true); setDialogError(''); requestId.current ||= crypto.randomUUID();
    const selected = passport;
    try {
      const value = await request('/api/police-clearance', {action: 'add', passportId: selected.passportId, requestId: requestId.current});
      const row = checkedPoliceRow(value.row);
      if (row.passportId !== selected.passportId || row.passportNo !== selected.passportNo) throw Error('INVALID_POLICE_RESPONSE');
      if (!mounted.current) return;
      setSnapshot(current => current ? {...current, rows: [row, ...current.rows.filter(item => item.id !== row.id)]} : current);
      nativeDialog.current?.close(); setDialog(null); setOpen(true);
    } catch {
      if (!mounted.current) return;
      // A retry reads the same passport's saved case; it does not replay the add.
      try {const saved = await readSnapshot(); if (saved.rows.some(row => row.passportId === selected.passportId && row.passportNo === selected.passportNo)) {nativeDialog.current?.close(); setDialog(null); setOpen(true); return;}} catch { /* Keep the request ID for a later explicit retry. */ }
      if (mounted.current) setDialogError(t('যোগ করা নিশ্চিত হয়নি। অবস্থা হালনাগাদ করে দেখুন।', 'Adding was not confirmed. Refresh and check the saved records.'));
    } finally {working.current = false; if (mounted.current) setBusy(false);}
  }
  async function openPayment(row: PoliceRow) {
    if (working.current || row.state === 'paid') return;
    working.current = true; setBusy(true); setError('');
    try {
      const value = await request(`/api/police-clearance/${encodeURIComponent(row.id)}/payment-link`, {});
      if (typeof value.token !== 'string' || !/^[a-f0-9]{64}$/i.test(value.token)) throw Error('INVALID_POLICE_RESPONSE');
      if (mounted.current) setPaymentToken(value.token);
    } catch {if (mounted.current) setError(t('পেমেন্ট ফর্ম খোলা যায়নি। আবার চেষ্টা করুন।', 'The payment form could not be opened. Please retry.'));}
    finally {working.current = false; if (mounted.current) setBusy(false);}
  }
  async function approve() {
    if (dialog?.kind !== 'review' || !snapshot?.canApprove || !proofLoaded || !reviewed || working.current) return;
    const current = dialog.row;
    if (current.state !== 'pending' || !current.proofId) return;
    working.current = true; setBusy(true); setDialogError(''); requestId.current ||= crypto.randomUUID();
    try {
      const value = await request(`/api/police-clearance/${encodeURIComponent(current.id)}/approve`, {requestId: requestId.current, revision: current.revision});
      const row = checkedPoliceRow(value.row);
      if (row.id !== current.id || row.passportId !== current.passportId || row.passportNo !== current.passportNo || row.state !== 'paid' || row.proofId !== current.proofId || row.revision <= current.revision) throw Error('INVALID_POLICE_RESPONSE');
      if (!mounted.current) return;
      setSnapshot(saved => saved ? {...saved, rows: saved.rows.map(item => item.id === row.id ? row : item)} : saved); nativeDialog.current?.close(); setDialog(null);
    } catch {
      if (!mounted.current) return;
      try {const saved = await readSnapshot(); const row = saved.rows.find(item => item.id === current.id && item.passportId === current.passportId); if (row?.state === 'paid') {nativeDialog.current?.close(); setDialog(null); return;}} catch { /* No optimistic paid state. */ }
      if (mounted.current) setDialogError(t('নিশ্চিত করা যায়নি। ফর্ম বন্ধ করে নতুন অবস্থা দেখুন।', 'Confirmation was not completed. Close the form and refresh the saved status.'));
    } finally {working.current = false; if (mounted.current) setBusy(false);}
  }
  const stateLabel = (row: PoliceRow) => row.workflowState === 'completed' ? t('সম্পন্ন', 'Completed') : row.workflowState === 'processing' ? t('কাজ চলছে', 'In Processing') : row.workflowState === 'group_queue' ? row.groupState === 'attention' ? t('পাঠানো নিশ্চিত হয়নি', 'Sending needs attention') : t('গ্রুপে পাঠানোর অপেক্ষায়', 'Group submission pending') : row.state === 'paid' ? t('প্রয়োজনীয় নথি', 'Documents required') : row.state === 'pending' ? t('পেমেন্ট যাচাই বাকি', 'Payment verification pending') : t('পেমেন্ট বাকি', 'Payment pending');
  const allRows = snapshot?.rows ?? [];
  const activeRows = allRows.filter(row => row.workflowState !== 'completed');
  const completedRows = allRows.filter(row => row.workflowState === 'completed');
  const visible = history ? completedRows : activeRows;
  const money = language === 'bn' ? '১০,০০০' : '10,000';

  return <><details className={workflow.section} open={open} onToggle={event => setOpen(event.currentTarget.open)}><summary><strong>{t('পুলিশ ক্লিয়ারেন্স', 'Police Clearance')}<small>AL ISLAH</small></strong><span>{snapshot ? activeRows.length : '—'}</span></summary>
    {error && <p className={workflow.message} role="alert">{error} <button type="button" disabled={busy} onClick={() => void load()}>{t('আবার চেষ্টা করুন', 'Retry')}</button></p>}
    {!snapshot && busy && <p className={workflow.message} role="status">{t('তথ্য আনা হচ্ছে…', 'Loading records…')}</p>}
    {snapshot && <div className={workflow.tableWrap}><table className={placement.table}><thead className={workflow.workflowTableHead} data-workflow-header="takamol"><tr><th>{t('যাত্রীর নাম', 'Passenger name')}</th><th>{t('পাসপোর্ট নম্বর', 'Passport number')}</th><th>{t('স্টাফ', 'Staff')}</th><th>{t('অবস্থা', 'Status')}</th><th className={placement.action}><div className={placement.heading}><span>{t('কাজ', 'Action')}</span>{snapshot.canAdd && !history && <button type="button" disabled={busy} onClick={openAdd}>{t('+ পুলিশ ক্লিয়ারেন্স শুরু করুন', '+ Start Police Clearance')}</button>}</div></th></tr></thead><tbody>{!visible.length && <tr><td colSpan={5} className={workflow.message}>{history ? t('এখনো সম্পন্ন কোনো রেকর্ড নেই।', 'No completed records yet.') : t('এখনো কোনো যাত্রী নেই।', 'No records yet.')}</td></tr>}{visible.map(row => <tr key={row.id} className={workflow.takamolRow}><td data-label={t('যাত্রীর নাম', 'Passenger name')}><strong>{row.name}</strong></td><td data-label={t('পাসপোর্ট নম্বর', 'Passport number')}>{row.passportNo}</td><td data-label={t('স্টাফ', 'Staff')}>{row.staff || '—'}</td><td data-label={t('অবস্থা', 'Status')}><span className={`${workflow.status} ${workflow.workflowStatus}`} data-tone={row.workflowState === 'completed' ? 'green' : row.workflowState === 'processing' ? 'blue' : row.workflowState === 'group_queue' ? 'cyan' : row.state === 'paid' ? 'teal' : row.state === 'pending' ? 'violet' : 'orange'}>{stateLabel(row)}</span></td><td data-label={t('কাজ', 'Action')}><div className={workflow.takamolActions}>{row.state === 'awaiting_proof' && <button type="button" disabled={busy} onClick={() => void openPayment(row)}>{t('পেমেন্ট করুন', 'Pay now')}</button>}{row.state === 'pending' && <>{snapshot.canApprove && <button type="button" disabled={busy || !row.proofId} onClick={() => openReview(row)}>{t('পেমেন্ট যাচাই', 'Review payment')}</button>}<button type="button" disabled={busy} onClick={() => void openPayment(row)}>{t('পেমেন্ট দেখুন', 'View payment')}</button></>}{row.state === 'paid' && <><button type="button" disabled={busy} onClick={() => setDocumentsCase(row.id)}>{row.workflowState === 'completed' ? t('ক্লিয়ারেন্স কপি', 'Clearance copy') : row.workflowState === 'processing' ? t('ক্লিয়ারেন্স আপলোড', 'Clearance upload') : t('নথি', 'Documents')}</button><a href={`/api/police-clearance/${encodeURIComponent(row.id)}/receipt`} target="_blank" rel="noopener noreferrer">{t('রসিদ', 'Receipt')}</a></>}</div></td></tr>)}</tbody></table></div>}
    {snapshot && <div className={s.history}><button type="button" disabled={busy} onClick={() => setHistory(!history)}>{history ? t('চলমান কাজে ফিরুন', 'Back to active') : `${t('ইতিহাস', 'History')} (${completedRows.length})`}</button></div>}
  </details>
  {dialog && <dialog ref={nativeDialog} className={dialogStyle.dialog} data-theme={theme} aria-labelledby="police-dialog-title" onCancel={event => {event.preventDefault(); closeDialog();}} onClose={() => {if (!working.current) setDialog(null);}}><form onSubmit={event => {event.preventDefault(); if (dialog.kind === 'add') void lookup();}}><header className={dialogStyle.header}><h2 id="police-dialog-title">{dialog.kind === 'add' ? t('পুলিশ ক্লিয়ারেন্স শুরু করুন', 'Start Police Clearance') : t('পেমেন্ট যাচাই', 'Review payment')}</h2><button type="button" className={dialogStyle.close} aria-label={t('বন্ধ করুন', 'Close')} disabled={busy} onClick={closeDialog}><X size={16}/></button></header><div className={dialogStyle.body}>
    {dialog.kind === 'add' ? <><label>{t('পাসপোর্ট নম্বর', 'Passport number')}<input value={passportNo} maxLength={24} autoComplete="off" disabled={busy} onChange={event => {setPassportNo(event.target.value); setPassport(null); setLookedUp(false); requestId.current = '';}} placeholder={t('পাসপোর্ট নম্বর লিখুন', 'Enter passport number')} autoCapitalize="characters" spellCheck={false}/></label><button type="submit"  disabled={busy || !passportNo.trim()}>{t('যাত্রী খুঁজুন', 'Find passenger')}</button>{passport && <><div className={dialogStyle.identity}><strong>{passport.name}</strong><p className={dialogStyle.passport}><span>{t('পাসপোর্ট', 'Passport')}</span><b>{passport.passportNo}</b></p><p>{passport.staff || t('স্টাফ নেই', 'No assigned staff')} · {passport.country}</p></div>{passport.alreadyAdded && <p className={dialogStyle.notice}>{t('এই যাত্রী ইতিমধ্যে পুলিশ ক্লিয়ারেন্সে যুক্ত আছেন।', 'This passenger has already been added to Police Clearance.')}</p>}</>}{lookedUp && !passport && <p className={dialogStyle.notice}>{t('এই পাসপোর্টটি আল ইসলাহর তালিকায় নেই।', 'This passport is not in the AL ISLAH list.')}</p>}</>
      : <><div className={dialogStyle.identity}><strong>{dialog.row.name}</strong><p className={dialogStyle.passport}><span>{t('পাসপোর্ট', 'Passport')}</span><b>{dialog.row.passportNo}</b></p><p>{dialog.row.staff || '—'}</p></div><div className={s.fee}><span>{t('জমা দেওয়া পেমেন্ট', 'Submitted payment')}</span><strong>৳ {money}</strong></div><p className={dialogStyle.notice}>{t('রেফারেন্স', 'Reference')}: <strong>{dialog.row.reference || '—'}</strong></p><a className={s.proofLink} href={`/api/police-clearance/${encodeURIComponent(dialog.row.id)}/proof`} target="_blank" rel="noopener noreferrer"><FileText size={14}/>{t('মূল স্ক্রিনশট খুলুন', 'Open original screenshot')}</a><img key={dialog.row.proofId} className={s.proof} src={`/api/police-clearance/${encodeURIComponent(dialog.row.id)}/proof`} alt={t('জমা দেওয়া পেমেন্টের স্ক্রিনশট', 'Submitted payment screenshot')} onLoad={() => setProofLoaded(true)} onError={() => {setProofLoaded(false); setDialogError(t('স্ক্রিনশট খোলা যায়নি। এখন নিশ্চিত করা যাবে না।', 'The screenshot could not be opened. Confirmation is unavailable.'));}}/><label className={s.reviewCheck}><input type="checkbox" checked={reviewed} disabled={!proofLoaded || busy} onChange={event => setReviewed(event.target.checked)}/><span>{t('জমা দেওয়া অঙ্ক, রেফারেন্স ও স্ক্রিনশট মিলিয়েছি।', 'I have checked the amount, reference and screenshot.')}</span></label></>}
    {dialogError && <p className={dialogStyle.error} role="alert">{dialogError}</p>}
  </div><footer className={dialogStyle.footer}><button type="button" disabled={busy} onClick={closeDialog}>{t('বাতিল', 'Cancel')}</button>{dialog.kind === 'add' ? <button type="button" disabled={busy || !passport || passport.alreadyAdded || !snapshot?.canAdd} onClick={() => void add()}>{busy ? <Loader2 size={13} className={s.spinner}/> : null} {t('পুলিশ ক্লিয়ারেন্সে যোগ করুন', 'Add to Police Clearance')}</button> : <button type="button" disabled={busy || !proofLoaded || !reviewed || !snapshot?.canApprove} onClick={() => void approve()}>{busy ? <Loader2 size={13} className={s.spinner}/> : <Check size={13}/>} {t('পেমেন্ট নিশ্চিত করুন', 'Confirm payment')}</button>}</footer></form></dialog>}
  {documentsCase && <PoliceDocumentsLink caseId={documentsCase} initialLanguage={language === 'bn' ? 'bn' : 'en'} send={send} onClose={() => {setDocumentsCase(null); void load();}}/>}
  {paymentToken && <PolicePaymentLink token={paymentToken} initialLanguage={language === 'bn' ? 'bn' : 'en'} send={send} onClose={() => {setPaymentToken(null); void load();}}/>}
  </>;
}

export default PoliceClearanceSection;
