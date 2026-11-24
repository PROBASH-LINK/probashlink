import type { Metadata } from 'next';
import { headers } from 'next/headers';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { medicalPreviewEnabled } from '@/lib/medical/foundation';
import { customerDemoContact, customerDemoLocations, getCustomerOffer } from '@/lib/medical/customer-order';
import CustomerPortal from './CustomerPortal';
import styles from './customer.module.css';

export const metadata: Metadata = { title: { absolute: 'সৌদি মেডিকেল সেবা | PROBASH LINK' }, robots: { index: false, follow: false } };

export default async function MedicalCustomerPage() {
  if (!medicalPreviewEnabled((await headers()).get('host') ?? '')) notFound();
  return <main lang="bn" data-natural-case className={styles.shell}>
    <header className={styles.header}>
      <Link href="/medical" prefetch={false} className={styles.brand} lang="en">PROBASH LINK</Link>
      <span>মেডিকেল সেবা</span>
    </header>
    <CustomerPortal offer={getCustomerOffer()} contact={customerDemoContact} locations={customerDemoLocations} />
  </main>;
}
