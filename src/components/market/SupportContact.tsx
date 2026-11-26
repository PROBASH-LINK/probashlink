'use client';

import Link from 'next/link';
import { Info } from 'lucide-react';
import { useMarket } from './navigation';
import { PreviewLabel, SupportCrumb } from './SupportCommon';
import styles from './support.module.css';

export default function SupportContact() {
  const { t, href } = useMarket();
  const title = t('যোগাযোগ', 'Contact');
  return <>
    <section className="pl-pagehead" data-variant="info"><div className="mk-wrap"><div className="pl-pagehead__inner">
      <SupportCrumb label={title} />
      <PreviewLabel />
      <h1>{title}</h1>
    </div></div></section>
    <div className="mk-wrap pl-section"><div className="pl-notice">
      <Info size={28} className={styles.noticeIcon} aria-hidden="true" />
      <p>{t('পুরোনো অনলাইন অনুসন্ধান ও চ্যাট সেবা বন্ধ।', 'The previous online inquiry and chat service is closed.')}</p>
      <Link className="pl-btn pl-btn--primary" href={href('/agencies')}>{t('এজেন্সিগুলো দেখুন', 'View agencies')}</Link>
    </div></div>
  </>;
}
