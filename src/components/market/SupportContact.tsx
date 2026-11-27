'use client';

import {OfficialContactAction} from './PublicChannels';
import Link from 'next/link';
import { usePublicCatalog } from './PublicCatalog';
import { useMarket } from './navigation';
import { contactSelection, PreviewLabel, SupportCrumb } from './SupportCommon';
import styles from './support.module.css';

export default function SupportContact() {
  const { t, href, params, lang } = useMarket();
  const { countries, works, agencies, offerings } = usePublicCatalog();
  const title = t('যোগাযোগ', 'Contact');
  const selection = contactSelection(params);
  const service = offerings.find(row => row.id === selection.service);
  const context = { ...selection, country: selection.country ?? service?.country, work: selection.work ?? service?.work };
  const showTravelDirectory = !Object.values(context).some(Boolean) && agencies.some(agency => agency.type === 'travel');
  const details = [
    [t('দেশ', 'Destination'), countries.find(item => item.id === context.country)?.[lang]],
    [t('কাজের ধরন', 'Work category'), works.find(item => item.id === context.work)?.[lang]],
    [t('এজেন্সি', 'Agency'), agencies.find(item => item.id === selection.agency)?.name],
    [t('সেবা', 'Service'), service?.[lang]],
  ].filter(([, value]) => value);
  return <section className={styles.contactPage}><div className="mk-wrap">
    <PreviewLabel />
    <SupportCrumb label={title} />
    <div className={`mk-card ${styles.review}`}>
      <div className={styles.reviewHead}><h1>{title}</h1></div>
      <p>{t('পুরোনো অনলাইন অনুসন্ধান ও চ্যাট সেবা বন্ধ।', 'The previous online inquiry and chat service is closed.')}</p>
      {details.length > 0 && <dl className={styles.selection}>{details.map(([label, value]) =>
        <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>}
      <OfficialContactAction bn={lang==='bn'} topic={details.map(([,value])=>value).join(' · ')}/>
      <div className={styles.contactActions}>
        <Link className="mk-btn" href={href('/agencies', context)}>{t('এজেন্সিগুলো দেখুন', 'View agencies')}</Link>
        {showTravelDirectory && <Link className="mk-btn secondary" href={href('/agencies', { type: 'travel' })}>{t('ট্রাভেল এজেন্সি দেখুন', 'View travel agencies')}</Link>}
        <Link className="mk-btn secondary" href={href('/how-it-works', context)}>{t('আবেদনের নির্দেশনা', 'Application guidance')}</Link>
      </div>
    </div>
  </div></section>;
}
