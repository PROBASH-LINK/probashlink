import type { Metadata } from 'next';
import { headers } from 'next/headers';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { HeartPulse, Info } from 'lucide-react';
import { medicalPreviewEnabled } from '@/lib/medical/foundation';
import styles from './partners.module.css';

export const metadata: Metadata = { title: { absolute: 'ডায়াগনস্টিক পার্টনার | PROBASH LINK' }, robots: { index: false, follow: false } };

export default async function PartnerLayout({ children }: { children: React.ReactNode }) {
  if (!medicalPreviewEnabled((await headers()).get('host') ?? '') || process.env.APP_ENV !== 'localqa') notFound();
  return <main lang="bn" className={styles.shell} data-natural-case data-medical-ui>
    <header className={styles.header}>
      <Link href="/medical" prefetch={false} className={styles.brand} lang="en">
        <span className={styles.brandMark}><HeartPulse size={19} aria-hidden="true"/></span>
        PROBASH LINK
      </Link>
      <Link href="/medical" className={styles.homeLink} prefetch={false}>মেডিকেল সেবা</Link>
    </header>
    <p className={styles.preview}><Info size={17} aria-hidden="true"/>স্থানীয় নমুনা কার্যক্রম · বাস্তব প্রতিষ্ঠানের তথ্য বা নথি দেবেন না।</p>
    {children}
  </main>;
}
