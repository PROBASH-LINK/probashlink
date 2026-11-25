'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { ManagerAssignment, PartnerAssignment } from '@/lib/medical/assignment-types';
import type { PartnerProfile } from '@/lib/medical/partner-registry';
import AssignmentCenter from './AssignmentCenter';
import AssignmentBoard from './AssignmentBoard';
import board from './command-board.module.css';
import PartnerOffers from './PartnerOffers';
import { request, PartnerApiError, type Session } from './partner-api';
import { errorLabel } from './assignment-labels';
import { useMedicalPreferences } from '@/components/medical-ui/MedicalPreferences';
import styles from './partners.module.css';

type Result = {role:'manager'; rows:ManagerAssignment[]; checkedAt:number} | {role:'partner'; rows:PartnerAssignment[]; checkedAt:number};
interface Props {
  role:'manager'|'partner';
  expiresAt:string;
  profiles?:PartnerProfile[];
  exceptions?:boolean;
  embeddedLanguage?:'en'|'bn';
}
export default function AssignmentWorkspace({role,expiresAt,profiles = [],exceptions = false,embeddedLanguage}:Props) {
  const [result,setResult] = useState<Result|null>(null);
  const {lang,t} = useMedicalPreferences();
  const [error,setError] = useState<{cause:unknown}|null>(null);
  const [notice,setNotice] = useState('');
  const [busy,setBusy] = useState(false);
  const sequence = useRef(0);
  const writing = useRef(false);
  const reloadAfterWrite = useRef(false);
  const accessReady = useRef(false);
  const invalidate = useCallback(() => {sequence.current++;},[]);
  const requestKeys = useRef(new Map<string,string>());

  const load = useCallback(async function read(payload?:Record<string,unknown>,success?:string) {
    if (document.hidden) return;
    if (writing.current) {
      if (!payload) reloadAfterWrite.current = true;
      return;
    }
    const epoch = ++sequence.current;
    const signature = payload ? JSON.stringify(payload) : '';
    let body: string | object = role;
    if (payload) {
      writing.current = true;
      const key = requestKeys.current.get(signature) ?? crypto.randomUUID();
      requestKeys.current.set(signature,key);
      body = {...payload,idempotencyKey:key};
    }
    setBusy(true);setError(null);setNotice('');
    try {
      if (!accessReady.current) {
        await request({action:'assignment_access'});
        if (epoch === sequence.current) accessReady.current = true;
      }
      if (epoch !== sequence.current || Date.parse(expiresAt) <= Date.now()) return;
      let next:Result;
      if (role === 'manager') {
        const response = await request<{assignments:ManagerAssignment[]}>(body,'assignment');
        next = {role,rows:response.assignments,checkedAt:Date.now()};
      } else {
        const response = await request<{assignments:PartnerAssignment[]}>(body,'assignment');
        next = {role,rows:response.assignments,checkedAt:Date.now()};
      }
      const {session} = await request<{session:Session}>('session');
      if (epoch !== sequence.current) return;
      if (!session.active || session.role !== role || session.expiresAt !== expiresAt || Date.parse(expiresAt) <= Date.now()) {
        throw new PartnerApiError(401,'session_required');
      }
      setResult(next);
      if (payload) requestKeys.current.delete(signature);
      if (success) setNotice(success);
    } catch (cause) {
      if (epoch !== sequence.current) return;
      if (cause instanceof PartnerApiError && cause.status === 401) accessReady.current = false;
      setResult(null);
      setError({cause});
    } finally {
      if (payload) {
        writing.current = false;
        if (reloadAfterWrite.current) {
          reloadAfterWrite.current = false;
          void read();
        }
      }
      if (epoch === sequence.current) setBusy(false);
    }
  },[expiresAt,role]);

  useEffect(() => {
    const keys = requestKeys.current;
    const clear = () => {invalidate();setResult(null);setNotice('');};
    void load();
    const visible = () => {
      clear();
      if (!document.hidden) void load();
    };
    document.addEventListener('visibilitychange',visible);
    const timer = window.setTimeout(clear,Math.max(0,Date.parse(expiresAt)-Date.now()));
    return () => {invalidate();reloadAfterWrite.current=false;accessReady.current=false;keys.clear();window.clearTimeout(timer);document.removeEventListener('visibilitychange',visible);};
  },[expiresAt,invalidate,load]);

  // Revalidate at the nearest offer deadline so an expired confirmation control disappears.
  useEffect(() => {
    if (!result || result.role !== 'partner') return;
    const now = Date.now();
    const next = Math.min(...result.rows.filter(row => row.state === 'awaiting_confirmation' || row.state === 'partner_offered')
      .map(row => Date.parse(row.confirmBy)).filter(end => end > now));
    if (!Number.isFinite(next)) return;
    const timer = window.setTimeout(() => {void load();},Math.max(1,next-now));
    return () => window.clearTimeout(timer);
  },[result,load]);

  return <section className={embeddedLanguage ? board.workspace : styles.card} aria-label={role === 'partner' ? t('My work assignments', 'নিজের কাজের বরাদ্দ') : t('Medical sector assignments', 'চিকিৎসা সেক্টরের বরাদ্দ')}>
    {!embeddedLanguage&&<div className={styles.sectionHeading}><h2>{role === 'partner' ? t('My work assignments', 'নিজের কাজের বরাদ্দ') : exceptions ? t('Exception list', 'ব্যতিক্রমের তালিকা') : t('Nationwide sample assignments', 'দেশব্যাপী নমুনা বরাদ্দ')}</h2>
      <button type="button" className={styles.link} disabled={busy} onClick={() => void load()}>{t('View latest assignments', 'সর্বশেষ বরাদ্দ দেখুন')}</button></div>}
    {error && <p className={styles.error} role="alert">{error.cause instanceof PartnerApiError && error.cause.status === 404 ? t('Local assignment service is not available in this session.', 'স্থানীয় বরাদ্দ সুবিধা এই সেশনে পাওয়া যাচ্ছে না।') : errorLabel(error.cause,lang)}</p>}
    {notice && <p className={styles.notice} role="status">{notice}</p>}
    {!result && !error && <p className={styles.empty} role="status">{t('Loading assignment data…', 'বরাদ্দের তথ্য আনা হচ্ছে…')}</p>}
    {result?.role === 'manager' && role === 'manager' && (embeddedLanguage?<AssignmentBoard onRefresh={() => void load()} lang={embeddedLanguage} rows={result.rows} profiles={profiles} busy={busy} update={load}/>:<AssignmentCenter rows={result.rows} checkedAt={result.checkedAt} profiles={profiles} exceptions={exceptions} busy={busy} update={load}/>)}
    {result?.role === 'partner' && role === 'partner' && <PartnerOffers rows={result.rows} checkedAt={result.checkedAt} busy={busy} update={load}/>}
  </section>;
}
