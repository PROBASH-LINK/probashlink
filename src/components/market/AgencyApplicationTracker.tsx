'use client';

import { useState, type FormEvent } from 'react';
import { applicationStatuses, isApplicationReference, type PartnerReceipt } from '@/lib/marketplace/agency-application';
import { useMarket } from './navigation';
import s from './agency.module.css';

export default function AgencyApplicationTracker({ receipt, trackingCode = '' }: {
  receipt?: PartnerReceipt;
  trackingCode?: string;
}) {
  const { t } = useMarket();
  const [result, setResult] = useState(receipt);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState('');
  const [showCode, setShowCode] = useState(false);
  async function lookup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (working) return;
    const fields = new FormData(event.currentTarget);
    const reference = String(fields.get('reference') ?? '').trim().toUpperCase();
    const code = String(fields.get('trackingCode') ?? '').trim().toLowerCase();
    setResult(undefined);
    setError('');
    setWorking(true);
    try {
      const response = await fetch('/api/marketplace/agency-applications/status', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reference, trackingCode: code }), cache: 'no-store',
        credentials: 'omit', signal: AbortSignal.timeout(15_000),
      });
      if (response.status === 400 || response.status === 404) {
        setError(t('রেফারেন্স ও ট্র্যাকিং কোড মিলিয়ে আবার চেষ্টা করুন।', 'Check the reference and tracking code, then try again.'));
        return;
      }
      if (!response.ok) throw Error();
      const next: PartnerReceipt = (await response.json()).receipt;
      if (!isApplicationReference(next?.reference) || next.reference !== reference ||
          next.mode !== 'local-demo' || !applicationStatuses.includes(next.status)) throw Error();
      setResult(next);
    } catch {
      setError(t('এখন আবেদনের অবস্থা দেখা যাচ্ছে না।', 'Application status is currently unavailable.'));
    } finally {
      setWorking(false);
    }
  }
  const labels = {
    'review-pending': t('পর্যালোচনার অপেক্ষায়', 'Pending review'),
    'needs-information': t('অতিরিক্ত তথ্য প্রয়োজন', 'Needs information'),
    approved: t('আবেদন অনুমোদিত', 'Application approved'),
    rejected: t('আবেদন প্রত্যাখ্যাত', 'Application rejected'),
  };
  const fields = {
    licence: t('লাইসেন্স বা নিবন্ধন নম্বর', 'Licence or registration number'),
    name: t('প্রতিষ্ঠানের নাম', 'Organisation name'),
    person: t('যোগাযোগের ব্যক্তির নাম', 'Contact person'),
    address: t('অফিসের ঠিকানা', 'Office address'),
  };
  return <details className={'mk-card ' + s.wizard} open={receipt ? true : undefined}>
    <summary>{t('আবেদনের অবস্থা দেখুন', 'Track an application')}</summary>
    {receipt && <p>{t('আবার অবস্থা দেখতে রেফারেন্স ও ব্যক্তিগত ট্র্যাকিং কোড সংরক্ষণ করুন।', 'Save your reference and private tracking code to check again later.')}</p>}
    <form onSubmit={lookup} className={s.wizardFields} aria-busy={working}>
      <label>{t('আবেদনের রেফারেন্স', 'Application reference')}
        <input name="reference" defaultValue={receipt?.reference} maxLength={22} required autoComplete="off" />
      </label>
      <label>{t('ব্যক্তিগত ট্র্যাকিং কোড', 'Private tracking code')}
        <input name="trackingCode" type={showCode ? 'text' : 'password'} defaultValue={trackingCode} maxLength={36}
          required autoComplete="off" spellCheck={false} />
      </label>
      <button type="button" className="mk-btn secondary" onClick={() => setShowCode(value => !value)}>
        {showCode ? t('কোড লুকান', 'Hide code') : t('কোড দেখান', 'Show code')}
      </button>
      <button type="submit" className="mk-btn secondary" disabled={working}>
        {working ? t('খোঁজা হচ্ছে…', 'Checking…') : t('অবস্থা দেখুন', 'Check status')}
      </button>
    </form>
    {error && <p role="alert" className={s.error}>{error}</p>}
    {result && <div role="status">
      <p>{labels[result.status]}</p>
      {result.status === 'needs-information' && result.informationRequired?.length &&
        <p>{result.informationRequired.map(field => fields[field]).join(', ')}</p>}
    </div>}
  </details>;
}
