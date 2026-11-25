'use client';

import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import {
  Activity,
  Building2,
  ArrowUpRight,
  CalendarDays,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock3,
  FileCheck2,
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
import { requiredDocumentKinds } from '@/lib/medical/task';
import { documentLabels } from './document-labels';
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
function MonthCalendar({ lang }: { lang: Language }) {
  const [selected, setSelected] = useState(() => {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Dhaka',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date());
    const n = (key: string) => Number(parts.find((p) => p.type === key)?.value);
    return new Date(n('year'), n('month') - 1, n('day'), 12);
  });
  const locale = lang === 'bn' ? 'bn-BD' : 'en-GB';
  const first = new Date(selected.getFullYear(), selected.getMonth(), 1);
  const days = new Date(
    selected.getFullYear(),
    selected.getMonth() + 1,
    0,
  ).getDate();
  const move = (offset: number) =>
    setSelected(
      new Date(selected.getFullYear(), selected.getMonth() + offset, 1, 12),
    );
  return (
    <div className={styles.calendarGrid}>
      <section className={styles.card}>
        <div className={styles.cardHead}>
          <h2>
            {selected.toLocaleDateString(locale, {
              month: 'long',
              year: 'numeric',
            })}
          </h2>
          <div>
            <button
              aria-label={lang === 'bn' ? 'আগের মাস' : 'Previous month'}
              onClick={() => move(-1)}
            >
              <ChevronLeft size={18} />
            </button>
            <button
              aria-label={lang === 'bn' ? 'পরের মাস' : 'Next month'}
              onClick={() => move(1)}
            >
              <ChevronRight size={18} />
            </button>
          </div>
        </div>
        <div className={styles.month}>
          {Array.from({ length: 7 }, (_, i) => (
            <span key={i}>
              {new Date(2026, 0, 4 + i).toLocaleDateString(locale, {
                weekday: 'narrow',
              })}
            </span>
          ))}
          {Array.from({ length: first.getDay() }, (_, i) => (
            <i key={'empty' + i} />
          ))}
          {Array.from({ length: days }, (_, i) => i + 1).map((day) => (
            <button
              key={day}
              aria-pressed={day === selected.getDate()}
              aria-label={new Date(
                selected.getFullYear(),
                selected.getMonth(),
                day,
              ).toLocaleDateString(locale, { dateStyle: 'full' })}
              onClick={() =>
                setSelected(
                  new Date(
                    selected.getFullYear(),
                    selected.getMonth(),
                    day,
                    12,
                  ),
                )
              }
            >
              {day.toLocaleString(locale)}
            </button>
          ))}
        </div>
      </section>
      <section className={styles.card} aria-live="polite">
        <h2>
          {selected.toLocaleDateString(locale, {
            weekday: 'long',
            day: 'numeric',
            month: 'long',
          })}
        </h2>
        <div className={styles.empty}>
          <CalendarDays />
          <strong>
            {lang === 'bn'
              ? 'কোনো সময় নির্ধারিত নেই'
              : 'No appointment scheduled'}
          </strong>
          <p>
            {lang === 'bn'
              ? 'নমুনা অর্ডারে কোনো বুকিং বা সময় দেওয়া নেই।'
              : 'The sample orders contain no booking dates or available time slots.'}
          </p>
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
  const [filter, setFilter] = useState('');
  const [term, setTerm] = useState('');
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
  const chosen = orders.find((order) => order.id === selected);
  const HeroIcon =
    role === 'master' && area === 'overview' ? ShieldCheck : heroIcons[area];
  const link = (url: string, name: string) => (
    <Link href={url} prefetch={false} className={styles.action}>
      {name}
      <ArrowUpRight size={16} />
    </Link>
  );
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
  const table = (data: Order[], heading: string, controls = false) => (
    <section className={styles.card}>
      <div className={styles.cardHead}>
        <h2>{heading}</h2>
        <span className={styles.itemCount}>{count(data.length)}</span>
      </div>
      {controls && (
        <div className={styles.filters}>
          <label>
            <Search size={16} />
            <input
              value={term}
              onChange={(e) => setTerm(e.target.value)}
              placeholder={txt('Search order ID', 'অর্ডার আইডি খুঁজুন')}
              aria-label={txt('Search order ID', 'অর্ডার আইডি খুঁজুন')}
            />
          </label>
          <select
            aria-label={txt('Filter by status', 'অবস্থা অনুযায়ী বাছাই')}
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          >
            <option value="">{txt('All statuses', 'সব অবস্থা')}</option>
            {[...new Set(orders.map((o) => o.status))].map((s) => (
              <option key={s} value={s}>
                {status(s)}
              </option>
            ))}
          </select>
        </div>
      )}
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
          <div className={styles.stack}>
            {chosen && (
              <section className={styles.card}>
                <div className={styles.cardHead}>
                  <h2>{chosen.id}</h2>
                  {link(dest('orders'), txt('All orders', 'সব অর্ডার'))}
                </div>
                <dl className={styles.detail}>
                  <div>
                    <dt>{txt('Order status', 'অর্ডারের অবস্থা')}</dt>
                    <dd>{status(chosen.status)}</dd>
                  </div>
                  <div>
                    <dt>{txt('Document evidence', 'নথির প্রমাণ')}</dt>
                    <dd>
                      {txt(
                        'No verified revision in this view',
                        'এই ভিউতে যাচাইকৃত সংস্করণ নেই',
                      )}
                    </dd>
                  </div>
                </dl>
              </section>
            )}
            {table(
              orders.filter(
                (o) =>
                  (!filter || o.status === filter) &&
                  o.id.toLowerCase().includes(term.trim().toLowerCase()),
              ),
              txt('Order register', 'অর্ডার তালিকা'),
              true,
            )}
          </div>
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
        return (
          <div className={styles.columns}>
            <section className={styles.card}>
              <h2>
                {txt(
                  'Diagnostic partner directory',
                  'ডায়াগনস্টিক পার্টনার তালিকা',
                )}
              </h2>
              {rowLink(
                '/medical/partners/manager',
                txt('Partner management', 'পার্টনার ব্যবস্থাপনা'),
                txt(
                  'Review enrollment, verification and coverage',
                  'নিবন্ধন, যাচাই ও সেবার এলাকা দেখুন',
                ),
                UsersRound,
              )}
              {rowLink(
                '/medical/partners/apply',
                txt('Partner application', 'পার্টনার আবেদন'),
                txt('Open the application form', 'আবেদন ফর্ম খুলুন'),
                ClipboardList,
              )}
              {rowLink(
                '/medical/partners/dashboard',
                txt('Partner workspace', 'পার্টনারের কাজ'),
                txt(
                  'Open the partner task list',
                  'পার্টনারের কাজের তালিকা খুলুন',
                ),
                ClipboardList,
              )}
            </section>
            <section className={styles.card}>
              <h2>{txt('Assigned workload', 'বরাদ্দকৃত কাজ')}</h2>
              <p className={styles.bigNumber}>{count(assigned)}</p>
              <p>
                {txt(
                  'Orders currently assigned in your scope.',
                  'আপনার আওতায় বর্তমানে বরাদ্দকৃত অর্ডার।',
                )}
              </p>
            </section>
          </div>
        );
      case 'assignment':
        return (
          <div className={styles.columns}>
            {table(
              orders.filter((o) => o.status === 'Pending'),
              txt('Assignment queue', 'বরাদ্দের তালিকা'),
            )}
            <section className={styles.card}>
              <h2>{txt('Assignment tools', 'বরাদ্দের সরঞ্জাম')}</h2>
              {rowLink(
                '/medical/partners/manager/assignments',
                txt('Find eligible partners', 'যোগ্য পার্টনার খুঁজুন'),
                txt(
                  'Review location, capacity and available offers',
                  'এলাকা, ধারণক্ষমতা ও অফার দেখুন',
                ),
                Shuffle,
              )}
              {rowLink(
                '/medical/partners/manager/exceptions',
                txt('Assignment exceptions', 'বরাদ্দের ব্যতিক্রম'),
                txt(
                  'Review orders requiring attention',
                  'বিশেষ পর্যালোচনার অর্ডার দেখুন',
                ),
                ShieldCheck,
              )}
            </section>
          </div>
        );
      case 'appointments':
        return (
          <div className={styles.stack}>
            <MonthCalendar lang={lang} />
            {table(orders, txt('Orders in this scope', 'আওতাধীন অর্ডার'))}
          </div>
        );
      case 'requirements':
        return (
          <section className={styles.card}>
            <h2>{txt('Document checklist', 'প্রয়োজনীয় নথির তালিকা')}</h2>
            {requiredDocumentKinds.map((kind, i) => (
              <div className={styles.checkItem} key={kind}>
                <span className={styles.glyph}>
                  {i === 2 ? <ScanLine /> : <Files />}
                </span>
                <div>
                  <strong>{documentLabels[kind][lang]}</strong>
                  <span lang={lang === 'en' ? 'bn' : 'en'}>
                    {documentLabels[kind][lang === 'en' ? 'bn' : 'en']}
                  </span>
                  <small>
                    {i === 2
                      ? txt(
                          'Camera capture or gallery upload',
                          'ক্যামেরায় তুলুন বা গ্যালারি থেকে দিন',
                        )
                      : txt(
                          'Required for document collection',
                          'নথি সংগ্রহে প্রয়োজন',
                        )}
                  </small>
                </div>
              </div>
            ))}
          </section>
        );
      case 'verification':
        return (
          <section className={styles.card}>
            <h2>{txt('Verification workspace', 'যাচাইয়ের কর্মক্ষেত্র')}</h2>
            {rowLink(
              '/medical/partners/manager/documents',
              txt('Open document review', 'নথি যাচাই কেন্দ্র'),
              txt(
                'Inspect the current revision using reviewer access',
                'পর্যালোচকের অনুমতি নিয়ে বর্তমান নথি দেখুন',
              ),
              FileCheck2,
            )}
            {rowLink(
              '/medical/partners/manager/documents/exceptions',
              txt('Correction requests', 'নথির ব্যতিক্রম'),
              txt(
                'Review exceptions and follow-up actions',
                'ব্যতিক্রম ও পরবর্তী করণীয় দেখুন',
              ),
              ClipboardList,
            )}
          </section>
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
        {waveform()}
        <span className={styles.heroGlyph} aria-hidden="true">
          <HeroIcon size={39} strokeWidth={1.5} />
        </span>
      </section>
      <div className={styles.scopeLine}>
        <ShieldCheck size={14} />
        {label(personas[role].scope)}
      </div>
      {content()}
    </>
  );
}
