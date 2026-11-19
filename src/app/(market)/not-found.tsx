'use client';
import Link from 'next/link';
import { useMarket } from '@/components/market/navigation';

export default function NotFound() {
  const { t, href } = useMarket();
  return <section className="mk-wrap mk-section"><h1 className="mk-title">{t('এই তথ্যটি পাওয়া যায়নি', 'We couldn’t find this page')}</h1>
    <p>{t('দেশ, কাজ বা এজেন্সির তালিকা থেকে আবার শুরু করুন।', 'Start again from the country, work or agency directory.')}</p>
    <Link className="mk-btn" href={href('/')}>{t('হোমে ফিরুন', 'Return home')}</Link></section>;
}
