import type { Metadata } from 'next';
import { headers } from 'next/headers';
import MedicalWorkspaceMenu from '@/components/medical-ui/MedicalWorkspaceMenu';
import Link from 'next/link';
import Image from 'next/image';
import { compactBrandArtwork } from '@/lib/branding/brand-assets';
import { notFound } from 'next/navigation';
import { medicalPreviewEnabled } from '@/lib/medical/foundation';
import styles from '../partners/partners.module.css';
import finance from './finance.module.css';

export const metadata:Metadata={title:{absolute:'মেডিকেল অর্থ বিভাগ | PROBASH LINK'},robots:{index:false,follow:false}};
export default async function Layout({children}:{children:React.ReactNode}) {
  if (!medicalPreviewEnabled((await headers()).get('host')??'') || process.env.APP_ENV!=='localqa' || process.env.PROBASHLINK_LOCAL_READ_ONLY!=='true') notFound();
  return <main lang="bn" data-natural-case data-medical-ui className={styles.shell+' '+finance.shell}>
    <header className={styles.header+' '+finance.brandbar}><span className={styles.brand} lang="en"><Image src={compactBrandArtwork} alt="" width={32} height={32}/>PROBASH LINK</span>
      <div className={styles.headerTools}><MedicalWorkspaceMenu context="finance"/>
      <Link href="/medical" prefetch={false}>মেডিকেল সেবা</Link></div></header>
    <p className={styles.preview+' '+finance.preview}>স্থানীয় পরীক্ষার হিসাব · শুধু নমুনা অর্ডার ও অনুকৃত লেনদেন।</p>{children}
  </main>;
}
