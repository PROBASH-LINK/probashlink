'use client';

import {useMemo, useState} from 'react';
import {passportTracking, type TrackingRow} from '@/lib/passports/tracking';

const filters = [
  ['pending', 'Pending tasks', 'বাকি কাজ'],
  ['all', 'All passport statuses', 'সব পাসপোর্টের অবস্থা'],
  ['processing', 'Visa processing', 'ভিসা প্রক্রিয়াধীন'],
  ['issued', 'Visa issued', 'ভিসা ইস্যু হয়েছে'],
  ['office', 'Passport due from visa office', 'ভিসা অফিস থেকে পাসপোর্ট ফেরত বাকি'],
  ['fit', 'Medical FIT', 'মেডিকেল FIT'],
  ['unfit', 'Medical UNFIT', 'মেডিকেল UNFIT'],
  ['medical', 'Medical pending', 'মেডিকেল বাকি'],
  ['scheduled', 'Recorded flight date', 'ফ্লাইটের তারিখ নথিভুক্ত'],
  ['iqama', 'Iqama pending', 'ইকামা বাকি'],
] as const;
type Filter = typeof filters[number][0];
type Row = ReturnType<typeof passportTracking>;

function matches(row: Row, filter: Filter) {
  switch (filter) {
    case 'pending': return row.pending;
    case 'processing':
    case 'issued': return row.visa === filter;
    case 'office': return row.officePassportPending;
    case 'fit':
    case 'unfit': return row.medical === filter;
    case 'medical': return row.medical === 'pending';
    case 'scheduled': return row.flightDate !== null;
    case 'iqama': return row.iqama === 'pending';
    default: return true;
  }
}

export default function PassportTrackingPanel({rows, country, language = 'en', currentPage = false, initiallyOpen = !currentPage}: {
  rows: TrackingRow[]; country: string; language?: 'bn' | 'en'; currentPage?: boolean; initiallyOpen?: boolean;
}) {
  const [filter, setFilter] = useState<Filter>('pending');
  const [page, setPage] = useState(0);
  const t = (en: string, bn: string) => language === 'bn' ? bn : en;
  const tracked = useMemo(() => rows.map(row => passportTracking(row, country)), [rows, country]);
  const visible = tracked.filter(row => matches(row, filter));
  const pageSize = currentPage ? Math.max(1, rows.length) : 15;
  const pages = Math.max(1, Math.ceil(visible.length / pageSize));
  const position = Math.min(page, pages - 1);
  const formatDate = (value: string) => new Intl.DateTimeFormat(language === 'bn' ? 'bn-BD' : 'en-GB', {
    dateStyle: 'medium', timeZone: 'Asia/Dhaka',
  }).format(new Date(value));

  return <details open={initiallyOpen || undefined} className="mb-4 rounded-xl border border-line-gray-200 bg-surface-white p-4 text-sm text-ink-gray-800">
    <summary className="cursor-pointer font-semibold">{t('Passport and visa tracking', 'পাসপোর্ট ও ভিসা ট্র্যাকিং')}</summary>
    <div className="mt-3 flex flex-wrap items-center gap-3">
      <label className="flex items-center gap-2">
        {t('Status filter', 'অবস্থা বাছুন')}
        <select value={filter} className="rounded-md border border-line-gray-300 bg-surface-white p-2"
          onChange={event => { setFilter(event.target.value as Filter); setPage(0); }}>
          {filters.map(([key, en, bn]) => <option key={key} value={key}>{t(en, bn)}</option>)}
        </select>
      </label>
      <p role="status">{t('Matches', 'মিলেছে')} {visible.length}{currentPage && t(' on this workflow page', ' · শুধু ওয়ার্কফ্লোর এই পৃষ্ঠায়')}</p>
    </div>
    {visible.length === 0 ? <p className="mt-3">
      {rows.length === 0 ? t('No passport records in this view.', 'এই ভিউয়ে পাসপোর্ট রেকর্ড নেই।')
        : t('No records match this filter in the available tracking data.', 'উপলব্ধ ট্র্যাকিং তথ্যে এই ফিল্টারের সঙ্গে মেলা রেকর্ড নেই।')}
    </p> : <ul className="mt-3 divide-y divide-line-gray-200">
      {visible.slice(position * pageSize, (position + 1) * pageSize).map(row => {
        const stages = [
          row.passport,
          row.visa === 'processing' && t('Follow up with visa processing office', 'ভিসা প্রসেসিং অফিসে খোঁজ নিন'),
          row.visa === 'issued' && t('Visa issued', 'ভিসা ইস্যু হয়েছে'),
          row.officePassportPending && t('Collect passport from visa office', 'ভিসা অফিস থেকে পাসপোর্ট সংগ্রহ করুন'),
          row.medical === 'fit' && 'Medical FIT',
          row.medical === 'unfit' && t('Medical UNFIT · review recorded result', 'মেডিকেল UNFIT · নথিভুক্ত ফল পর্যালোচনা করুন'),
          row.medical === 'pending' && t('Follow up on medical result', 'মেডিকেল ফলের খোঁজ নিন'),
          row.iqama === 'pending' && t('Follow up on Iqama', 'ইকামার খোঁজ নিন'),
          row.iqama === 'recorded' && t('Iqama recorded', 'ইকামা নথিভুক্ত'),
        ].filter(Boolean);
        return <li key={row.id} className="py-3">
          <p className="font-medium">#{row.reference} · {row.staff || t('Assigned staff unavailable', 'দায়িত্বপ্রাপ্ত স্টাফের তথ্য নেই')}</p>
          <p>{stages.join(' · ') || t('Status unavailable', 'অবস্থা পাওয়া যায়নি')}</p>
          <p className="text-xs text-ink-gray-600">{([
            [t('Medical exam', 'মেডিকেল পরীক্ষা'), row.medicalDate],
            [t('Visa issued', 'ভিসা ইস্যু'), row.visaDate],
            [t('Scheduled flight', 'নির্ধারিত ফ্লাইট'), row.flightDate],
          ] as const).map(([label, value]) => value &&
            <span key={label} className="mr-3 whitespace-nowrap">{label}{' '}<time dateTime={value}>{formatDate(value)}</time></span>)}</p>
        </li>;
      })}
    </ul>}
    {pages > 1 && <div className="mt-3 flex items-center gap-3">
      <button type="button" disabled={position === 0} onClick={() => setPage(position - 1)}>{t('Previous', 'আগের পৃষ্ঠা')}</button>
      <span>{position + 1} / {pages}</span>
      <button type="button" disabled={position >= pages - 1} onClick={() => setPage(position + 1)}>{t('Next', 'পরের পৃষ্ঠা')}</button>
    </div>}
  </details>;
}
