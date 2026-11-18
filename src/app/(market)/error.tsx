'use client';
import { useMarket } from '@/components/market/navigation';

export default function ErrorPage({ reset }: { reset: () => void }) {
  const { t } = useMarket();
  return <section className="mk-wrap mk-section"><h1 className="mk-title">{t('তথ্য খোলা যায়নি', 'This page could not load')}</h1>
    <button type="button" className="mk-btn" onClick={reset}>{t('আবার চেষ্টা করুন', 'Try again')}</button></section>;
}
