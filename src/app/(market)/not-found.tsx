'use client';
import Link from 'next/link';
import { SearchX } from 'lucide-react';
import { useMarket } from '@/components/market/navigation';
import s from '@/components/market/support.module.css';

export default function NotFound() {
  const { t, href } = useMarket();
  return <section className="mk-wrap pl-section"><div className={`pl-empty ${s.state}`}>
    <SearchX aria-hidden="true"/>
    <h1 className="pl-h2">{t('এই তথ্যটি পাওয়া যায়নি', 'We couldn’t find this page')}</h1>
    <p>{t('দেশ, কাজ বা এজেন্সির তালিকা থেকে আবার শুরু করুন।', 'Start again from the country, work or agency directory.')}</p>
    <Link className="pl-btn pl-btn--primary" href={href('/')}>{t('হোমে ফিরুন', 'Return home')}</Link>
  </div></section>;
}
