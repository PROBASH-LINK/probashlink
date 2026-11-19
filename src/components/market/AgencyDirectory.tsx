'use client';

import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, Building2, FileText, Info, Layers3, Search, UsersRound } from 'lucide-react';
import { countries, matchesOffering, works } from './catalog';
import { WhatsAppMark, WorkIcon } from './MarketIcons';
import { usePublicCatalog } from './PublicCatalog';
import { useMarket } from './navigation';
import s from './agency.module.css';

const normalise = (name: string) => name.toLocaleLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

export default function AgencyDirectory({ legalNames }: { legalNames: Record<string, string> }) {
  const { offerings, mode, agencies } = usePublicCatalog();
  const { lang, t, href, params } = useMarket();
  const query = params.get('q') || '';
  const country = params.get('country') || '';
  const work = params.get('work') || '';
  const type = params.get('type') || '';
  const agencyId = params.get('agency') || '';
  const filtered = agencies.filter(agency => {
    if (agencyId && agency.id !== agencyId) return false;
    if (!normalise([agency.name, legalNames[agency.id], agency.id].join(' ')).includes(normalise(query))) return false;
    if (type && agency.type !== type) return false;
    return (!country && !work) || offerings.some(item => matchesOffering(item, { country, work, agency: agency.id }));
  });
  const hasFilter = Boolean(query || country || work || type || agencyId);
  const context = { country, work };
  const directory = href('/agencies');
  return <>
    <section className={s.hero}>
      <Image className={s.heroPhoto} src="/market/agency-hero.webp" alt="" width={750} height={400} priority />
      <div className={'mk-wrap ' + s.heroInner}>
        <span className="mk-kicker">{mode === 'demo' ? t('ডিজাইন প্রিভিউ • নমুনা তথ্য', 'Design preview • Sample data') : t('প্রকাশিত সেবার তথ্য', 'Published service information')}</span>
        <h1>{t('আপনার প্রয়োজনের', 'Find an agency')}<br /><em>{t('এজেন্সি খুঁজুন', 'for your needs')}</em></h1>
        <p>{t('পরিচয়, সেবা ও লাইসেন্সের তথ্য এক জায়গায়।', 'Explore agency profiles, services and registration details.')}</p>
      </div>
    </section>
    <div className={'mk-wrap ' + s.directory}>
      <form action="/agencies" method="get" key={[query, country, work, type, agencyId].join('|')} className={'mk-card ' + s.searchPanel} aria-label={t('এজেন্সি অনুসন্ধান', 'Agency search')}>
        {lang === 'en' && <input type="hidden" name="lang" value="en" />}
        {agencyId && <input type="hidden" name="agency" value={agencyId} />}
        <label className={s.searchField}><Search size={19} /><input type="search" name="q" aria-label={t('এজেন্সির নাম', 'Agency name')} placeholder={t('এজেন্সির নাম লিখুন', 'Search by agency name')} defaultValue={query} maxLength={100} /></label>
        <select name="country" aria-label={t('দেশ', 'Country')} defaultValue={country}>
          <option value="">{t('সব দেশ', 'All countries')}</option>
          {countries.map(item => <option value={item.id} key={item.id}>{item[lang]}</option>)}
        </select>
        <select name="work" aria-label={t('কাজের ধরন', 'Work category')} defaultValue={work}>
          <option value="">{t('কাজের ধরন', 'Work category')}</option>
          {works.map(item => <option value={item.id} key={item.id}>{item[lang]}</option>)}
        </select>
        <select name="type" aria-label={t('প্রতিষ্ঠানের ধরন', 'Institution type')} defaultValue={type}>
          <option value="">{t('প্রতিষ্ঠানের ধরন', 'Institution type')}</option>
          <option value="recruiting">{t('রিক্রুটিং', 'Recruiting')}</option><option value="travel">{t('ট্রাভেল', 'Travel')}</option>
        </select>
        <button className="mk-btn" type="submit"><Search size={19} />{t('এজেন্সি খুঁজুন', 'Find agencies')}</button>
      </form>
      <div className={s.notice}><Info size={19} /><span>{mode === 'published' ? t('এজেন্সির প্রকাশিত তথ্য প্রোফাইলে দেখুন।', 'See the published details in each agency profile.') : t('নমুনা সেবা দেখানো হয়েছে। এজেন্সির পরিচয় ও নথির উৎস প্রোফাইলে দেখুন।', 'Services are examples. Each profile lists its agency details and the source of registration information.')}</span>
        {hasFilter && <Link href={directory}>{t('ফিল্টার মুছুন', 'Clear filters')}</Link>}
      </div>
      {!filtered.length && <div className={'mk-card ' + s.empty} role="status"><Search size={30} /><h2>{t('মিল পাওয়া যায়নি', 'No matching agencies')}</h2><p>{t('এই নাম বা নির্বাচিত দেশ, কাজ ও প্রতিষ্ঠানের ধরনের সঙ্গে কোনো এজেন্সি মেলেনি।', 'No agency matches this name or combination of country, work and institution type.')}</p><Link className="mk-btn secondary" href={directory}>{t('সব এজেন্সি দেখুন', 'Show all agencies')}</Link></div>}
      <div className={s.grid}>
        {filtered.map(agency => {
          const profilePath = '/agencies/' + agency.id;
          const relevant = offerings.filter(item => matchesOffering(item, { country, work, agency: agency.id }));
          const categories = [...new Set(relevant.map(item => item.work))].slice(0, 2).map(id => works.find(item => item.id === id)!);
          return <article key={agency.id} className={'mk-card ' + s.card}>
            <Link href={href(profilePath, context)} aria-label={agency.name} tabIndex={-1}><Image className={s.cover} src={agency.image} alt="" width={440} height={200} /></Link>
            <div className={s.cardBody}>
              <h2 className={s.agencyTitle}><span className={s.monogram} style={{ color: agency.color }}>{agency.initial}</span><Link href={href(profilePath, context)}>{agency.name}</Link></h2>
              <div className={s.tags}>{categories.map(item => <span key={item.id}><WorkIcon work={item.id} size={16} />{item[lang]}</span>)}</div>
              <div className={s.detailsLinks}>
                <Link href={href(profilePath, { ...context, tab: 'office' })}><Building2 size={17} />{t('অফিসের তথ্য', 'Office')}</Link>
                <Link href={href(profilePath, { ...context, tab: 'licence' })}><FileText size={17} />{agency.type === 'travel' ? t('নিবন্ধনের তথ্য', 'Registration') : t('লাইসেন্সের তথ্য', 'Licence')}</Link>
              </div>
              <Link className="mk-btn" href={href(profilePath, context)}>{t('প্রোফাইল দেখুন', 'View profile')}<ArrowRight size={17} /></Link>
            </div>
          </article>;
        })}
        <article className={'mk-card ' + s.joinCard}>
          <span className={s.joinIcon}><Building2 size={38} /></span>
          <h2>{t('আপনার এজেন্সি যুক্ত করুন', 'List your agency')}</h2>
          <p>{t('প্রতিষ্ঠানের পরিচয়, দেশ ও সেবার তথ্য দিয়ে পার্টনার আবেদনের ধাপগুলো দেখুন।', 'Explore the partner application with your organisation, destinations and services.')}</p>
          <Link className="mk-btn secondary" href={href('/agency-join')}>{t('এজেন্সি হিসেবে যুক্ত হোন', 'Become a partner')}<ArrowRight size={18} /></Link>
        </article>
      </div>
      <nav className={s.steps} aria-label={t('আরও দেখুন', 'Explore more')}>
        <Link href={href('/how-it-works')}><UsersRound /><span>{t('কীভাবে কাজ করে', 'How it works')}</span></Link>
        <Link href={href('/jobs', { ...context, agency: agencyId })}><Layers3 /><span>{t('সেবার তথ্য জানুন', 'Explore services')}</span></Link>
        <Link href={href('/contact', { ...context, agency: agencyId })}><WhatsAppMark size={25} className={s.whatsapp} /><span>{t('কেন্দ্রীয় WhatsApp', 'Central WhatsApp')}</span></Link>
      </nav>
    </div>
  </>;
}
