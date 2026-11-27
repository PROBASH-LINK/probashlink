import {OfficialContactAction} from '@/components/market/PublicChannels';
import PublicMarketLayout from '@/components/market/PublicMarketLayout';
import {loadMarketplaceDirectory} from '@/components/market/central-catalog.server';
import {catalogWorkOptions, countries} from '@/components/market/catalog';
import {cinematicHeroSlides} from '@/components/market/cinematic-hero';
import Link from 'next/link';

export default async function ApplyPage({ searchParams }: PageProps<'/apply'>) {
  const params = await searchParams;
  const english = params.lang === 'en';
  const statusInquiry = params.intent === 'status';
  const locale = english ? '?lang=en' : '';
  const selection = new URLSearchParams(english ? 'lang=en' : '');
  for (const key of ['country', 'work', 'agency', 'service']) {
    const value = params[key];
    if (typeof value === 'string' && value) selection.set(key, value);
  }
  const suffix = selection.size ? '?' + selection.toString() : '';
  const directory = await loadMarketplaceDirectory();
  const language = english ? 'en' : 'bn';
  const interest = cinematicHeroSlides.find(slide=>slide.id===params.interest)?.label[language];
  const topic = [...new Set([interest,directory.offerings.find(row => row.id === selection.get('service'))?.[language],
    countries.find(row => row.id === selection.get('country'))?.[language],
    catalogWorkOptions(directory.offerings).find(row => row.id === selection.get('work'))?.[language],
    directory.agencies.find(row => row.id === selection.get('agency'))?.name].filter(Boolean))].join(' · ');
  return <PublicMarketLayout><section className="mx-auto max-w-2xl space-y-4 px-5 py-12" lang={english ? 'en' : 'bn'}>
    <h1 className="text-2xl font-semibold">{statusInquiry ? (english ? 'Request application status' : 'আবেদনের খবর নিন') : (english ? 'Online application' : 'অনলাইন আবেদন')}</h1>
    <p>{statusInquiry ? (english ? 'Contact the PROBASH LINK team for an update on your application.' : 'আপনার আবেদনের সর্বশেষ তথ্য জানতে PROBASH LINK টিমের সঙ্গে যোগাযোগ করুন।') : (english ? 'Start your application with the PROBASH LINK team on WhatsApp.' : 'WhatsApp-এ PROBASH LINK টিমের সঙ্গে আবেদন শুরু করুন।')}</p>
    <OfficialContactAction bn={!english} topic={topic} statusInquiry={statusInquiry}/>
    <nav className="flex flex-wrap gap-x-5 gap-y-3" aria-label={english ? 'Next steps' : 'পরবর্তী ধাপ'}>
      <Link href={'/how-it-works' + suffix} className="underline">{english ? 'Application guidance' : 'আবেদনের নির্দেশনা'}</Link>
      <Link href={'/agencies' + suffix} className="underline">{english ? 'View agencies' : 'এজেন্সিগুলো দেখুন'}</Link>
      <Link href={'/' + locale} className="underline">{english ? 'Back to home' : 'ওয়েবসাইটের প্রথম পাতায় ফিরুন'}</Link>
    </nav>
  </section></PublicMarketLayout>;
}
