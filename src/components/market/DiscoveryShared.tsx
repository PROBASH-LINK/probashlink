'use client';

import Link from 'next/link';
import Image from 'next/image';
import { ArrowRight, BriefcaseBusiness, Building2, BusFront, ChevronRight, CircleHelp, ConciergeBell, Globe2, HardHat, Headphones, House, Info, Cable, Package, Search, Wrench } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Flag, WhatsAppMark } from './MarketIcons';
import { usePublicCatalog } from './PublicCatalog';
import { useMarket } from './navigation';
import type { Bilingual, FilterValues, Offering } from './catalog';
import { offerContext } from './catalog';
import s from './discovery.module.css';

export const workIcons: Record<string, LucideIcon> = {
  construction: HardHat, driving: BusFront, hospitality: ConciergeBell,
  electrical: Cable, maintenance: Wrench, logistics: Package, support: Headphones,
};

export function readFilters(params: Pick<URLSearchParams, 'get'>): FilterValues {
  return { country: params.get('country') || undefined, work: params.get('work') || undefined, agency: params.get('agency') || undefined };
}

export function PreviewBadge() {
  const { mode } = usePublicCatalog();
  const { t } = useMarket();
  return <span className={s.preview}>{mode === 'demo' ? t('ডিজাইন প্রিভিউ • নমুনা তথ্য', 'Design preview • Sample information') : t('প্রকাশিত সেবার তথ্য', 'Published service information')}</span>;
}

export function ExampleBadge({information=false}:{information?:boolean}={}) {
  const { mode } = usePublicCatalog();
  const { t } = useMarket();
  return <span className={s.example}><Info size={16} />{information ? t('কাজ সম্পর্কে তথ্য জানতে অনুসন্ধান করুন','Work information · Ask about current openings') : mode === 'demo' ? t('সেবার উদাহরণ • সক্রিয় নিয়োগ নয়', 'Service example • No active vacancy') : t('প্রকাশিত সেবা • বর্তমান প্রাপ্যতা জেনে নিন', 'Published service • Confirm current availability')}</span>;
}

export function Breadcrumbs({ items }: { items: { label: string; url?: string }[] }) {
  const { t, href } = useMarket();
  return <nav className={s.crumbs} aria-label={t('পৃষ্ঠার অবস্থান', 'Breadcrumb')}>
    <Link href={href('/')}><House size={16} />{t('হোম', 'Home')}</Link>
    {items.map((item, i) => <span key={i}><ChevronRight size={14} />{item.url ? <Link href={item.url}>{item.label}</Link> : <span aria-current="page">{item.label}</span>}</span>)}
  </nav>;
}

export function Photo({ src, alt, priority = false, sizes = '(max-width: 680px) 92vw, 36vw' }: { src: string; alt: string; priority?: boolean; sizes?: string }) {
  return <Image src={src} alt={alt} fill sizes={sizes} priority={priority} className={s.photo} />;
}

export function Tile({ href, image, title, icon: Icon, country }: { href: string; image: string; title: string; icon?: LucideIcon; country?: string }) {
  return <Link href={href} className={s.tile}>
    <span className={s.tilePhoto}><Photo src={image} alt="" /></span>
    <span className={s.tileCaption}>{Icon && <Icon size={23} />}{country && <Flag country={country} />}<strong>{title}</strong><ArrowRight size={19} className={s.endIcon} /></span>
  </Link>;
}

export function ServiceCard({ offer, chosenAgency }: { offer: Offering; chosenAgency?:string }) {
  const { agencies, countries, works, central } = usePublicCatalog();
  const { t, href } = useMarket();
  const country = countries.find(c => c.id === offer.country)!;
  const agency = agencies.find(a => a.id === offer.agency)!;
  const work = works.find(w => w.id === offer.work)!;
  const Icon = workIcons[work.id] || BriefcaseBusiness;
  const ctx = offerContext(offer,chosenAgency);
  const openTopic=offer.opportunityType==='information' && !chosenAgency;
  return <article className={s.serviceCard}>
    <Link className={s.resultPhoto} data-photo={offer.image} href={href('/jobs/' + offer.id, ctx)} aria-label={t(offer.bn, offer.en)} tabIndex={-1}>
      <Photo src={offer.image} alt="" sizes="(max-width: 600px) 90vw, (max-width: 1100px) 25vw, 16vw" />
    </Link>
    <div className={s.resultInfo}>
      <span className={s.countryLabel}><Flag country={country.id} /> {t(country.bn, country.en)}</span>
      <h2><Link href={href('/jobs/' + offer.id, ctx)}>{t(offer.bn, offer.en)}</Link></h2>
      {openTopic ? <span className={s.agencyName}>{t('কাজ সম্পর্কে তথ্য','Work information')}</span> : <Link className={s.agencyName} href={href('/agencies/' + agency.id, ctx)} aria-label={t('এজেন্সির প্রোফাইল দেখুন', 'Agency profile') + ' · ' + agency.name}>{agency.name}</Link>}
      <span className={s.cardMeta}><Icon size={16} />{t(work.bn, work.en)}</span>
      <div className={s.cardActions}>
        <Link href={href('/jobs/' + offer.id, ctx)} className={s.outlineLink}>{t('বিস্তারিত', 'Details')}<ArrowRight size={15} /></Link>
        <Link href={central ? href('/contact',ctx) : href('/agencies/' + agency.id, ctx)} className={s.blueLink}>
          {central ? t('তথ্য জানতে চাই','Ask a question') : t('এজেন্সি দেখুন', 'Agency')}<ArrowRight size={15} />
        </Link>
      </div>
    </div>
  </article>;
}

export function SupportStrip({ values }: { values: FilterValues }) {
  const { t, href } = useMarket();
  return <section className={s.support}>
    <Headphones size={27} />
    <div><h2>{t('সঠিক তথ্য খুঁজে পাচ্ছেন না?', 'Need a hand finding information?')}</h2>
      <p>{t('দেশ, কাজ বা এজেন্সি নিয়ে PROBASH LINK-এর সঙ্গে আলোচনা করুন।', 'Discuss a country, service or agency with PROBASH LINK.')}</p></div>
    <Link className={s.tealLink} href={href('/contact', { ...values })}><WhatsAppMark size={19} />{t('WhatsApp-এ সহায়তা নিন', 'WhatsApp support')}<ArrowRight size={17} /></Link>
  </section>;
}

export function Steps({ service, chosenAgency }: { service?: Offering; chosenAgency?:string }) {
  const { t, href } = useMarket();
  const ctx = service ? offerContext(service,chosenAgency) : {};
  return <div className={s.steps}>
    <Link href={href('/jobs', ctx)}><span><Search /></span><strong>{t('তথ্য দেখুন', 'Explore services')}</strong></Link>
    <Link href={href(service && (chosenAgency || service.opportunityType!=='information') ? '/agencies/' + service.agency : '/agencies', ctx)}><span><Building2 /></span><strong>{t('এজেন্সি জানুন', 'Meet the agency')}</strong></Link>
    <Link href={href('/contact', ctx)}><span><WhatsAppMark size={24} /></span><strong>{t('অনুসন্ধান পাঠান', 'Send an inquiry')}</strong></Link>
  </div>;
}

export function Faq({ entries }: { entries: { question: Bilingual; answer: Bilingual }[] }) {
  const { t } = useMarket();
  return <div className={s.faq}>{entries.map(({ question, answer }) => <details key={question.en}>
    <summary><CircleHelp size={18} /><strong>{t(question.bn, question.en)}</strong><ChevronRight className={s.chevron} size={18} /></summary>
    <p>{t(answer.bn, answer.en)}</p></details>)}</div>;
}

export const fieldIcons = { country: Globe2, work: BriefcaseBusiness, agency: Building2 };
