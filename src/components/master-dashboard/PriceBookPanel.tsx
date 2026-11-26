'use client';
import {BookOpen, Globe2, Landmark, ShieldCheck} from 'lucide-react';
import {priceBook, priceBookVersion, type Bilingual, type PriceBookEntry} from '@/lib/saudi-hub/price-book';
import s from './price-book.module.css';

// The Saudi Hub price book (owner, 27 Nov 2026): the master's read-only reference for both channels. Public prices are
// what the website quotes; internal/B2B prices are all-inclusive and never appear on the public site. Changing a figure
// is a code change with a new version, so every quote can be traced to the version it was made under.
type Language = 'bn' | 'en';
const units: Record<PriceBookEntry['unit'], Bilingual> = {passport: {bn: 'প্রতি পাসপোর্ট', en: 'per passport'}, document: {bn: 'প্রতি কাগজ', en: 'per document'}};

export default function PriceBookPanel({language}: {language: Language}) {
  const bn = language === 'bn';
  const pick = (text: Bilingual) => bn ? text.bn : text.en;
  const money = (minor: number) => '৳' + new Intl.NumberFormat(bn ? 'bn-BD' : 'en-GB', {maximumFractionDigits: 2}).format(minor / 100);
  const officialPlus = (fee: number) => bn ? 'সরকারি ফি + ' + money(fee) : 'official fee + ' + money(fee);
  return <section className={s.panel} aria-labelledby="price-book-title">
    <div className={s.heading}>
      <span className={s.icon} aria-hidden="true"><BookOpen size={20}/></span>
      <div>
        <h2 id="price-book-title">{bn ? 'সৌদি হাবের দামের তালিকা' : 'Saudi Hub price book'}</h2>
        <p>{bn ? 'পাঁচটি সেবার দাম দুই চ্যানেলে। পাবলিক দাম ওয়েবসাইটে দেখানো হয়; অভ্যন্তরীণ ও B2B দাম সব-সহ, শুধু এজেন্সি ড্যাশবোর্ড ও চুক্তিতে।' : 'The five services on both channels. Public prices appear on the website; internal and B2B prices are all-inclusive and stay in the agency dashboard and contracts.'}</p>
      </div>
      <span className={s.version}>{bn ? 'সংস্করণ' : 'Version'} <code>{priceBookVersion}</code></span>
    </div>
    <div className={s.legend}>
      <span><Globe2 size={15} aria-hidden="true"/>{bn ? 'পাবলিক = সরকারি খরচ + সার্ভিস ফি (স্তর অনুযায়ী)' : 'Public = official cost + service fee (by level)'}</span>
      <span><Landmark size={15} aria-hidden="true"/>{bn ? 'অভ্যন্তরীণ ও B2B = সব-সহ এক দাম, নিজের যাত্রী ও অন্য এজেন্সির জন্য একই' : 'Internal & B2B = one all-inclusive price, same for own passengers and other agencies'}</span>
    </div>
    <div className={s.tableWrap}>
      <table className={s.table}>
        <thead><tr>
          <th scope="col">{bn ? 'সেবা' : 'Service'}</th>
          <th scope="col">{bn ? 'পাবলিক ওয়েবসাইট' : 'Public website'}</th>
          <th scope="col">{bn ? 'অভ্যন্তরীণ ও B2B' : 'Internal & B2B'}</th>
          <th scope="col">{bn ? 'টাকা ও ফেরতের নিয়ম' : 'Payment and refund rules'}</th>
        </tr></thead>
        <tbody>{priceBook.map((entry, index) => <tr key={entry.service} id={'price-' + entry.service}>
          <th scope="row">
            <span className={s.step} aria-hidden="true">{bn ? ['১', '২', '৩', '৪', '৫'][index] : index + 1}</span>
            <strong>{pick(entry.name)}</strong>
            <small>{pick(units[entry.unit])}</small>
          </th>
          <td>
            <ul className={s.tiers}>{entry.public.tiers.map(tier => <li key={tier.id}>
              <span>{pick(tier.name)}</span>
              <strong>{tier.totalMinor === null ? officialPlus(tier.serviceFeeMinor) : money(tier.totalMinor)}</strong>
              {tier.totalMinor !== null && entry.public.officialMinor ? <small>{bn ? 'সার্ভিস ফি ' : 'service fee '}{money(tier.serviceFeeMinor)}</small> : null}
            </li>)}</ul>
            <p className={s.official}>{pick(entry.public.officialLabel)}</p>
          </td>
          <td>
            <strong className={s.internalTotal}>{money(entry.internal.totalMinor)}</strong>
            {entry.internal.officialEstimateMinor !== null && entry.internal.officialEstimateMinor > 0 &&
              <small>{bn ? 'এর মধ্যে সরকারি/কেন্দ্র আনুমানিক ' : 'of which official/centre about '}{money(entry.internal.officialEstimateMinor)}{bn ? ', আমাদের অংশ ' : ', our share '}{money(entry.internal.totalMinor - entry.internal.officialEstimateMinor)}</small>}
            <p>{pick(entry.internal.includes)}</p>
          </td>
          <td>
            <dl className={s.rules}>
              <div><dt>{bn ? 'পাবলিক, আগে' : 'Public, upfront'}</dt><dd>{pick(entry.public.upfront)}</dd></div>
              <div><dt>{bn ? 'পাবলিক, ফেরত' : 'Public, refund'}</dt><dd>{pick(entry.public.refund)}</dd></div>
              <div><dt>{bn ? 'অভ্যন্তরীণ, আগে' : 'Internal, upfront'}</dt><dd>{pick(entry.internal.upfront)}</dd></div>
              <div><dt>{bn ? 'অভ্যন্তরীণ, ফেরত' : 'Internal, refund'}</dt><dd>{pick(entry.internal.refund)}</dd></div>
            </dl>
          </td>
        </tr>)}</tbody>
      </table>
    </div>
    <p className={s.note}><ShieldCheck size={15} aria-hidden="true"/>{bn
      ? 'স্থির হার USD 1 = ৳125। পুলিশ ক্লিয়ারেন্স ও MOFA-র সরকারি ফি ২০২৬-এর তালিকায় যাচাই বাকি। কেন্দ্রীয় সার্ভিসের হোস্টেড রেট টেবিল আলাদা অনুমোদনে এই তালিকার সঙ্গে মেলাতে হবে।'
      : 'Fixed rate USD 1 = ৳125. The official fees for police clearance and MOFA are still to be confirmed against the 2026 schedule. The hosted central-services rate table is aligned to this book under its own approval.'}</p>
  </section>;
}
