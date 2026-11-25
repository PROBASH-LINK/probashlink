import type { Metadata } from 'next';
import { headers } from 'next/headers';
import Image from 'next/image';
import MedicalWorkspaceMenu from '@/components/medical-ui/MedicalWorkspaceMenu';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ReceiptText } from 'lucide-react';
import { compactBrandArtwork } from '@/lib/branding/brand-assets';
import { medicalPreviewEnabled } from '@/lib/medical/foundation';
import { customerDemoContact, customerDemoLocations } from '@/lib/medical/customer-order';
import {getLocalCustomerOffer} from '@/lib/medical/customer-pricing';
import CustomerPortal from './CustomerPortal';
import styles from './customer.module.css';

export const metadata: Metadata = { title: { absolute: 'সৌদি মেডিকেল সেবা | PROBASH LINK' }, robots: { index: false, follow: false } };

export default async function MedicalCustomerPage() {
  if (!medicalPreviewEnabled((await headers()).get('host') ?? '')) notFound();
  return <main lang="bn" data-natural-case data-medical-ui className={styles.shell}>
    <header className={styles.header}>
      <div className={styles.identity}>
        <Link href="/medical" prefetch={false} className={styles.brand} lang="en"><Image src={compactBrandArtwork} alt="" width={32} height={32} /> PROBASH LINK</Link>
        <span>মেডিকেল সেবা</span>
      </div>
      <div className={styles.headerTools}><MedicalWorkspaceMenu context="customer"/>
      <Link className={styles.headerAction} href="/medical/finance/customer" prefetch={false}><ReceiptText aria-hidden="true" size={19}/> আমার পেমেন্ট ও রসিদ</Link></div>
    </header>
    <CustomerPortal offer={getLocalCustomerOffer()} contact={customerDemoContact} locations={customerDemoLocations} />
  </main>;
}
