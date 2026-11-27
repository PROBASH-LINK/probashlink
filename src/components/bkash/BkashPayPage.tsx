'use client';
import {useEffect, useState} from 'react';
import {useSearchParams} from 'next/navigation';
import {formatTaka, statusLabels, type BkashStatus} from '@/lib/bkash/model';

type Link = {id: string; customerName: string; amountMinor: number; status: BkashStatus; trxId: string | null; paidAt: string | null; expiresAt: string; passportMasked: string | null; purposeLabel: {bn: string; en: string}; expired: boolean};
const resultCopy: Record<string, {bn: string; en: string; tone: 'ok' | 'warn' | 'bad'}> = {
  paid: {bn: 'পেমেন্ট সম্পন্ন হয়েছে', en: 'Payment completed', tone: 'ok'},
  pending: {bn: 'পেমেন্ট যাচাই চলছে, আবার টাকা পাঠাবেন না', en: 'Payment is being verified; do not pay again', tone: 'warn'},
  cancelled: {bn: 'পেমেন্ট বাতিল হয়েছে', en: 'Payment cancelled', tone: 'warn'},
  failed: {bn: 'পেমেন্ট ব্যর্থ হয়েছে', en: 'Payment failed', tone: 'bad'},
};
export default function BkashPayPage({token}: {token: string}) {
  const q = useSearchParams(); const result = q.get('result');
  const [lang, setLang] = useState<'bn' | 'en'>('bn'); const t = (bn: string, en: string) => lang === 'bn' ? bn : en;
  const [link, setLink] = useState<Link | null>(null); const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  useEffect(() => {
    const c = new AbortController();
    void (async () => {
      try {
        const r = await fetch('/api/bkash/link', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({token}), cache: 'no-store', signal: c.signal});
        const v = await r.json(); if (!r.ok || typeof v.amountMinor !== 'number') throw Error();
        if (!c.signal.aborted) setLink(v);
      } catch {if (!c.signal.aborted) setError(t('পেমেন্ট লিংকটি পাওয়া যাচ্ছে না বা মেয়াদ শেষ। স্টাফের সঙ্গে যোগাযোগ করুন।', 'This payment link is unavailable or expired. Contact staff.'));}
    })();
    return () => c.abort();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, result]);
  async function pay() {
    if (busy) return; setBusy(true); setError('');
    try {
      const r = await fetch('/api/bkash/start', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({token}), cache: 'no-store'});
      const v = await r.json(); if (!r.ok || typeof v.bkashUrl !== 'string') throw Error(v.error || 'BKASH_UNAVAILABLE');
      window.location.assign(v.bkashUrl);
    } catch (e) {
      const code = e instanceof Error ? e.message : '';
      setError(code === 'PAYMENT_ALREADY_PAID' ? t('এই পেমেন্ট আগেই সম্পন্ন হয়েছে।', 'This payment is already completed.') : code === 'PAYMENT_LINK_EXPIRED' ? t('লিংকের মেয়াদ শেষ।', 'The link has expired.') : t('bKash-এ সংযোগ হয়নি। কিছুক্ষণ পর আবার চেষ্টা করুন।', 'Could not reach bKash. Try again shortly.'));
      setBusy(false);
    }
  }
  const payable = link && (link.status === 'created' || link.status === 'checkout_created' || link.status === 'failed' || link.status === 'cancelled') && !link.expired;
  const banner = result && resultCopy[result];
  return <main className="min-h-screen bg-[#0B1533] text-white flex items-center justify-center p-4" lang={lang}>
    <div className="w-full max-w-md rounded-3xl bg-white text-[#0B1533] shadow-2xl overflow-hidden">
      <header className="flex items-center justify-between px-6 py-4 bg-[#0B1533] text-white">
        <div><div className="text-xs tracking-widest text-[#00C8E8]">PROBASH LINK</div><div className="font-semibold">{t('আল ইসলাহ ইন্টারন্যাশনাল', 'AL ISLAH INTERNATIONAL')}</div></div>
        <button type="button" onClick={() => setLang(lang === 'bn' ? 'en' : 'bn')} className="text-xs border border-white/30 rounded-full px-3 py-1">{lang === 'bn' ? 'EN' : 'বাংলা'}</button>
      </header>
      <div className="p-6 space-y-5">
        {banner && <div className={`rounded-xl px-4 py-3 text-sm font-semibold ${banner.tone === 'ok' ? 'bg-emerald-50 text-emerald-800' : banner.tone === 'warn' ? 'bg-amber-50 text-amber-800' : 'bg-rose-50 text-rose-800'}`}>{t(banner.bn, banner.en)}</div>}
        {!link && !error && <p className="text-sm text-gray-500">{t('লোড হচ্ছে…', 'Loading…')}</p>}
        {link && <>
          <div className="space-y-1"><div className="text-sm text-gray-500">{t(link.purposeLabel.bn, link.purposeLabel.en)}</div><div className="text-4xl font-black">{formatTaka(link.amountMinor, lang)}</div></div>
          <dl className="text-sm grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-gray-700">
            <dt className="text-gray-500">{t('নাম', 'Name')}</dt><dd className="font-semibold">{link.customerName}</dd>
            {link.passportMasked && <><dt className="text-gray-500">{t('পাসপোর্ট', 'Passport')}</dt><dd className="font-mono">{link.passportMasked}</dd></>}
            <dt className="text-gray-500">{t('অবস্থা', 'Status')}</dt><dd className="font-semibold">{link.expired && link.status !== 'paid' ? t('মেয়াদ শেষ', 'Expired') : t(statusLabels[link.status].bn, statusLabels[link.status].en)}</dd>
            {link.trxId && <><dt className="text-gray-500">{t('bKash TrxID', 'bKash TrxID')}</dt><dd className="font-mono">{link.trxId}</dd></>}
          </dl>
          {payable && <button type="button" onClick={pay} disabled={busy} className="w-full rounded-2xl bg-[#E2136E] hover:bg-[#c7105f] disabled:opacity-60 text-white font-bold py-4 text-lg flex items-center justify-center gap-2">
            <span className="inline-block bg-white text-[#E2136E] rounded px-1.5 text-sm font-black">b</span>{busy ? t('bKash-এ নিয়ে যাওয়া হচ্ছে…', 'Taking you to bKash…') : t('bKash দিয়ে পেমেন্ট করুন', 'Pay with bKash')}
          </button>}
          {link.status === 'paid' && <div className="rounded-2xl bg-emerald-50 text-emerald-900 p-4 text-sm">{t('রসিদ অফিসে সংরক্ষিত হয়েছে। প্রয়োজনে TrxID উল্লেখ করুন।', 'Your receipt is recorded at the office. Quote the TrxID if needed.')}</div>}
          <p className="text-[11px] text-gray-500 leading-relaxed">{t('আপনি bKash-এর নিজস্ব সুরক্ষিত পেজে নম্বর, OTP ও পিন দেবেন। PROBASH LINK কখনো আপনার পিন দেখে না বা সংরক্ষণ করে না।', 'You enter your number, OTP and PIN on bKash’s own secure page. PROBASH LINK never sees or stores your PIN.')}</p>
        </>}
        {error && <p className="text-sm text-rose-700">{error}</p>}
      </div>
    </div>
  </main>;
}
