'use client';

import Link from 'next/link';
import {useEffect, useState} from 'react';
import {ReadFailure} from '@/lib/dashboard/read-json';
import {assignedTrackingCountry, assignedTrackingIdentities, readAssignedTracking} from '@/lib/passports/assigned-tracking';
import {loadVerifiedProfile} from '@/lib/security/browser-session';
import {supabase} from '@/lib/supabase';
import {useStaffPageLanguage} from '@/components/staff-dashboard/StaffRuntime';
import PassportTrackingPanel from './PassportTrackingPanel';

type Result =
  | {state: 'ready'; rows: Awaited<ReturnType<typeof readAssignedTracking>>}
  | {state: 'denied' | 'unavailable'};

export default function AssignedPassportTracking() {
  const language = useStaffPageLanguage('en');
  const t = (en: string, bn: string) => language === 'bn' ? bn : en;
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<Result>();
  useEffect(() => {
    const controller = new AbortController();
    const {signal} = controller;
    const update = (value: Result) => { if (!signal.aborted) setResult(value); };
    async function load() {
      try {
        const profile = await loadVerifiedProfile('management', {workspace: true, signal});
        const staff = assignedTrackingIdentities(profile);
        if (!staff.length) return update({state: 'denied'});
        const rows = await readAssignedTracking(supabase, staff, signal);
        update({state: 'ready', rows});
      } catch (error) {
        update({state: error instanceof ReadFailure && [401, 403].includes(error.status) ? 'denied' : 'unavailable'});
      }
    }
    void load();
    return () => controller.abort();
  }, [revision]);

  return <section className="mx-auto max-w-[1400px] p-4">
    <header className="mb-4 flex flex-wrap items-center justify-between gap-2">
      <h1 className="text-xl font-semibold">{t('My workflow', 'আমার ওয়ার্কফ্লো')} · {t(assignedTrackingCountry, 'সৌদি আরব')}</h1>
      <Link href="/management/dashboard/passports" className="text-sm font-medium text-ink-blue-700">{t('Open passport list', 'পাসপোর্ট তালিকা খুলুন')}</Link>
    </header>
    {!result && <p role="status">{t('Loading assigned records…', 'দায়িত্বে থাকা রেকর্ড লোড হচ্ছে…')}</p>}
    {result?.state === 'denied' && <p role="alert">{t('Access to assigned passport tracking could not be verified.', 'দায়িত্বে থাকা পাসপোর্ট দেখার অনুমতি যাচাই করা যায়নি।')}</p>}
    {result?.state === 'unavailable' && <p role="alert">
      {t('The tracking source is unavailable.', 'ট্র্যাকিংয়ের তথ্য পাওয়া যায়নি।')}{' '}
      <button type="button" onClick={() => { setResult(undefined); setRevision(value => value + 1); }}>{t('Try again', 'আবার চেষ্টা করুন')}</button>
    </p>}
    {result?.state === 'ready' && <PassportTrackingPanel rows={result.rows} country={assignedTrackingCountry} language={language}/>}
  </section>;
}
