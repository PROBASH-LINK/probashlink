import type { Metadata } from 'next';
import { headers } from 'next/headers';
import MedicalWorkspaceMenu from '@/components/medical-ui/MedicalWorkspaceMenu';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import Image from 'next/image';
import { compactBrandArtwork } from '@/lib/branding/brand-assets';
import { Info } from 'lucide-react';
import { medicalPreviewEnabled } from '@/lib/medical/foundation';
import { MedicalDisplayControls, MedicalSurface } from '@/components/medical-ui/MedicalPreferences';
import { readMedicalPreferences } from '@/lib/medical/ui-preferences-server';
import styles from './partners.module.css';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await readMedicalPreferences();
  return { title: { absolute: t('Diagnostic Partners | PROBASH LINK', 'ডায়াগনস্টিক পার্টনার | PROBASH LINK') }, robots: { index: false, follow: false } };
}

export default async function PartnerLayout({ children }: { children: React.ReactNode }) {
  if (!medicalPreviewEnabled((await headers()).get('host') ?? '') || process.env.APP_ENV !== 'localqa') notFound();
  const { lang, theme, t } = await readMedicalPreferences();
  return <MedicalSurface lang={lang} theme={theme} className={styles.shell}>
    <header className={styles.header}>
      <span className={styles.brand} lang="en">
        <Image src={compactBrandArtwork.light} alt="" width={32} height={32}/>
        PROBASH LINK
      </span>
      <div className={styles.headerTools}><MedicalWorkspaceMenu context="partner"/><MedicalDisplayControls/>
      <Link href="/medical" className={styles.homeLink} prefetch={false}>{t('Medical services', 'মেডিকেল সেবা')}</Link></div>
    </header>
    <p className={styles.preview}><Info size={17} aria-hidden="true"/>{t('Local sample activity · do not enter real institution information or documents.', 'স্থানীয় নমুনা কার্যক্রম · বাস্তব প্রতিষ্ঠানের তথ্য বা নথি দেবেন না।')}</p>
    {children}
  </MedicalSurface>;
}
