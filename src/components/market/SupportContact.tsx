'use client';

import Link from 'next/link';
import { useMarket } from './navigation';
import { PreviewLabel, SupportCrumb } from './SupportCommon';
import styles from './support.module.css';

export default function SupportContact() {
  const { t, href } = useMarket();
  const title = t('যোগাযোগ', 'Contact');
  return <section className={styles.contactPage}><div className="mk-wrap">
    <PreviewLabel />
    <SupportCrumb label={title} />
    <div className={`mk-card ${styles.review}`}>
      <h1>{title}</h1>
      <p>{t('পুরোনো অনলাইন অনুসন্ধান ও চ্যাট সেবা বন্ধ।', 'The previous online inquiry and chat service is closed.')}</p>
      <Link href={href('/agencies')}>{t('এজেন্সিগুলো দেখুন', 'View agencies')}</Link>
    </div>
  </div></section>;
}
