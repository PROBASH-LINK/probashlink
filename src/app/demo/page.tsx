import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import CompanyLogoMark from '@/components/branding/CompanyLogoMark';
import { demoAgencies, demoAgencyPath } from './demo-data';
import styles from './demo.module.css';

export const metadata: Metadata = {
  title: 'Five agency demo',
  alternates: { canonical: '/demo' },
};

export default function DemoIndex() {
  return (
    <main className={styles.main}>
      <header className={styles.hero}>
        <h1>Agency dashboards</h1>
        <p lang="bn">নমুনা ড্যাশবোর্ড দেখতে একটি এজেন্সি বেছে নিন।</p>
      </header>
      <ul className={styles.agencyCards} aria-label="Demo agencies">
        {demoAgencies.map(agency => (
          <li key={agency.slug}>
            <Link href={demoAgencyPath(agency)} prefetch={false} className={styles.agencyCard}>
              <span className={styles.logo}><CompanyLogoMark company={agency.company} /></span>
              <strong>{agency.label}</strong>
              <ArrowUpRight aria-hidden="true" size={18} />
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
