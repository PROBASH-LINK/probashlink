import type { Metadata, Viewport } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowUpRight, Building2, Facebook, MapPin, ShieldCheck } from 'lucide-react';
import styles from './page.module.css';

const description = 'S.R.P. International Ltd. (RL-33). Recruitment and overseas employment support from our office in Khilkhet, Dhaka.';

export const metadata: Metadata = {
  title: { absolute: 'SRP INT | S.R.P. International Ltd. | RL-33' },
  metadataBase: new URL('https://srprl33.com'),
  description,
  keywords: ['SRP INT', 'S.R.P. International Ltd.', 'RL-33', 'Recruitment', 'Overseas employment'],
  authors: [{ name: 'S.R.P. International Ltd.' }],
  alternates: { canonical: 'https://srprl33.com/' },
  icons: { icon: '/images/srp-logo.png', apple: '/images/srp-logo.png' },
  openGraph: { title: 'S.R.P. International Ltd. | RL-33', description, siteName: 'SRP INT', url: 'https://srprl33.com/', type: 'website', images: [{ url: '/images/srp-opportunities-banner.png', width: 2056, height: 765, alt: 'SRP International — Saudi Arabia opportunities' }] },
  twitter: { card: 'summary_large_image', title: 'SRP INT | RL-33', description, images: ['/images/srp-opportunities-banner.png'] },
  manifest: '/srp/site.webmanifest',
  appleWebApp: { capable: false, title: 'SRP INT', statusBarStyle: 'default' },
};
export const viewport: Viewport = { themeColor: '#004b32' };

export default function SrpLandingPage() {
  return <div className={styles.page}>
    <a className={styles.skip} href="#main">Skip to content</a>
    <header className={styles.header}>
      <Link href="https://srprl33.com/" className={styles.brand} aria-label="SRP INT home"><Image src="/images/srp-logo.png" width={64} height={64} alt="SRP International emblem" /><span><strong>SRP INT</strong><small>S.R.P. International Ltd.</small></span></Link>
      <nav aria-label="Main navigation"><a href="#office">Our office</a><Link className={styles.login} href="https://probashlink.com/admin" prefetch={false}>Staff login <ArrowUpRight size={16} aria-hidden="true" /></Link></nav>
    </header>
    <main id="main">
      <section className={styles.hero} aria-labelledby="hero-title">
        <div className={styles.heroCopy}><span className={styles.eyebrow}>RECRUITMENT · PLACEMENT</span><h1 id="hero-title">Your next chapter.<br /><em>Beyond borders.</em></h1><p>Overseas employment starts with clear guidance. Visit S.R.P. International Ltd. to discuss opportunities, requirements and the next steps for your application.</p><a className={styles.primary} href="#office">Visit our office <ArrowUpRight size={18} aria-hidden="true" /></a><div className={styles.license}><ShieldCheck size={18} aria-hidden="true" /> Recruiting licence <strong>RL-33</strong></div></div>
        <div className={styles.heroImage}><Image src="/images/srp-opportunities-banner.png" alt="SRP International banner with Saudi Arabia landmarks and the SRP RL-33 identity" width={2056} height={765} sizes="(max-width: 900px) 100vw, 65vw" preload /><div className={styles.imageCaption}><span>S.R.P. INTERNATIONAL LTD.</span><span>RL-33</span></div></div>
      </section>
      <section className={styles.services} aria-label="How we can help">
        <div><span>01</span><h2>Explore opportunities</h2><p>Discuss available roles and the requirements that apply to your application.</p></div>
        <div><span>02</span><h2>Prepare your documents</h2><p>Get guidance on the documents and steps needed for overseas employment.</p></div>
        <div><span>03</span><h2>Stay informed</h2><p>Keep in touch with the team about your application and its next steps.</p></div>
      </section>
      <section id="office" className={styles.office} aria-labelledby="office-title"><div><span className={styles.eyebrow}>LET’S TALK IN PERSON</span><h2 id="office-title">Find us in Dhaka.</h2><p>Visit our office to speak with the recruitment team.</p></div><div className={styles.address}><Building2 size={28} aria-hidden="true" /><div><h3>S.R.P. International Ltd.</h3><address>Ka-09, Kuratoli, Khilkhet<br />Dhaka-1229, 1st Floor</address><a href="https://www.google.com/maps/search/?api=1&query=Ka-09%2C%20Kuratoli%2C%20Khilkhet%2C%20Dhaka-1229" target="_blank" rel="noopener noreferrer"><MapPin size={16} aria-hidden="true" /> Find the address on Maps <ArrowUpRight size={16} aria-hidden="true" /></a><br /><a href="https://www.facebook.com/srprl33" target="_blank" rel="noopener noreferrer"><Facebook size={16} aria-hidden="true" /> Visit our Facebook Page <ArrowUpRight size={16} aria-hidden="true" /></a></div></div></section>
    </main>
    <footer className={styles.footer}><span>SRP INT · S.R.P. International Ltd. · RL-33</span><div className={styles.footerLinks}><a href="https://www.facebook.com/srprl33" target="_blank" rel="noopener noreferrer">Facebook</a><Link href="https://probashlink.com/privacy-policy">Privacy policy</Link></div></footer>
  </div>;
}
