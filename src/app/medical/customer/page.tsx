import type { Metadata } from 'next';
import { headers } from 'next/headers';
import Image from 'next/image';
import MedicalWorkspaceMenu from '@/components/medical-ui/MedicalWorkspaceMenu';
import { MedicalDisplayControls, MedicalSurface } from '@/components/medical-ui/MedicalPreferences';
import { readMedicalPreferences } from '@/lib/medical/ui-preferences-server';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ReceiptText } from 'lucide-react';
import { compactBrandArtwork } from '@/lib/branding/brand-assets';
import { medicalPreviewEnabled } from '@/lib/medical/foundation';
import { customerDemoContact, customerDemoLocations } from '@/lib/medical/customer-order';
import {getLocalCustomerOffer} from '@/lib/medical/customer-pricing';
import CustomerPortal from './CustomerPortal';
import styles from './customer.module.css';

// An explicit ?lang= (the public site's links pass it) wins over the saved Medical language.
type Query = Record<string, string | string[] | undefined>;

export async function generateMetadata({ searchParams }: { searchParams: Promise<Query> }): Promise<Metadata> {
  const { t } = await readMedicalPreferences((await searchParams).lang);
  return { title: { absolute: t('Saudi medical service', 'সৌদি মেডিকেল সেবা') + ' | PROBASH LINK' }, robots: { index: false, follow: false } };
}

export default async function MedicalCustomerPage({ searchParams }: { searchParams: Promise<Query> }) {
  if (!medicalPreviewEnabled((await headers()).get('host') ?? '')) notFound();
  const { lang, theme, t } = await readMedicalPreferences((await searchParams).lang);
  return <MedicalSurface lang={lang} theme={theme} className={styles.shell}>
    <header className={styles.header}>
      <div className={styles.identity}>
        {/* The brand returns customers to the PROBASH LINK public site, not to the staff command center. */}
        <Link href={lang === 'en' ? '/?lang=en' : '/'} prefetch={false} className={styles.brand} lang="en"><Image src={compactBrandArtwork.light} alt="" width={32} height={32} /> PROBASH LINK</Link>
        <span>{t('Medical service', 'মেডিকেল সেবা')}</span>
      </div>
      <div className={styles.headerTools}><MedicalWorkspaceMenu context="customer"/><MedicalDisplayControls/>
      <Link className={styles.headerAction} href="/medical/finance/customer" prefetch={false}><ReceiptText aria-hidden="true" size={19}/> {t('My payments and receipts', 'আমার পেমেন্ট ও রসিদ')}</Link></div>
    </header>
    <CustomerPortal offer={getLocalCustomerOffer()} contact={customerDemoContact} locations={customerDemoLocations} />
  </MedicalSurface>;
}
