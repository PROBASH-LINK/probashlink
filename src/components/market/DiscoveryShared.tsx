'use client';

import { Fragment } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { BusFront, Cable, ChevronDown, ChevronRight, CircleHelp, ConciergeBell, HardHat, Headphones, House, Info, Package, Wrench } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Flag } from './MarketIcons';
import { usePublicCatalog } from './PublicCatalog';
import { useMarket } from './navigation';
import type { Bilingual, FilterValues, Offering } from './catalog';
import { offerContext } from './catalog';
import s from './discovery.module.css';

export const workIcons: Record<string, LucideIcon> = {
  construction: HardHat, driving: BusFront, hospitality: ConciergeBell,
  electrical: Cable, maintenance: Wrench, logistics: Package, support: Headphones,
};

/** Joins class names, skipping module classes that are absent (for example in tests). */
export function cx(...names: (string | false | undefined)[]) {
  return names.filter(Boolean).join(' ');
}

export function readFilters(params: Pick<URLSearchParams, 'get'>): FilterValues {
  return { country: params.get('country') || undefined, work: params.get('work') || undefined, agency: params.get('agency') || undefined };
}

/** Demo mode only. Published pages show no kicker (spec §6, §8c). */
export function PreviewBadge() {
  const { mode } = usePublicCatalog();
  const { t } = useMarket();
  return mode === 'demo' ? <span className="pl-badge"><Info size={16} aria-hidden="true" />{t('নমুনা তথ্য', 'Sample information')}</span> : null;
}

export function ExampleBadge({ information = false }: { information?: boolean } = {}) {
  const { mode } = usePublicCatalog();
  const { t } = useMarket();
  return <p className="pl-note"><Info aria-hidden="true" />{information
    ? t('কাজ সম্পর্কে তথ্য। এখনকার সুযোগ সম্পর্কে এজেন্সির কাছে জেনে নিন।', 'Work information. Ask an agency about current openings.')
    : mode === 'demo' ? t('সেবার উদাহরণ। এটি সক্রিয় নিয়োগ নয়।', 'Service example. This is not an active vacancy.')
    : t('প্রকাশিত সেবা। বর্তমান প্রাপ্যতা এজেন্সির কাছে জেনে নিন।', 'Published service. Confirm current availability with the agency.')}</p>;
}

export function Breadcrumbs({ items }: { items: { label: string; url?: string }[] }) {
  const { t, href } = useMarket();
  return <nav className="pl-crumbs" aria-label={t('পৃষ্ঠার অবস্থান', 'Breadcrumb')}>
    <Link href={href('/')}><House aria-hidden="true" />{t('হোম', 'Home')}</Link>
    {items.map((item, i) => <Fragment key={i}><ChevronRight aria-hidden="true" />
      {item.url ? <Link href={item.url}>{item.label}</Link> : <span aria-current="page">{item.label}</span>}</Fragment>)}
  </nav>;
}

/** A work or service tile: thumbnail plus name, no end arrow. Callers place it in `ul.pl-tile-grid > li`. */
export function Tile({ href, image, title }: { href: string; image: string; title: string }) {
  return <Link href={href} className="pl-tile">
    <span className="pl-tile__img"><Image src={image} alt="" fill unoptimized sizes="72px" /></span>
    <span className="pl-tile__name">{title}</span>
  </Link>;
}

/** One result row with a single stretched title link; the agency link is raised above it. */
export function ServiceCard({ offer, chosenAgency, image }: { offer: Offering; chosenAgency?: string; image?: string }) {
  const { agencies, countries } = usePublicCatalog();
  const { t, href } = useMarket();
  const country = countries.find(c => c.id === offer.country);
  const agency = agencies.find(a => a.id === offer.agency);
  const ctx = offerContext(offer, chosenAgency);
  const openTopic = offer.opportunityType === 'information' && !chosenAgency;
  return <article className="pl-row pl-row--lg">
    <span className="pl-row__img"><Image src={image || offer.image} alt="" fill unoptimized sizes="112px" /></span>
    <div className="pl-row__main">
      <h2 className="pl-row__title"><Link href={href('/jobs/' + offer.id, ctx)}>{t(offer.bn, offer.en)}</Link></h2>
      <p className="pl-row__meta">
        {country && <span><Flag country={country.id} width={24} />{t(country.bn, country.en)}</span>}
        {openTopic || !agency ? <span className="pl-row__agency">{t('কাজ সম্পর্কে তথ্য', 'Work information')}</span>
          : <Link className={s.agencyLink} href={href('/agencies/' + agency.id, ctx)}>{agency.name}</Link>}
      </p>
    </div>
    <ChevronRight aria-hidden="true" />
  </article>;
}

/** Honest help: there is no live chat, so the strip leads to common questions (spec §6 contact honesty). */
export function SupportStrip(_props: {values?: FilterValues & {type?: 'travel'|'recruiting'}} = {}) {
  const { t, href } = useMarket();
  return <section className={cx('pl-card', s.support)} aria-labelledby="discovery-support-title">
    <CircleHelp aria-hidden="true" />
    <div>
      <h2 id="discovery-support-title" className="pl-h3">{t('সঠিক তথ্য খুঁজে পাচ্ছেন না?', "Can't find what you need?")}</h2>
      <p>{t('দেশ বা কাজের ধরন বদলে দেখুন, অথবা সাধারণ প্রশ্নের উত্তর পড়ুন।', 'Try another country or type of work, or read the answers to common questions.')}</p>
    </div>
    <Link className="pl-btn pl-btn--secondary" href={href('/help')}>{t('সাধারণ প্রশ্নের উত্তর দেখুন', 'Read common questions')}</Link>
  </section>;
}

/** A real three-step sequence, numbered ১ ২ ৩ / 1 2 3. */
export function Steps({ service, chosenAgency }: { service?: Offering; chosenAgency?: string }) {
  const { t, href } = useMarket();
  const ctx = service ? offerContext(service, chosenAgency) : {};
  const agencyId = service && (chosenAgency || service.opportunityType !== 'information') ? service.agency : undefined;
  const steps = [
    { n: t('১', '1'), title: t('তথ্য দেখুন', 'Explore services'), to: href('/jobs', ctx) },
    { n: t('২', '2'), title: t('এজেন্সি জানুন', 'Meet the agency'), to: href(agencyId ? '/agencies/' + agencyId : '/agencies', ctx) },
    agencyId
      ? { n: t('৩', '3'), title: t('লাইসেন্স যাচাই করুন', 'Check the licence'), to: href('/agencies/' + agencyId, { ...ctx, tab: 'licence' }) }
      : { n: t('৩', '3'), title: t('সাধারণ প্রশ্ন দেখুন', 'Read common questions'), to: href('/help') },
  ];
  return <ol role="list" className="pl-steps pl-steps--row">{steps.map(step => <li key={step.n}>
    <span className="pl-steps__n" aria-hidden="true">{step.n}</span>
    <h3><Link className="pl-link" href={step.to}>{step.title}</Link></h3>
  </li>)}</ol>;
}

export function Faq({ entries }: { entries: { question: Bilingual; answer: Bilingual }[] }) {
  const { t } = useMarket();
  return <div className="pl-faq">{entries.map(({ question, answer }) => <details key={question.en}>
    <summary><CircleHelp aria-hidden="true" /><span>{t(question.bn, question.en)}</span><ChevronDown aria-hidden="true" /></summary>
    <p>{t(answer.bn, answer.en)}</p></details>)}</div>;
}
