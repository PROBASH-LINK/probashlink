'use client';

import Link from 'next/link';
import InquiryNotifications from '@/components/notifications/InquiryNotifications';
import {useEffect,useState} from 'react';
import {inboxViewLabels} from '@/lib/lead-routing/inbox-work';
import styles from './today.module.css';

const queues = ['new','assigned','awaiting_reply','followup_due'] as const;

type Counts = Record<typeof queues[number], number>;

export default function AgencyInquiryQueues({agency, language, refreshKey}:{
  agency:string; language:'bn'|'en'; refreshKey?:string;
}) {
  const [counts,setCounts] = useState<Counts|null>(null);
  const [available,setAvailable] = useState(false);
  const [failed,setFailed] = useState(false);
  const base = '/management/lead-inbox/'+agency+'?scope=agency';
  useEffect(() => {
    const abort = new AbortController();
    let pending = false;
    async function read() {
      if (pending || document.visibilityState === 'hidden') return;
      pending = true;
      try {
        const response = await fetch('/api/lead-routing/inbox/'+agency+'?scope=agency&summary=counts', {
          cache:'no-store', signal:abort.signal,
        });
        if ([401,403,404].includes(response.status)) {
          if (!abort.signal.aborted) {setAvailable(false); setCounts(null); setFailed(false);}
          return;
        }
        if (!response.ok) throw Error();
        const value = (await response.json()).counts;
        if (!value || !queues.every(view=>Number.isSafeInteger(value[view]) && value[view]>=0)) throw Error();
        if (!abort.signal.aborted) {setCounts(value); setAvailable(true); setFailed(false);}
      } catch {
        if (!abort.signal.aborted) {setCounts(null); setFailed(true);}
      } finally { pending = false; }
    }
    void read();
    document.addEventListener('visibilitychange',read);
    return () => {abort.abort(); document.removeEventListener('visibilitychange',read);};
  }, [agency, refreshKey]);
  if (!available && !failed) return null;

  const bn = language === 'bn';
  return <section aria-label={bn?'এজেন্সির অনুসন্ধান':'Agency inquiries'}>
    <div className={styles.panelHeading}>
      <h2>{bn?'এজেন্সির অনুসন্ধান':'Agency inquiries'}</h2>
      <Link className={styles.textLink} href={base}>{bn?'সব অনুসন্ধান':'All inquiries'}</Link>
    </div>
    {failed ? <p role="status">{bn?'অনুসন্ধানের সংখ্যা আনা যায়নি।':'Inquiry counts are unavailable.'}</p> :
      <div className={styles.metrics}>{queues.map(view =>
        <Link key={view} className={styles.metric} href={base+'&view='+view}>
          <div><span className={styles.metricLabel}>{inboxViewLabels[view][language]}</span>
            <strong>{counts?.[view].toLocaleString(bn?'bn-BD':'en-GB')}</strong></div>
        </Link>)}</div>}
    <InquiryNotifications company={agency} scope="agency" language={language} compact/>
  </section>;
}
