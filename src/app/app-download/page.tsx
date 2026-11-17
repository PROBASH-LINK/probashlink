import type { Metadata, Viewport } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowDownToLine, ArrowUpRight, Smartphone, RefreshCw, ShieldCheck } from 'lucide-react';
import styles from './page.module.css';
import ProbashLinkBrand from '@/components/branding/ProbashLinkBrand';

export const metadata: Metadata = {
  title: { absolute: 'PROBASHLINK Android অ্যাপ ডাউনলোড' },
  description: 'অফিসিয়াল PROBASHLINK Android অ্যাপ। আপনার বিদ্যমান অ্যাকাউন্ট দিয়ে অফিসের ড্যাশবোর্ড, কাজ ও কথোপকথনে প্রবেশ করুন।',
  alternates: { canonical: 'https://probashlink.com/app-download' },
  authors: [{ name: 'PROBASHLINK', url: 'https://probashlink.com' }],
  manifest: null,
  icons: { icon: '/probashlink-aurora/master-symbol-64.png', apple: '/probashlink-aurora/app-master-180.png' },
  openGraph: {
    title: 'PROBASHLINK Android অ্যাপ',
    description: 'আপনার অফিসের কাজ, এখন হাতের মুঠোয়।',
    url: 'https://probashlink.com/app-download',
    siteName: 'PROBASHLINK',
    images: [{ url: 'https://probashlink.com/probashlink-aurora/app-master-512.png', width: 512, height: 512, alt: 'PROBASHLINK' }],
    locale: 'bn_BD',
    type: 'website',
  },
  twitter: { card: 'summary', title: 'PROBASHLINK Android অ্যাপ', description: 'অফিসিয়াল PROBASHLINK অ্যাপ ডাউনলোড করুন।', images: ['https://probashlink.com/probashlink-aurora/app-master-512.png'] },
};

export const viewport: Viewport = { themeColor: '#0a1020' };

export default function AppDownloadPage() {
  return <div className={styles.page} lang="bn">
    <header className={styles.header}>
      <Link href="/admin" aria-label="PROBASHLINK ড্যাশবোর্ড" className={styles.brand}>
        <ProbashLinkBrand role="master" theme="dark" />
      </Link>
      <span className={styles.release}>Android <span aria-hidden="true">·</span> 1.0.16</span>
    </header>
    <main className={styles.main}>
      <section className={styles.hero} aria-labelledby="download-heading">
        <div className={styles.copy}>
          <span className={styles.eyebrow}><span aria-hidden="true" /> PROBASHLINK FOR ANDROID</span>
          <h1 id="download-heading">আপনার অফিসের কাজ,<br /><em>এখন হাতের মুঠোয়।</em></h1>
          <p className={styles.intro}>ড্যাশবোর্ড, প্রতিদিনের কাজ ও কথোপকথন—সবকিছুতে প্রবেশ করুন আপনার বিদ্যমান PROBASHLINK অ্যাকাউন্ট দিয়ে।</p>
          <div className={styles.actions}>
            <a className={styles.download} href="/downloads/ProbashLink-1.0.16.apk" download="ProbashLink-1.0.16.apk"><ArrowDownToLine size={21} aria-hidden="true" /><span>Android অ্যাপ ডাউনলোড</span></a>
            <Link className={styles.webLink} href="/admin">ওয়েব ড্যাশবোর্ড খুলুন <ArrowUpRight size={18} aria-hidden="true" /></Link>
          </div>
          <p className={styles.compatibility}><Smartphone size={16} aria-hidden="true" /> Android 7 বা পরবর্তী সংস্করণের জন্য <span aria-hidden="true">·</span> 0.91 MB</p>
        </div>
        <div className={styles.visual} aria-hidden="true">
          <div className={styles.orbit} />
          <div className={styles.orbitInner} />
          <div className={styles.iconCard}><Image src="/probashlink-aurora/app-master-512.png" alt="" width={224} height={224} priority /></div>
          <span className={styles.sparkOne} /><span className={styles.sparkTwo} />
          <span className={styles.visualCaption}>ONE WORKSPACE. ALWAYS CONNECTED.</span>
        </div>
      </section>
      <section className={styles.notes} aria-label="ইনস্টল ও ব্যবহার">
        <article><span className={styles.noteIcon}><RefreshCw size={22} aria-hidden="true" /></span><div><h2>আগের অ্যাপ আছে?</h2><p>ডাউনলোড করা ফাইল খুলে <strong>Update</strong> দিন। পুরোনো PROBASHLINK অ্যাপ Uninstall করার প্রয়োজন নেই।</p></div></article>
        <article><span className={styles.noteIcon}><ShieldCheck size={22} aria-hidden="true" /></span><div><h2>আপনার পরিচয়, আপনার কাজ</h2><p>বিদ্যমান অ্যাকাউন্ট দিয়ে লগইন করুন। আপনার কোম্পানি ও দায়িত্ব অনুযায়ী ড্যাশবোর্ড খুলবে।</p></div></article>
      </section>
    </main>
    <footer className={styles.footer}><span>PROBASHLINK <span aria-hidden="true">·</span> অফিসিয়াল Android অ্যাপ</span><Link href="/privacy-policy">গোপনীয়তা নীতি <ArrowUpRight size={14} aria-hidden="true" /></Link></footer>
  </div>;
}
