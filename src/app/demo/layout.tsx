import type { Metadata } from 'next';
import Link from 'next/link';
import BrandLogo from '@/components/branding/BrandLogo';
import styles from './demo.module.css';

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default function DemoLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <div className={styles.shell}>
      <header className={styles.topbar}>
        <div className={styles.topbarInner}>
          <Link href="/demo" prefetch={false} className={styles.brand}>
            <BrandLogo surface="header" theme="dark" />
          </Link>
          <aside className={styles.notice} aria-label="Demo environment">
            <strong>DEMO MODE</strong>
            <span lang="bn">নমুনা তথ্য · শুধু দেখার জন্য</span>
          </aside>
        </div>
      </header>
      {children}
    </div>
  );
}
