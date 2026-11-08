'use client';

import Link from 'next/link';
import {useEffect, useState} from 'react';
import {CreditCard, RefreshCw} from 'lucide-react';
import type {CompanyId} from '@/lib/companies/catalog';
import s from '@/components/passport-reader/passport-reader-saved-details.module.css';

/** Read only: a historical passport never receives a payment just by opening its details. */
export default function SavedMedicalPaymentLink({company, passportId, language}: {company: CompanyId; passportId: number | string; language: 'bn' | 'en'}) {
  const [state, setState] = useState<'loading' | 'exists' | 'absent' | 'error'>('loading');
  const [revision, setRevision] = useState(0);
  const bn = language === 'bn';
  useEffect(() => {
    if (company !== 'alislah') {setState('absent'); return;}
    const abort = new AbortController(); setState('loading');
    fetch(`/api/medical-payments?${new URLSearchParams({company, passportId: String(passportId)})}`, {credentials: 'same-origin', cache: 'no-store', signal: abort.signal})
      .then(async response => {if (!response.ok) throw Error(); return response.json();})
      .then(value => {
        if (abort.signal.aborted) return;
        if (value.payment === null) {setState('absent'); return;}
        const payment = value.payment;
        if (!payment || payment.company !== company || String(payment.passportId) !== String(passportId) || !['awaiting_proof', 'pending', 'completed'].includes(payment.state)) throw Error();
        setState('exists');
      }).catch(() => {if (!abort.signal.aborted) setState('error');});
    return () => abort.abort();
  }, [company, passportId, revision]);
  if (state === 'error') return <div className={s.error}><span>{bn ? 'মেডিক্যাল পেমেন্টের তথ্য পাওয়া যায়নি।' : 'Medical payment could not be loaded.'}</span><button type="button" onClick={() => setRevision(value => value + 1)}><RefreshCw size={12}/>{bn ? 'আবার চেষ্টা' : 'Retry'}</button></div>;
  if (state !== 'exists') return null;
  return <Link className={s.copy} href={`/management/medical-payments/${company}/${encodeURIComponent(String(passportId))}`}><CreditCard size={15}/>{bn ? 'মেডিক্যাল পেমেন্ট ও স্লিপ' : 'Medical Payment & Slip'}</Link>;
}
