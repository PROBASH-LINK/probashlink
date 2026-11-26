'use client';

import Link from 'next/link';
import { ChevronDown, ChevronRight, CircleHelp, House, Info } from 'lucide-react';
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

/** Demo-mode badge for a page head; published pages show nothing. */
export function PreviewLabel() {
  const { t } = useMarket();
  const { mode } = usePublicCatalog();
  if (mode === 'published') return null;
  return <span className="pl-badge"><Info size={16} aria-hidden="true"/>{t('নমুনা তথ্য', 'Sample information')}</span>;
}

export function SupportCrumb({ label }: { label: string }) {
  const { href, t } = useMarket();
  return <nav aria-label={t('পাতার অবস্থান', 'Breadcrumb')} className="pl-crumbs">
    <Link href={href('/')}><House size={16} aria-hidden="true"/>{t('হোম', 'Home')}</Link>
    <ChevronRight size={14} aria-hidden="true"/>
    <span aria-current="page">{label}</span>
  </nav>;
}

export function Questions({ rows, firstOpen = false }: { rows: Question[]; firstOpen?: boolean }) {
  const { t } = useMarket();
  return <div className="pl-faq">
    {rows.map(({ question, answer }, i) => <details key={question[1]} open={firstOpen && i === 0 || undefined}>
      <summary><CircleHelp size={20} aria-hidden="true"/><span>{t(...question)}</span><ChevronDown size={20} aria-hidden="true"/></summary>
      <p>{t(...answer)}</p>
    </details>)}
  </div>;
}

/** Contact honesty (spec §6): nothing renders unless a public contact is configured. */
export function ContactBanner({ title, text }: { title: Copy; text: Copy }) {
  const { t, href, params } = useMarket();
  const contact = useMarketContact();
  if (!contact) return null;
  return <section className={`pl-card ${s.banner}`}>
    <span className={s.bannerIcon} aria-hidden="true"><WhatsAppMark size={24}/></span>
    <div className={s.bannerText}><h2 className="pl-h3">{t(...title)}</h2><p>{t(...text)} <bdi dir="ltr">{contact.display}</bdi></p></div>
    <Link className="pl-btn pl-btn--secondary" href={href('/contact', contactSelection(params))}><WhatsAppMark size={20}/>{t('WhatsApp-এ কথা বলুন', 'Discuss on WhatsApp')}</Link>
  </section>;
}
