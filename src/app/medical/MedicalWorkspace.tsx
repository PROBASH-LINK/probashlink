'use client';

import { useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import {
  Activity,
  Building2,
  ArrowUpRight,
  CalendarDays,
  CheckCheck,
  ChevronLeft,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  Clock3,
  Files,
  Headphones,
  Inbox,
  Layers3,
  MapPin,
  ScanLine,
  Search,
  ShieldCheck,
  Shuffle,
  Stethoscope,
  UsersRound,
} from 'lucide-react';
import type { MedicalRole } from '@/lib/medical/foundation';
import MedicalPartnerWorkspace from './MedicalPartnerWorkspace';
import MedicalDocumentWorkspace from './MedicalDocumentWorkspace';
import {
  areas,
  medicalPath,
  personas,
  type AreaId,
  type Language,
  type Order,
  type TextPair,
} from './medical-navigation';
import styles from './medical.module.css';

const descriptions: Record<AreaId, TextPair> = {
  overview: [
    'Track medical orders and coordinate the next step.',
    'মেডিকেল অর্ডারের অবস্থা দেখুন ও পরবর্তী কাজ সমন্বয় করুন।',
  ],
  customer: [
    'Follow the medical orders available in your scope.',
    'আপনার আওতাধীন মেডিকেল অর্ডারগুলোর অগ্রগতি দেখুন।',
  ],
  orders: [
    'Review an order and its current administrative status.',
    'অর্ডার এবং তার বর্তমান প্রশাসনিক অবস্থা দেখুন।',
  ],
  partners: [
    'Review local partner applications, coverage and availability.',
    'লোকাল পার্টনারের আবেদন, সেবার এলাকা ও প্রাপ্যতা পর্যালোচনা করুন।',
  ],
  assignment: [
    'Review pending orders before opening the assignment queue.',
    'পার্টনার বরাদ্দের আগে অপেক্ষমাণ অর্ডারগুলো দেখুন।',
  ],
  appointments: [
    'Browse dates and check the booking schedule.',
    'তারিখ বেছে বুকিংয়ের সময়সূচি দেখুন।',
  ],
  requirements: [
    'Check the three documents required for a collection task.',
    'সংগ্রহের কাজের জন্য প্রয়োজনীয় তিনটি নথি দেখুন।',
  ],
  verification: [
    'Open the review queue to inspect authorized revisions.',
    'অনুমোদিত নথি পর্যালোচনার জন্য যাচাইয়ের তালিকা খুলুন।',
  ],
  results: [
    'Follow the four approved medical progress stages.',
    'মেডিকেল অগ্রগতির অনুমোদিত চারটি ধাপ দেখুন।',
  ],
  complaints: [
    'Find the appropriate support and escalation workspace.',
    'সহায়তা ও অভিযোগ পর্যালোচনার সঠিক বিভাগে যান।',
  ],
};
const heroIcons = {
  overview: Activity,
  customer: UsersRound,
  orders: ClipboardList,
  partners: Building2,
  assignment: Shuffle,
  appointments: CalendarDays,
  requirements: Files,
  verification: ScanLine,
  results: Stethoscope,
  complaints: Headphones,
};
type FocusArea =
  | 'orders'
  | 'partners'
  | 'assignment'
  | 'appointments'
  | 'requirements'
  | 'verification';
const focusAreas: readonly AreaId[] = [
  'orders',
  'partners',
  'assignment',
  'appointments',
  'requirements',
  'verification',
];

// Original vector illustrations. They contain no patient, facility or document imagery.
function SectorArtwork({ area }: { area: FocusArea }) {
  const palette = {
    orders: ['#ecfffc', '#46d7cc', '#127177'],
    partners: ['#e3fffd', '#42bfd9', '#18577f'],
    assignment: ['#d9fbff', '#46dede', '#07579b'],
    appointments: ['#fefffc', '#58e6ad', '#158369'],
    requirements: ['#fff9cf', '#ffd36a', '#d99125'],
    verification: ['#f1fbff', '#83c6f9', '#477ecd'],
  }[area];
  const id = 'illustration-' + area;
  const face = 'url(#' + id + '-face)';
  const side = 'url(#' + id + '-side)';
  const ink = '#15475d';
  const paper = (
    <>
      <path d="M100 23l57 2 13 12-6 62-67-3z" fill="#134f6c" opacity=".75" />
      <path
        d="M94 17l59 3 13 14-7 58-69-3z"
        fill={face}
        stroke="#fff"
        strokeWidth="2"
      />
      <path d="m151 21-2 15 16-2" fill="#ade6ef" />
      <path
        d="m108 58 34 1m-35 9 23 1"
        stroke="#3d8caa"
        strokeWidth="4"
        strokeLinecap="round"
      />
    </>
  );
  return (
    <svg
      className={styles.sectorArtwork}
      viewBox="0 0 250 120"
      fill="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient
          id={id + '-face'}
          x1="0"
          x2="1"
          y1="0"
          y2="1"
          gradientUnits="objectBoundingBox"
        >
          <stop stopColor={palette[0]} />
          <stop offset=".56" stopColor={palette[1]} />
          <stop offset="1" stopColor={palette[2]} />
        </linearGradient>
        <linearGradient
          id={id + '-side'}
          x1="0"
          x2="1"
          y1="0"
          y2="1"
          gradientUnits="objectBoundingBox"
        >
          <stop stopColor={palette[1]} />
          <stop offset="1" stopColor={palette[2]} />
        </linearGradient>
      </defs>
      <g stroke="#9effe4" opacity=".4">
        <ellipse cx="139" cy="96" rx="91" ry="14" />
        <ellipse cx="139" cy="96" rx="69" ry="10" />
        <path d="m5 75 39-9 20 3 18-7m96 13 25-7 30 4 17-5" />
      </g>
      {area === 'orders' ? (
        <>
          <path
            d="M68 21c-21 0-24 4-20 17l10 29c7 16 22 19 38 6l19-24c8-12 3-20-12-27"
            stroke="#dddded"
            strokeWidth="8"
          />
          <path
            d="m52 41 9 24c6 12 19 15 31 5l15-19M77 78c2 29 32 34 53 10"
            stroke="#10384b"
            strokeWidth="8"
          />
          <path
            d="M61 19l7 2m36 1 6 4"
            stroke="#1bafaa"
            strokeWidth="8"
            strokeLinecap="round"
          />
          <ellipse
            cx="131"
            cy="84"
            rx="12"
            ry="10"
            fill={face}
            stroke="#d7f8fe"
            strokeWidth="4"
          />
          <path
            d="M165 15c10 8 23 11 34 12-2 31-15 51-37 63-16-13-24-31-22-60 11-3 18-7 25-15Z"
            fill={face}
            stroke="#cafffc"
            strokeWidth="3"
          />
          <path d="m153 53 27-1m-13-14-1 28" stroke="#fff" strokeWidth="7" />
        </>
      ) : area === 'partners' ? (
        <>
          <path d="m65 51 53-8 3 48-56 3z" fill="#d3f7f9" />
          <path d="m113 31 48-10v69l-48 3z" fill={face} />
          <path d="m161 21 21 12v58l-21-1z" fill={side} />
          <path d="m177 49 25 10v32l-25-1z" fill="#64b4c9" />
          <g fill={ink}>
            {[0, 1, 2].map((i) => (
              <g key={i}>
                <rect x={73 + i * 12} y="59" width="7" height="8" />
                <rect x={73 + i * 12} y="74" width="7" height="8" />
              </g>
            ))}
            <path d="m130 72 15-2v21l-15 1z" />
          </g>
          <path d="M128 49l18-3m-8-9v20" stroke="white" strokeWidth="5" />
        </>
      ) : area === 'assignment' ? (
        <>
          <g stroke="#88f8dd" strokeWidth="3">
            <path d="m59 62 50-22 55 25 35-31m-90 6 9 43 47-18" />
          </g>
          {[
            [59, 62],
            [198, 34],
            [118, 83],
          ].map(([x, y]) => (
            <g key={x}>
              <circle
                cx={x}
                cy={y}
                r="11"
                fill={side}
                stroke="#bafff5"
                strokeWidth="2"
              />
              <circle cx={x} cy={y} r="4" fill="#fff" />
            </g>
          ))}
          <path
            d="m113 19 26-8 23 14-2 27-24 13-27-17z"
            fill={face}
            stroke="#bafff5"
            strokeWidth="2"
          />
          <path
            d="m122 38 8 7 16-18"
            stroke="#12677b"
            strokeWidth="5"
            strokeLinecap="round"
          />
          <circle cx="165" cy="65" r="9" fill="#d5fff2" />
        </>
      ) : area === 'appointments' ? (
        <>
          <g transform="rotate(6 128 60)">
            <rect x="78" y="25" width="98" height="69" rx="10" fill={side} />
            <rect x="73" y="19" width="98" height="67" rx="9" fill="#effffa" />
            <path
              d="M73 28a9 9 0 0 1 9-9h80a9 9 0 0 1 9 9v13H73z"
              fill={side}
            />
            <path
              d="M94 14v13m57-13v13"
              stroke="#eaffff"
              strokeWidth="6"
              strokeLinecap="round"
            />
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <rect
                key={i}
                x={85 + (i % 3) * 17}
                y={49 + Math.floor(i / 3) * 13}
                width="10"
                height="7"
                rx="2"
                fill="#58ab9f"
              />
            ))}
          </g>
          <circle
            cx="174"
            cy="78"
            r="21"
            fill={face}
            stroke="#c9ffec"
            strokeWidth="3"
          />
          <path
            d="M174 64v15l8 3"
            stroke="#286958"
            strokeWidth="4"
            strokeLinecap="round"
          />
        </>
      ) : area === 'requirements' ? (
        <>
          <path d="M62 45q0-7 8-7h31l9 8h51q8 0 8 9v38H62z" fill="#e7a13a" />
          {paper}
          <path
            d="m65 58 94 2-12 35-88-1z"
            fill={face}
            stroke="#fff4b3"
            strokeWidth="2"
          />
          <circle
            cx="166"
            cy="76"
            r="18"
            fill="#138765"
            stroke="#acffcf"
            strokeWidth="3"
          />
          <path
            d="m157 76 6 5 12-13"
            stroke="white"
            strokeWidth="4"
            strokeLinecap="round"
          />
        </>
      ) : (
        <>
          {paper}
          <path
            d="M107 39l28 1"
            stroke="#4172b4"
            strokeWidth="5"
            strokeLinecap="round"
          />
          <circle
            cx="155"
            cy="69"
            r="20"
            fill="#9bede7"
            fillOpacity=".87"
            stroke="#e8fffc"
            strokeWidth="4"
          />
          <path
            d="m169 85 15 14"
            stroke="#54d6d0"
            strokeWidth="9"
            strokeLinecap="round"
          />
          <path
            d="m144 69 7 6 13-13"
            stroke="#13625b"
            strokeWidth="4"
            strokeLinecap="round"
          />
        </>
      )}
    </svg>
  );
}

type Metric = {
  label: string;
  value: number;
  tone: 'blue' | 'amber' | 'green' | 'violet';
  icon: typeof Activity;
};
function MetricStrip({ items, lang }: { items: Metric[]; lang: Language }) {
  return (
    <div className={styles.metricStrip}>
      {items.map(({ label, value, tone, icon: Icon }) => (
        <div className={styles.metricTile} data-tone={tone} key={label}>
          <span>
            <Icon size={23} />
          </span>
          <div>
            <small>{label}</small>
            <b>{value.toLocaleString(lang === 'bn' ? 'bn-BD' : 'en-GB')}</b>
          </div>
        </div>
      ))}
    </div>
  );
}

function waveform() {
  return (
    <svg
      className={styles.wave}
      viewBox="0 0 300 120"
      aria-hidden="true"
      fill="none"
    >
      <g stroke="currentColor" opacity=".13">
        {[20, 40, 60, 80, 100].map((y) => (
          <path key={y} d={`M0 ${y}H300`} />
        ))}
        {[20, 50, 80, 110, 140, 170, 200, 230, 260, 290].map((x) => (
          <path key={x} d={`M${x} 0V120`} />
        ))}
      </g>
      <path
        d="M0 74h66l10-7 9 7h29l9-16 10 42 15-87 14 76 12-24 8 9h43l9-8 9 8h57"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
function OrderRegister({
  role,
  orders,
  selected,
  lang,
}: {
  role: MedicalRole;
  orders: Order[];
  selected?: string;
  lang: Language;
}) {
  const t = (en: string, bn: string) => (lang === 'bn' ? bn : en);
  const status = (s: string) =>
    s === 'Assigned'
      ? t('Assigned', 'বরাদ্দকৃত')
      : s === 'Pending'
        ? t('Pending', 'অপেক্ষমাণ')
        : s;
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('');
  const active = selected ?? orders[0]?.id;
  const visible = orders.filter(
    (o) =>
      o.id.toLowerCase().includes(query.trim().toLowerCase()) &&
      (!filter || o.status === filter),
  );
  const current = visible.find((o) => o.id === active) ?? visible[0];
  const pending = orders.filter((o) => o.status === 'Pending').length;
  const assigned = orders.filter((o) => o.status === 'Assigned').length;
  const manage = role === 'manager' || role === 'master';
  const detailsPanel = useRef<HTMLDetailsElement>(null);
  const choice = (id: string) => {
    if (detailsPanel.current) detailsPanel.current.open = true;
    window.history.replaceState(
      null,
      '',
      medicalPath(role, 'orders', lang, id),
    );
  };
  const details = (o: Order) => (
    <>
      <div className={styles.orderIdentity}>
        <span>
          <ClipboardList size={26} />
        </span>
        <div>
          <small>{t('Selected order', 'নির্বাচিত অর্ডার')}</small>
          <h3>{o.id}</h3>
        </div>
      </div>
      <dl className={styles.orderFacts}>
        <div>
          <dt>{t('Processing status', 'প্রক্রিয়ার অবস্থা')}</dt>
          <dd>
            <span
              className={styles.status}
              data-assigned={o.status === 'Assigned'}
            >
              <i />
              {status(o.status)}
            </span>
          </dd>
        </div>
        <div>
          <dt>{t('Service', 'সেবা')}</dt>
          <dd>{t('Medical', 'মেডিকেল')}</dd>
        </div>
      </dl>
      <h3 className={styles.minorTitle}>
        {t('Order timeline', 'অর্ডারের ঘটনাক্রম')}
      </h3>
      <ol className={styles.orderTimeline}>
        <li>
          <Clock3 size={16} />
          <div>
            <strong>{status(o.status)}</strong>
            <small>
              {t('Current administrative status', 'বর্তমান প্রশাসনিক অবস্থা')}
            </small>
          </div>
        </li>
      </ol>
      <p className={styles.finePrint}>
        {t(
          'No dated activity history is supplied for this sample.',
          'এই নমুনায় সময়সহ আগের কার্যক্রম দেওয়া নেই।',
        )}
      </p>
      <h3 className={styles.minorTitle}>
        {t('Workspace actions', 'সংশ্লিষ্ট কাজ')}
      </h3>
      <div className={styles.orderActions}>
        <Link href={medicalPath(role, 'requirements', lang)} prefetch={false}>
          <Files size={16} />
          {t('Document requirements', 'প্রয়োজনীয় নথি')}
          <ArrowUpRight size={14} />
        </Link>
        {manage && (
          <Link href={medicalPath(role, 'assignment', lang)} prefetch={false}>
            <Shuffle size={16} />
            {t('Assignment workspace', 'বরাদ্দ কর্মক্ষেত্র')}
            <ArrowUpRight size={14} />
          </Link>
        )}
      </div>
    </>
  );
  return (
    <div className={styles.operationView}>
      <MetricStrip
        lang={lang}
        items={[
          {
            label: t('Orders in scope', 'আওতাধীন অর্ডার'),
            value: orders.length,
            tone: 'blue',
            icon: ClipboardList,
          },
          {
            label: t('Pending orders', 'অপেক্ষমাণ অর্ডার'),
            value: pending,
            tone: 'amber',
            icon: Clock3,
          },
          {
            label: t('Assigned orders', 'বরাদ্দকৃত অর্ডার'),
            value: assigned,
            tone: 'green',
            icon: CheckCheck,
          },
        ]}
      />
      <div className={styles.orderSplit}>
        <section className={styles.boardPanel}>
          <div className={styles.boardHeading}>
            <span>
              <ClipboardList size={18} />
              <h2>{t('Order register', 'মেডিকেল অর্ডার তালিকা')}</h2>
            </span>
            <small>
              {visible.length.toLocaleString(lang === 'bn' ? 'bn-BD' : 'en-GB')}{' '}
              /{' '}
              {orders.length.toLocaleString(lang === 'bn' ? 'bn-BD' : 'en-GB')}
            </small>
          </div>
          <div className={styles.registerFilters}>
            <label>
              <Search size={16} />
              <input
                type="search"
                aria-label={t('Search order ID', 'অর্ডার আইডি খুঁজুন')}
                placeholder={t('Search order ID', 'অর্ডার আইডি খুঁজুন')}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
            <select
              aria-label={t('Filter by status', 'অবস্থা অনুযায়ী বাছাই')}
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            >
              <option value="">{t('All statuses', 'সব অবস্থা')}</option>
              {[...new Set(orders.map((o) => o.status))].map((s) => (
                <option value={s} key={s}>
                  {status(s)}
                </option>
              ))}
            </select>
          </div>
          {visible.length ? (
            <table className={styles.registerTable}>
              <thead>
                <tr>
                  <th>{t('Order ID', 'অর্ডার আইডি')}</th>
                  <th>{t('Assignment status', 'বরাদ্দের অবস্থা')}</th>
                  <th>
                    <span className={styles.sr}>
                      {t('Select order', 'অর্ডার বাছাই')}
                    </span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {visible.map((o) => (
                  <tr key={o.id} data-selected={o.id === current?.id}>
                    <th scope="row">
                      <button
                        onClick={() => choice(o.id)}
                        aria-pressed={o.id === current?.id}
                      >
                        <ClipboardList size={17} />
                        {o.id}
                      </button>
                    </th>
                    <td>
                      <span
                        className={styles.status}
                        data-assigned={o.status === 'Assigned'}
                      >
                        <i />
                        {status(o.status)}
                      </span>
                    </td>
                    <td>
                      <button
                        aria-label={t('Review order ', 'অর্ডার দেখুন ') + o.id}
                        onClick={() => choice(o.id)}
                      >
                        <ChevronRight size={16} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div className={styles.empty}>
              <Inbox />
              <strong>
                {t('No matching orders', 'কোনো মিল পাওয়া যায়নি')}
              </strong>
              <button
                onClick={() => {
                  setFilter('');
                  setQuery('');
                }}
              >
                {t('Clear filters', 'ফিল্টার সরান')}
              </button>
            </div>
          )}
        </section>
        <details
          open
          ref={detailsPanel}
          className={styles.boardPanel}
          aria-label={t('Order details', 'অর্ডারের বিস্তারিত')}
        >
          <summary className={styles.boardHeading}>
            <span>
              <ShieldCheck size={18} />
              <h2>{t('Order details', 'অর্ডারের বিস্তারিত')}</h2>
            </span>
            <ChevronDown size={17} />
          </summary>
          {current ? (
            <div className={styles.boardInner} aria-live="polite">
              {details(current)}
            </div>
          ) : (
            <div className={styles.empty}>
              <ClipboardList />
              <p>
                {t(
                  'Select a visible order to inspect its details.',
                  'বিস্তারিত দেখতে তালিকার একটি অর্ডার বাছাই করুন।',
                )}
              </p>
            </div>
          )}
        </details>
      </div>
    </div>
  );
}

function dhakaDate() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const number = (key: string) =>
    Number(parts.find((p) => p.type === key)?.value);
  return new Date(number('year'), number('month') - 1, number('day'), 12);
}
function MonthCalendar({
  lang,
  role,
  orders,
}: {
  lang: Language;
  role: MedicalRole;
  orders: Order[];
}) {
  const [selected, setSelected] = useState(dhakaDate);
  const t = (en: string, bn: string) => (lang === 'bn' ? bn : en);
  const locale = lang === 'bn' ? 'bn-BD' : 'en-GB';
  const today = dhakaDate(),
    year = selected.getFullYear(),
    month = selected.getMonth();
  const move = (step: number) => {
    const max = new Date(year, month + step + 1, 0).getDate();
    setSelected(
      new Date(year, month + step, Math.min(selected.getDate(), max), 12),
    );
  };
  const first = new Date(year, month, 1).getDay();
  const numberOfDays = new Date(year, month + 1, 0).getDate();
  return (
    <div className={styles.operationView}>
      <MetricStrip
        lang={lang}
        items={[
          {
            label: t('Orders in scope', 'আওতাধীন অর্ডার'),
            value: orders.length,
            tone: 'blue',
            icon: ClipboardList,
          },
          {
            label: t('Scheduled sample visits', 'নমুনায় নির্ধারিত সাক্ষাৎ'),
            value: 0,
            tone: 'green',
            icon: CalendarDays,
          },
          {
            label: t('Orders without a date', 'তারিখবিহীন অর্ডার'),
            value: orders.length,
            tone: 'amber',
            icon: Clock3,
          },
        ]}
      />
      <div className={styles.scheduleSplit}>
        <section className={styles.boardPanel}>
          <div className={styles.boardHeading}>
            <span>
              <CalendarDays size={18} />
              <h2>{t('Select a date', 'তারিখ নির্বাচন')}</h2>
            </span>
            <small>{t('Dhaka time', 'ঢাকা সময়')}</small>
          </div>
          <div className={styles.monthControls}>
            <h3>
              {selected.toLocaleDateString(locale, {
                month: 'long',
                year: 'numeric',
              })}
            </h3>
            <button onClick={() => setSelected(today)}>
              {t('Today', 'আজ')}
            </button>
            <button
              aria-label={t('Previous month', 'আগের মাস')}
              onClick={() => move(-1)}
            >
              <ChevronLeft size={17} />
            </button>
            <button
              aria-label={t('Next month', 'পরের মাস')}
              onClick={() => move(1)}
            >
              <ChevronRight size={17} />
            </button>
          </div>
          <div className={styles.dateGrid}>
            {Array.from({ length: 7 }, (_, i) => (
              <span key={i}>
                {new Date(2026, 0, 4 + i).toLocaleDateString(locale, {
                  weekday: 'short',
                })}
              </span>
            ))}
            {Array.from({ length: first }, (_, i) => (
              <i key={'blank' + i} />
            ))}
            {Array.from({ length: numberOfDays }, (_, i) => i + 1).map(
              (day) => {
                const date = new Date(year, month, day, 12);
                return (
                  <button
                    key={day}
                    aria-pressed={selected.getDate() === day}
                    aria-current={
                      date.toDateString() === today.toDateString()
                        ? 'date'
                        : undefined
                    }
                    aria-label={date.toLocaleDateString(locale, {
                      dateStyle: 'full',
                    })}
                    onClick={() => setSelected(date)}
                  >
                    {day.toLocaleString(locale)}
                  </button>
                );
              },
            )}
          </div>
        </section>
        <section className={styles.boardPanel} aria-live="polite">
          <div className={styles.boardHeading}>
            <span>
              <Clock3 size={18} />
              <h2>{t('Selected day', 'নির্বাচিত দিন')}</h2>
            </span>
          </div>
          <div className={styles.agendaDate}>
            <span>{selected.getDate().toLocaleString(locale)}</span>
            <div>
              <strong>
                {selected.toLocaleDateString(locale, { weekday: 'long' })}
              </strong>
              <small>
                {selected.toLocaleDateString(locale, {
                  month: 'long',
                  year: 'numeric',
                })}
              </small>
            </div>
          </div>
          <div className={styles.agendaEmpty}>
            <CalendarDays size={26} />
            <strong>
              {t('No appointment scheduled', 'কোনো সময় নির্ধারিত নেই')}
            </strong>
            <p>
              {t(
                'No appointment times or available slots are supplied for these sample orders.',
                'নমুনা অর্ডারে সাক্ষাতের সময় বা খালি স্লট দেওয়া নেই।',
              )}
            </p>
          </div>
        </section>
      </div>
      <section className={styles.boardPanel}>
        <div className={styles.boardHeading}>
          <span>
            <ClipboardList size={18} />
            <h2>
              {t(
                'Orders without a booking date',
                'বুকিংয়ের তারিখবিহীন অর্ডার',
              )}
            </h2>
          </span>
          <small>{orders.length.toLocaleString(locale)}</small>
        </div>
        <div className={styles.referenceList}>
          {orders.map((o) => (
            <Link
              key={o.id}
              href={medicalPath(role, 'orders', lang, o.id)}
              prefetch={false}
            >
              <span>
                <ClipboardList size={18} />
              </span>
              <div>
                <strong>{o.id}</strong>
                <small>{t('Date unconfirmed', 'তারিখ অনির্ধারিত')}</small>
              </div>
              <ArrowUpRight size={15} />
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}

type Props = {
  role: MedicalRole;
  area: AreaId;
  lang: Language;
  orders: Order[];
  selected?: string;
  children: ReactNode;
};
export default function MedicalWorkspace({
  role,
  area,
  lang,
  orders,
  selected,
  children,
}: Props) {
  const txt = (en: string, bn: string) => (lang === 'bn' ? bn : en);
  const label = (p: TextPair) => p[lang === 'bn' ? 1 : 0];
  const dest = (id: AreaId, order?: string) =>
    medicalPath(role, id, lang, order);
  const pending = orders.filter((o) => o.status === 'Pending').length;
  const assigned = orders.filter((o) => o.status === 'Assigned').length;
  const status = (value: string) =>
    value === 'Pending'
      ? txt('Pending', 'অপেক্ষমাণ')
      : value === 'Assigned'
        ? txt('Assigned', 'বরাদ্দকৃত')
        : value;
  const count = (n: number) =>
    n.toLocaleString(lang === 'bn' ? 'bn-BD' : 'en-GB');
  const roleName = label(personas[role].name);
  const title =
    role === 'partner'
      ? txt('Assigned document collection', 'বরাদ্দকৃত নথি সংগ্রহ')
      : area === 'overview'
        ? role === 'master'
          ? txt('Medical executive overview', 'মেডিকেল নির্বাহী সারসংক্ষেপ')
          : txt('Medical command center', 'মেডিকেল কমান্ড সেন্টার')
        : label(areas.find((a) => a.id === area)!.name);
  const HeroIcon =
    role === 'master' && area === 'overview' ? ShieldCheck : heroIcons[area];
  const rowLink = (
    url: string,
    name: string,
    detail: string,
    Icon: typeof Activity,
  ) => (
    <Link href={url} prefetch={false} className={styles.actionRow}>
      <span className={styles.glyph}>
        <Icon size={19} />
      </span>
      <span>
        <strong>{name}</strong>
        <small>{detail}</small>
      </span>
      <ChevronRight size={16} />
    </Link>
  );
  const table = (data: Order[], heading: string) => (
    <section className={styles.card}>
      <div className={styles.cardHead}>
        <h2>{heading}</h2>
        <span className={styles.itemCount}>{count(data.length)}</span>
      </div>
      {data.length ? (
        <table className={styles.table}>
          <thead>
            <tr>
              <th>{txt('Order ID', 'অর্ডার আইডি')}</th>
              <th>{txt('Processing status', 'প্রক্রিয়ার অবস্থা')}</th>
              <th>
                <span className={styles.sr}>{txt('Details', 'বিস্তারিত')}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {data.map((o) => (
              <tr key={o.id}>
                <th scope="row">
                  <Link href={dest('orders', o.id)} prefetch={false}>
                    <ClipboardList size={16} />
                    {o.id}
                  </Link>
                </th>
                <td>
                  <span
                    className={styles.status}
                    data-assigned={o.status === 'Assigned'}
                  >
                    <i />
                    {status(o.status)}
                  </span>
                </td>
                <td>
                  <Link
                    href={dest('orders', o.id)}
                    className={styles.rowOpen}
                    prefetch={false}
                    aria-label={txt('Open order ', 'অর্ডার খুলুন ') + o.id}
                  >
                    <ChevronRight size={16} />
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className={styles.empty}>
          <Inbox />
          <strong>
            {txt('No matching orders', 'কোনো অর্ডার পাওয়া যায়নি')}
          </strong>
        </div>
      )}
    </section>
  );
  const empty = (title: string, desc: string, Icon: typeof Activity) => (
    <div className={styles.empty}>
      <Icon />
      <strong>{title}</strong>
      <p>{desc}</p>
    </div>
  );
  const shortcuts = (
    <section className={styles.card}>
      <h2>{txt('Quick actions', 'দ্রুত কাজ')}</h2>
      {role !== 'partner' &&
        rowLink(
          '/medical/customer',
          txt('Customer portal', 'গ্রাহক পোর্টাল'),
          txt('Applications and order tracking', 'আবেদন ও অর্ডারের অগ্রগতি'),
          UsersRound,
        )}
      {(role === 'manager' || role === 'master') &&
        rowLink(
          '/medical/partners/apply',
          txt('Partner application', 'পার্টনার আবেদন'),
          txt('Open the application workspace', 'আবেদনের কর্মক্ষেত্র খুলুন'),
          Stethoscope,
        )}
      {rowLink(
        '/medical/finance/' + role,
        txt('Medical finance', 'মেডিকেল অর্থ বিভাগ'),
        txt('Open your finance workspace', 'নিজের অর্থ বিভাগ খুলুন'),
        Layers3,
      )}
      {(role === 'manager' || role === 'master') && (
        <>
          {rowLink(
            role === 'master' ? '/admin/medical' : '/medical/operations',
            txt('Operations', 'কার্যক্রম'),
            txt('Review operational activity', 'পরিচালন কার্যক্রম দেখুন'),
            Activity,
          )}
          {rowLink(
            '/marketing-dashboard/medical',
            txt('Medical marketing', 'মেডিকেল মার্কেটিং'),
            txt('Open campaign management', 'ক্যাম্পেইন ব্যবস্থাপনা খুলুন'),
            MapPin,
          )}
        </>
      )}
    </section>
  );
  function content() {
    if (role === 'partner')
      return (
        <div className={styles.columns}>
          <section className={styles.card}>
            {orders.length
              ? children
              : empty(
                  txt(
                    'No assigned collection tasks',
                    'কোনো নথি সংগ্রহের কাজ বরাদ্দ নেই',
                  ),
                  txt(
                    'Assigned tasks will appear here.',
                    'বরাদ্দ হলে কাজ এখানে দেখা যাবে।',
                  ),
                  Inbox,
                )}
          </section>
          <div>
            {rowLink(
              '/medical/partners/dashboard',
              txt('Partner workspace', 'পার্টনার কর্মক্ষেত্র'),
              txt(
                'Open the assigned task list',
                'বরাদ্দকৃত কাজের তালিকা খুলুন',
              ),
              ClipboardList,
            )}
            {shortcuts}
          </div>
        </div>
      );
    switch (area) {
      case 'overview':
        return (
          <>
            <div className={styles.kpis}>
              {[
                [
                  txt('Orders in scope', 'আওতাধীন অর্ডার'),
                  orders.length,
                  ClipboardList,
                  'blue',
                ],
                [
                  txt('Pending orders', 'অপেক্ষমাণ অর্ডার'),
                  pending,
                  Clock3,
                  'amber',
                ],
                [
                  txt('Assigned orders', 'বরাদ্দকৃত অর্ডার'),
                  assigned,
                  CheckCheck,
                  'green',
                ],
              ].map(([name, n, icon, tone]) => {
                const Icon = icon as typeof Activity;
                return (
                  <div
                    className={styles.kpi}
                    data-tone={String(tone)}
                    key={String(name)}
                  >
                    <span className={styles.kpiIcon}>
                      <Icon size={23} />
                    </span>
                    <div>
                      <span>{String(name)}</span>
                      <strong>{count(Number(n))}</strong>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className={styles.columns}>
              <div className={styles.stack}>
                {table(orders, txt('Medical orders', 'মেডিকেল অর্ডার'))}
                <section className={styles.card}>
                  <div className={styles.cardHead}>
                    <h2>{txt('Action required', 'করণীয়')}</h2>
                  </div>
                  {rowLink(
                    dest('assignment'),
                    txt('Review pending assignments', 'অপেক্ষমাণ বরাদ্দ দেখুন'),
                    count(pending) +
                      ' ' +
                      txt(
                        'orders awaiting assignment',
                        'টি অর্ডার বরাদ্দের অপেক্ষায়',
                      ),
                    Shuffle,
                  )}
                </section>
              </div>
              <div className={styles.stack}>
                <section className={styles.card}>
                  <h2>{txt('Order distribution', 'অর্ডারের বণ্টন')}</h2>
                  <div className={styles.distribution}>
                    <div
                      className={styles.donut}
                      style={{
                        background: orders.length
                          ? `conic-gradient(#eab04b 0 ${(pending / orders.length) * 100}%, #159c8a 0)`
                          : '#edf2f5',
                      }}
                      aria-hidden="true"
                    >
                      <b>{count(orders.length)}</b>
                    </div>
                    <div>
                      <p>
                        <i />
                        {txt('Pending', 'অপেক্ষমাণ')} <b>{count(pending)}</b>
                      </p>
                      <p>
                        <i />
                        {txt('Assigned', 'বরাদ্দকৃত')} <b>{count(assigned)}</b>
                      </p>
                    </div>
                  </div>
                </section>
                {shortcuts}
              </div>
            </div>
          </>
        );
      case 'orders':
        return (
          <OrderRegister
            role={role}
            lang={lang}
            orders={orders}
            selected={selected}
          />
        );
      case 'customer':
        return (
          <div className={styles.columns}>
            {table(orders, txt('Order history', 'অর্ডারের ইতিহাস'))}
            <section className={styles.card}>
              <h2>{txt('Customer services', 'গ্রাহক সেবা')}</h2>
              {rowLink(
                '/medical/customer',
                txt('Enter customer portal', 'গ্রাহক পোর্টালে প্রবেশ'),
                txt(
                  'Continue with your verified session',
                  'নিজের যাচাইকৃত সেশন ব্যবহার করুন',
                ),
                UsersRound,
              )}
              {rowLink(
                '/medical/finance/' + role,
                txt('Medical finance', 'মেডিকেল অর্থ বিভাগ'),
                txt(
                  'Open your authorized finance view',
                  'অনুমোদিত অর্থ বিভাগ খুলুন',
                ),
                Layers3,
              )}
              {rowLink(
                dest('appointments'),
                txt('Appointments', 'অ্যাপয়েন্টমেন্ট'),
                txt('Check booking status', 'বুকিংয়ের অবস্থা দেখুন'),
                CalendarDays,
              )}
              {rowLink(
                dest('requirements'),
                txt('Document checklist', 'নথির তালিকা'),
                txt(
                  'Review collection requirements',
                  'সংগ্রহের প্রয়োজনীয়তা দেখুন',
                ),
                Files,
              )}
            </section>
          </div>
        );
      case 'partners':
      case 'assignment':
        return <MedicalPartnerWorkspace area={area} lang={lang} />;
      case 'appointments':
        return <MonthCalendar lang={lang} role={role} orders={orders} />;
      case 'requirements':
      case 'verification':
        return (
          <MedicalDocumentWorkspace
            area={area}
            role={role}
            lang={lang}
            orders={orders}
          />
        );
      case 'results':
        return (
          <div className={styles.columns}>
            <section className={styles.card}>
              <h2>{txt('Medical progress stages', 'মেডিকেল অগ্রগতির ধাপ')}</h2>
              <ol className={styles.steps}>
                {[
                  txt('Application completed', 'আবেদন সম্পন্ন'),
                  txt('Medical processing', 'মেডিকেল প্রক্রিয়াধীন'),
                  txt('Awaiting results', 'ফলাফলের অপেক্ষায়'),
                  txt('Result published', 'ফলাফল প্রকাশিত'),
                ].map((s, i) => (
                  <li key={s}>
                    <span>{count(i + 1)}</span>
                    {s}
                  </li>
                ))}
              </ol>
            </section>
            <section className={styles.card}>
              {empty(
                txt('No released results', 'প্রকাশিত ফলাফল নেই'),
                txt(
                  'This preview contains no released clinical reports.',
                  'এই প্রিভিউতে কোনো প্রকাশিত মেডিকেল রিপোর্ট নেই।',
                ),
                ShieldCheck,
              )}
            </section>
          </div>
        );
      case 'complaints':
        return (
          <div className={styles.columns}>
            <section className={styles.card}>
              <h2>{txt('Case queue', 'অভিযোগের তালিকা')}</h2>
              {empty(
                txt('No sample cases', 'নমুনা অভিযোগ নেই'),
                txt(
                  'No complaint or escalation is linked to these sample orders.',
                  'এই নমুনা অর্ডারে কোনো অভিযোগ বা এস্কেলেশন যুক্ত নেই।',
                ),
                Inbox,
              )}
            </section>
            <section className={styles.card}>
              <h2>{txt('Support channels', 'সহায়তার মাধ্যম')}</h2>
              {rowLink(
                '/medical/customer?view=support',
                txt('Customer support', 'গ্রাহক সহায়তা'),
                txt(
                  'Sign in to submit an order-related request',
                  'অর্ডারসংক্রান্ত অনুরোধ দিতে সাইন ইন করুন',
                ),
                Headphones,
              )}
              {role !== 'customer' &&
                rowLink(
                  role === 'master' ? '/admin/medical' : '/medical/operations',
                  txt('Operations workspace', 'কার্যক্রমের কর্মক্ষেত্র'),
                  txt(
                    'Open authorized case management',
                    'অনুমোদিত ব্যবস্থাপনা খুলুন',
                  ),
                  ShieldCheck,
                )}
            </section>
          </div>
        );
    }
  }
  return (
    <>
      <section className={styles.hero} data-area={area}>
        <div>
          <p>
            <Activity size={16} /> {txt('Medical sector', 'মেডিকেল বিভাগ')}
            <span>/</span>
            {roleName}
          </p>
          <h1>{title}</h1>
          <div>
            {role === 'partner'
              ? label(personas.partner.scope)
              : label(descriptions[area])}
          </div>
        </div>
        {focusAreas.includes(area) ? (
          <SectorArtwork area={area as FocusArea} />
        ) : (
          waveform()
        )}
        {!focusAreas.includes(area) && (
          <span className={styles.heroGlyph} aria-hidden="true">
            <HeroIcon size={39} strokeWidth={1.5} />
          </span>
        )}
      </section>
      <div className={styles.scopeLine}>
        <ShieldCheck size={14} />
        {label(personas[role].scope)}
      </div>
      {content()}
    </>
  );
}
