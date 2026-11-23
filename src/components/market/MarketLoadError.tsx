'use client';
import { useMarket } from '@/components/market/navigation';

export default function MarketLoadError({ reset }: { reset?: () => void }) {
  const { t } = useMarket();
  return <section className="mk-wrap mk-section" role="status" data-market-source="unavailable"><h1 className="mk-title">{t('তথ্য খোলা যায়নি', 'This page could not load')}</h1>
    <button type="button" className="mk-btn" onClick={reset ?? (() => window.location.reload())}>{t('আবার চেষ্টা করুন', 'Try again')}</button></section>;
}
