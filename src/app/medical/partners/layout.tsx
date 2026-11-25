import type { Metadata } from 'next';
import { headers } from 'next/headers';
import MedicalWorkspaceMenu from '@/components/medical-ui/MedicalWorkspaceMenu';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import Image from 'next/image';
import { compactBrandArtwork } from '@/lib/branding/brand-assets';
import { Info } from 'lucide-react';
import { medicalPreviewEnabled } from '@/lib/medical/foundation';
import styles from './partners.module.css';

export const metadata: Metadata = { title: { absolute: 'ডায়াগনস্টিক পার্টনার | PROBASH LINK' }, robots: { index: false, follow: false } };

export default async function PartnerLayout({ children }: { children: React.ReactNode }) {
  if (!medicalPreviewEnabled((await headers()).get('host') ?? '') || process.env.APP_ENV !== 'localqa') notFound();
  return <main lang="bn" className={styles.shell} data-natural-case data-medical-ui>
    <header className={styles.header}>
      <span className={styles.brand} lang="en">
        <Image src={compactBrandArtwork} alt="" width={32} height={32}/>
        PROBASH LINK
      </span>
      <div className={styles.headerTools}><MedicalWorkspaceMenu context="partner"/>
      <Link href="/medical" className={styles.homeLink} prefetch={false}>মেডিকেল সেবা</Link></div>
    </header>
    <p className={styles.preview}><Info size={17} aria-hidden="true"/>স্থানীয় নমুনা কার্যক্রম · বাস্তব প্রতিষ্ঠানের তথ্য বা নথি দেবেন না।</p>
    {children}
  </main>;
}
