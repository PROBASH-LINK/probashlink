'use client';

import Link from 'next/link';
import Image from 'next/image';
import type { CSSProperties } from 'react';
import { Building2, ChevronDown, ChevronRight, House, Info, Search } from 'lucide-react';
import { matchesOffering } from './catalog';
import { usePublicCatalog } from './PublicCatalog';
import { useMarket } from './navigation';
import s from './agency.module.css';

const normalise = (name: string) => name.toLocaleLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

export default function AgencyDirectory({ legalNames }: { legalNames: Record<string, string> }) {
  const { offerings, mode, agencies, countries, works } = usePublicCatalog();
  const { lang, t, href, params } = useMarket();
  const query = params.get('q') || '';
  const country = params.get('country') || '';
  const work = params.get('work') || '';
  const type = params.get('type') || '';
  const agencyId = params.get('agency') || '';
  const service = params.get('service') || '';
  const selected = offerings.find(item => item.id === service);
  const serviceMatches = (item: typeof offerings[number]) => !service || item.id === service || Boolean(
    selected?.opportunityType === 'information' && selected.serviceId && item.opportunityType === 'information' &&
    item.serviceId === selected.serviceId && matchesOffering(item, { country: selected.country, work: selected.work })
  );
  const relevantFor = (agency: string) => offerings.filter(item => matchesOffering(item, { country, work, agency }) && serviceMatches(item));
  const filtered = agencies.filter(agency => {
    if (agencyId && agency.id !== agencyId) return false;
    if (!normalise([agency.name, legalNames[agency.id], agency.id].join(' ')).includes(normalise(query))) return false;
    if (type && agency.type !== type) return false;
    return (!country && !work && !service) || relevantFor(agency.id).length > 0;
  });
  const hasFilter = Boolean(query || country || work || type || agencyId || service);

  const directory = href('/agencies');
  return <>
    <section className="pl-pagehead" data-variant="directory">
      <div className={'mk-wrap pl-pagehead__inner ' + s.head}>
        <nav className="pl-crumbs" aria-label={t('পৃষ্ঠার অবস্থান', 'Breadcrumb')}>
          <Link href={href('/')}><House aria-hidden="true" />{t('হোম', 'Home')}</Link>
          <ChevronRight aria-hidden="true" />
          <span aria-current="page">{t('এজেন্সি', 'Agencies')}</span>
        </nav>
        {mode === 'demo' && <span className="pl-badge"><Info size={16} aria-hidden="true" />{t('নমুনা তথ্য', 'Sample information')}</span>}
        <h1>{t('আপনার প্রয়োজনের এজেন্সি খুঁজুন', 'Find an agency for your needs')}</h1>
        <p className="pl-lead">{t('পরিচয়, সেবা ও লাইসেন্সের তথ্য এক জায়গায়।', 'Explore agency profiles, services and registration details.')}</p>
        <form action="/agencies" method="get" key={[query, country, work, type, agencyId].join('|')} className={'pl-filterbar ' + s.filters} aria-label={t('এজেন্সি অনুসন্ধান', 'Agency search')}>
          {lang === 'en' && <input type="hidden" name="lang" value="en" />}
          {service && <input type="hidden" name="service" value={service}/>}
          {agencyId && <input type="hidden" name="agency" value={agencyId} />}
          <label className={'pl-field ' + s.nameField}>
            <span>{t('এজেন্সির নাম', 'Agency name')}</span>
            <input className="pl-input" type="search" name="q" placeholder={t('এজেন্সির নাম লিখুন', 'Search by agency name')} defaultValue={query} maxLength={100} />
          </label>
          <label className="pl-field">
            <span>{t('দেশ', 'Country')}</span>
            <span className="pl-select">
              <select name="country" defaultValue={country}>
                <option value="">{t('সব দেশ', 'All countries')}</option>
                {countries.map(item => <option value={item.id} key={item.id}>{item[lang]}</option>)}
              </select>
              <ChevronDown aria-hidden="true" />
            </span>
          </label>
          <label className="pl-field">
            <span>{t('কাজের ধরন', 'Type of work')}</span>
            <span className="pl-select">
              <select name="work" defaultValue={work}>
                <option value="">{t('সব ধরনের কাজ', 'All work types')}</option>
                {works.map(item => <option value={item.id} key={item.id}>{item[lang]}</option>)}
              </select>
              <ChevronDown aria-hidden="true" />
            </span>
          </label>
          <label className="pl-field">
            <span>{t('প্রতিষ্ঠানের ধরন', 'Organisation type')}</span>
            <span className="pl-select">
              <select name="type" defaultValue={type}>
                <option value="">{t('সব ধরনের প্রতিষ্ঠান', 'All organisation types')}</option>
                <option value="recruiting">{t('রিক্রুটিং', 'Recruiting')}</option>
                <option value="travel">{t('ট্রাভেল', 'Travel')}</option>
              </select>
              <ChevronDown aria-hidden="true" />
            </span>
          </label>
          <button className="pl-btn pl-btn--primary" type="submit"><Search aria-hidden="true" />{t('এজেন্সি খুঁজুন', 'Find agencies')}</button>
        </form>
      </div>
    </section>
    <div className={'mk-wrap ' + s.results}>
      <div className={s.noticeRow}>
        <p className="pl-note"><Info aria-hidden="true" />{mode === 'published' ? t('এজেন্সির প্রকাশিত তথ্য প্রোফাইলে দেখুন।', 'See the published details in each agency profile.') : t('নমুনা সেবা দেখানো হয়েছে। এজেন্সির পরিচয় ও নথির উৎস প্রোফাইলে দেখুন।', 'Services are examples. Each profile lists its agency details and the source of registration information.')}</p>
        {hasFilter && <Link className="pl-link" href={directory}>{t('ফিল্টার মুছুন', 'Clear filters')}</Link>}
      </div>
      {!agencies.length ? <section className="pl-empty" role="status">
        <Building2 aria-hidden="true" />
        <p>{t('এই মুহূর্তে প্রকাশিত এজেন্সি নেই।', 'No agencies are currently published.')}</p>
      </section> : !filtered.length ? <section className="pl-empty" role="status">
        <Search aria-hidden="true" />
        <h2>{t('মিল পাওয়া যায়নি', 'No matching agencies')}</h2>
        <p>{t('এই নাম বা নির্বাচিত দেশ, কাজ ও প্রতিষ্ঠানের ধরনের সঙ্গে কোনো এজেন্সি মেলেনি।', 'No agency matches this name or combination of country, work and organisation type.')}</p>
        <Link className="pl-btn pl-btn--secondary" href={directory}>{t('সব এজেন্সি দেখুন', 'Show all agencies')}</Link>
      </section> : <ul className="pl-ledger">
        {filtered.map(agency => {
          const profilePath = '/agencies/' + agency.id;
          const relevant = relevantFor(agency.id);
          const context = {country,work,type,agency:agency.id,service:service?relevant[0]?.id:undefined};
          const workNames = [...new Set(relevant.map(item => item.work))].slice(0, 2)
            .map(id => works.find(item => item.id === id)?.[lang]).filter(Boolean).join(', ');
          return <li key={agency.id} className="pl-ledger-row" style={{ '--agency': agency.color } as CSSProperties}>
            <span className={agency.logo ? "pl-agency-logo" : "pl-monogram"} aria-hidden="true">{agency.logo ? <Image src={agency.logo} width={60} height={44} alt="" unoptimized/> : agency.initial}</span>
            <span className="pl-ledger-row__main">
              <Link className="pl-ledger-row__name" href={href(profilePath, context)}>{agency.name}</Link>
              <span className="pl-ledger-row__type">{agency.type === 'travel' ? t('ট্রাভেল প্রতিষ্ঠান', 'Travel organisation') : t('রিক্রুটিং প্রতিষ্ঠান', 'Recruiting organisation')}</span>
              {workNames && <span className="pl-ledger-row__type">{workNames}</span>}
            </span>
            <span className="pl-ledger-row__extra">
              <Link className="pl-link" href={href(profilePath, { ...context, tab: 'office' })}>{t('অফিস', 'Office')}</Link>
              <Link className="pl-link" href={href(profilePath, { ...context, tab: 'licence' })}>{agency.type === 'travel' ? t('নিবন্ধনের তথ্য', 'Registration') : t('লাইসেন্সের তথ্য', 'Licence')}</Link>
            </span>
            <ChevronRight size={20} aria-hidden="true" />
          </li>;
        })}
      </ul>}
      {selected&&<p>{t("নির্বাচিত সেবা","Selected service")} · {selected[lang]}</p>}
      <nav className={s.joinLine}><Link href={href("/how-it-works",{country,work,type,agency:agencyId,service})}>{t("আবেদনের নির্দেশনা","Application guidance")}</Link> · <Link href={href("/contact",{country,work,type,agency:agencyId,service})}>{t("যোগাযোগ","Contact")}</Link></nav>
      <p className={s.joinLine}>{t('আপনি কি এজেন্সি পরিচালনা করেন? ', 'Do you run an agency? ')}<Link className="pl-link" href={href('/agency-join')}>{t('এজেন্সি হিসেবে যুক্ত হোন', 'Join as an agency')}</Link></p>
    </div>
  </>;
}
