'use client';

import Link from 'next/link';
import {useEffect, useState} from 'react';
import {Check, CreditCard, RefreshCw} from 'lucide-react';
import type {CompanyId} from '@/lib/companies/catalog';
import s from '@/components/passport-reader/passport-reader-saved-details.module.css';

/** Read only: a historical passport never receives a payment just by opening its details. */
export default function SavedMedicalPaymentLink({company, passportId, language}: {company: CompanyId; passportId: number | string; language: 'bn' | 'en'}) {
  const [revision, setRevision] = useState(0);
  const requestKey = `${company}:${passportId}:${revision}`;
  const [result, setResult] = useState<{key: string; state: 'exists' | 'absent' | 'exempt' | 'error'} | null>(null);
  const state = company !== 'alislah' ? 'absent' : result?.key === requestKey ? result.state : 'loading';
  const bn = language === 'bn';
  useEffect(() => {
    if (company !== 'alislah') return;
    const abort = new AbortController();
    const setState = (state: 'exists' | 'absent' | 'exempt' | 'error') => setResult({key: requestKey, state});
    const query = new URLSearchParams({company, passportId: String(passportId)});
    fetch(`/api/passport-reader/medical-entry?${query}`, {credentials: 'same-origin', cache: 'no-store', signal: abort.signal})
      .then(async response => {
        if (!response.ok) throw Error();
        const entry = await response.json();
        if (entry.company !== company || String(entry.passportId) !== String(passportId) || ![null, 'new', 'already_completed'].includes(entry.medicalMode)) throw Error();
        if (entry.medicalMode === 'already_completed') return {medicalAlreadyCompleted: true};
        const paymentResponse = await fetch(`/api/medical-payments?${query}`, {credentials: 'same-origin', cache: 'no-store', signal: abort.signal});
        if (!paymentResponse.ok) throw Error();
        return paymentResponse.json();
      })
      .then(value => {
        if (abort.signal.aborted) return;
        if (value.medicalAlreadyCompleted === true) {setState('exempt'); return;}
        if (value.payment === null) {setState('absent'); return;}
        const payment = value.payment;
        if (!payment || payment.company !== company || String(payment.passportId) !== String(passportId) || !['awaiting_proof', 'pending', 'completed'].includes(payment.state)) throw Error();
        setState('exists');
      }).catch(() => {if (!abort.signal.aborted) setState('error');});
    return () => abort.abort();
  }, [company, passportId, requestKey]);
  if (state === 'error') return <div className={s.error}><span>{bn ? 'মেডিক্যাল পেমেন্টের তথ্য পাওয়া যায়নি।' : 'Medical payment could not be loaded.'}</span><button type="button" onClick={() => setRevision(value => value + 1)}><RefreshCw size={12}/>{bn ? 'আবার চেষ্টা' : 'Retry'}</button></div>;
  if (state === 'exempt') return <span className={s.copy}><Check size={15}/>{bn ? 'মেডিকেল আগে সম্পন্ন' : 'Medical already completed'}</span>;
  if (state !== 'exists') return null;
  return <Link className={s.copy} href={`/management/medical-payments/${company}/${encodeURIComponent(String(passportId))}`}><CreditCard size={15}/>{bn ? 'মেডিক্যাল পেমেন্ট ও স্লিপ' : 'Medical Payment & Slip'}</Link>;
}
