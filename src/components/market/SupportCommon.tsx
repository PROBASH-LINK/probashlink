'use client';

import Link from 'next/link';
import { ArrowRight, ChevronDown, CircleHelp, Home } from 'lucide-react';
import { useMarket } from './navigation';
import { WhatsAppMark } from './MarketIcons';
import { useMarketContact } from './MarketContactContext';
import { usePublicCatalog } from './PublicCatalog';
import s from './support.module.css';

export function contactSelection(params: Pick<URLSearchParams, 'get'>) {
  return Object.fromEntries(['country', 'work', 'agency', 'service'].map(key => [key, params.get(key) || undefined]));
}

export type Copy = readonly [string, string];
export type Question = { question: Copy; answer: Copy };

export function PreviewLabel() {
  const { t } = useMarket();
  const { mode } = usePublicCatalog();
  if (mode === 'published') return null;
  return <span className="mk-kicker">{t('ডিজাইন প্রিভিউ • নমুনা তথ্য', 'Design preview • Sample information')}</span>;
}

export function SupportCrumb({ label }: { label: string }) {
  const { href, t } = useMarket();
  return <nav aria-label={t('পাতার অবস্থান', 'Breadcrumb')} className={s.crumb}>
    <Link href={href('/')}><Home size={16} /> {t('হোম', 'Home')}</Link>
    <span aria-hidden="true">/</span><span aria-current="page">{label}</span>
  </nav>;
}

export function Questions({ rows, firstOpen = false }: { rows: Question[]; firstOpen?: boolean }) {
  const { t } = useMarket();
  return <div className={s.questions}>
    {rows.map(({ question, answer }, i) => <details key={question[1]} open={firstOpen && i === 0 || undefined}>
      <summary><CircleHelp size={21} /><span>{t(...question)}</span><ChevronDown size={18} /></summary>
      <p>{t(...answer)}</p>
    </details>)}
  </div>;
}

export function ContactBanner({ title, text }: { title: Copy; text: Copy }) {
  const { t, href, params } = useMarket();
  const contact = useMarketContact();
  return <section className={s.contactBanner}>
    <span className={s.bannerIcon} aria-hidden="true"><WhatsAppMark size={34} /></span>
    <div><h2>{t(...title)}</h2><p>{t(...text)} {contact && <bdi dir="ltr">{contact.display}</bdi>}</p></div>
    <Link className="mk-btn" href={href('/contact', contactSelection(params))}><WhatsAppMark size={20}/>{t('WhatsApp-এ কথা বলুন', 'Discuss on WhatsApp')}<ArrowRight size={18}/></Link>
  </section>;
}
