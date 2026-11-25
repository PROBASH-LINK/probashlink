import type { Metadata } from 'next';
import { headers } from 'next/headers';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { medicalPreviewEnabled } from '@/lib/medical/foundation';
import styles from '../partners/partners.module.css';
import finance from './finance.module.css';

export const metadata:Metadata={title:{absolute:'মেডিকেল অর্থ বিভাগ | PROBASH LINK'},robots:{index:false,follow:false}};
export default async function Layout({children}:{children:React.ReactNode}) {
  if (!medicalPreviewEnabled((await headers()).get('host')??'') || process.env.APP_ENV!=='localqa' || process.env.PROBASHLINK_LOCAL_READ_ONLY!=='true') notFound();
  return <main lang="bn" data-natural-case data-medical-ui className={styles.shell+' '+finance.shell}>
    <header className={styles.header+' '+finance.brandbar}><Link className={styles.brand} href="/medical" prefetch={false}>PROBASH LINK</Link>
      <Link href="/medical" prefetch={false}>মেডিকেল সেবা</Link></header>
    <p className={styles.preview+' '+finance.preview}>স্থানীয় পরীক্ষার হিসাব · শুধু নমুনা অর্ডার ও অনুকৃত লেনদেন।</p>{children}
  </main>;
}
