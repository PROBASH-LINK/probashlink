'use client';

import Link from 'next/link';
import { useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { ArrowDownUp, ChevronDown, ListFilter, RotateCcw, Search, X } from 'lucide-react';
import { usePublicCatalog } from './PublicCatalog';
import { useMarket } from './navigation';
import { matchesOffering, type FilterValues } from './catalog';
import { Breadcrumbs, cx, PreviewBadge, readFilters, ServiceCard, SupportStrip } from './DiscoveryShared';
import s from './discovery.module.css';

const dimensions = ['country', 'work', 'agency'] as const;
type Dimension = typeof dimensions[number];
const labels: Record<Dimension, readonly [string, string]> = { country: ['দেশ', 'Country'], work: ['কাজের ধরন', 'Type of work'], agency: ['এজেন্সি', 'Agency'] } as const;
const all: Record<Dimension, readonly [string, string]> = { country: ['সব দেশ', 'All countries'], work: ['সব ধরনের কাজ', 'All work types'], agency: ['সব এজেন্সি', 'All agencies'] } as const;
/** One string per filter combination; the filter bar and sheet are keyed by it so their drafts reset. */
const keyOf = (values: FilterValues) => dimensions.map(key => values[key] || '').join('/');
type FocusTarget = () => HTMLElement | null | undefined;

function useOptions() {
  const { agencies, countries, works } = usePublicCatalog();
  const { t } = useMarket();
  return {
    country: countries.map(c => ({ value: c.id, text: t(c.bn, c.en) })),
    work: works.map(w => ({ value: w.id, text: t(w.bn, w.en) })),
    agency: agencies.map(a => ({ value: a.id, text: a.name })),
  };
}

function FilterSelect({ dimension, value, onChange }: { dimension: Dimension; value?: string; onChange: (value?: string) => void }) {
  const { t } = useMarket();
  const options = useOptions()[dimension];
  return <label className="pl-field"><span>{t(...labels[dimension])}</span>
    <span className="pl-select"><select name={dimension} value={value || ''} onChange={e => onChange(e.target.value || undefined)}>
      <option value="">{t(...all[dimension])}</option>
      {value && !options.some(o => o.value === value) && <option value={value}>{t('অজানা নির্বাচন', 'Unknown selection')}</option>}
      {options.map(o => <option key={o.value} value={o.value}>{o.text}</option>)}
    </select><ChevronDown aria-hidden="true" /></span>
  </label>;
}

/** Shown from 600 px. A plain GET to /jobs also works before the page is interactive. */
function SearchBar({ filters, apply }: { filters: FilterValues; apply: (values: FilterValues) => void }) {
  const { t, lang } = useMarket();
  const [draft, setDraft] = useState(filters);
  return <form className="pl-filterbar" action="/jobs" method="get" role="search" aria-label={t('কাজ খুঁজুন', 'Find work')} onSubmit={e => { e.preventDefault(); apply(draft); }}>
    {lang === 'en' && <input type="hidden" name="lang" value="en" />}
    {dimensions.map(key => <FilterSelect key={key} dimension={key} value={draft[key]} onChange={value => setDraft({ ...draft, [key]: value })} />)}
    <span className={s.submitCell}><button className="pl-btn pl-btn--primary" type="submit"><Search aria-hidden="true" />{t('খুঁজুন', 'Search')}</button></span>
  </form>;
}

/** Below 600 px. Rendered outside the hidden mobile row so it stays usable if the screen rotates. */
function FilterSheet({ sheetRef, filters, apply }: { sheetRef: RefObject<HTMLDialogElement | null>; filters: FilterValues; apply: (values: FilterValues) => void }) {
  const { t } = useMarket();
  const [draft, setDraft] = useState(filters);
  const close = () => sheetRef.current?.close();
  return <dialog ref={sheetRef} className={s.sheet} aria-labelledby="market-filters-title" onClose={() => setDraft(filters)}
    onClick={e => { if (e.target === sheetRef.current) close(); }}>
    <div className={s.sheetHead}>
      <h2 id="market-filters-title" className="pl-h3">{t('ফিল্টার', 'Filters')}</h2>
      <button type="button" aria-label={t('বাতিল', 'Cancel')} className={s.iconButton} onClick={close}><X aria-hidden="true" /></button>
    </div>
    <div className={s.sheetBody}>
      {dimensions.map(key => <FilterSelect key={key} dimension={key} value={draft[key]} onChange={value => setDraft({ ...draft, [key]: value })} />)}
      <button type="button" className={cx('pl-link', s.textButton)} onClick={() => setDraft({})}><RotateCcw size={18} aria-hidden="true" />{t('ফিল্টার মুছুন', 'Reset filters')}</button>
    </div>
    <div className={s.sheetActions}>
      <button type="button" className="pl-btn pl-btn--secondary" onClick={close}>{t('বাতিল', 'Cancel')}</button>
      <button type="button" className="pl-btn pl-btn--primary" onClick={() => { apply(draft); close(); }}>{t('ফলাফল দেখুন', 'Apply filters')}</button>
    </div>
  </dialog>;
}

export default function DiscoveryJobs({ artwork }: { artwork?: Record<string, string> } = {}) {
  const { offerings, mode, countries } = usePublicCatalog();
  const { t, href, params, lang } = useMarket();
  const filters = readFilters(params);
  const sort = params.get('sort') || 'relevance';
  const options = useOptions();
  const sheet = useRef<HTMLDialogElement>(null);
  // The retired grid/list `view` parameter is ignored and dropped on the next change.
  function update(values: FilterValues, nextSort = sort) {
    const url = href('/jobs', { ...values, sort: nextSort === 'relevance' ? undefined : nextSort });
    if (url !== location.pathname + location.search) window.history.pushState(null, '', url);
  }
  const topics=new Set<string>();
  const rows = offerings.filter(row => {
    if (!matchesOffering(row,filters)) return false;
    if (filters.agency || row.opportunityType!=='information') return true;
    const key=row.serviceId ?? row.id;
    if (topics.has(key)) return false;
    topics.add(key);return true;
  });
  if (sort === 'name' || sort === 'country') rows.sort((a, b) => {
    if (sort === 'name') return a[lang].localeCompare(b[lang], lang);
    const first = countries.find(c => c.id === a.country)!, second = countries.find(c => c.id === b.country)!;
    return first[lang].localeCompare(second[lang], lang);
  });
  const sortOptions = <><option value="relevance">{t('প্রাসঙ্গিকতা অনুযায়ী', 'Relevance')}</option><option value="name">{t('কাজের নাম অনুযায়ী', 'Service name')}</option><option value="country">{t('দেশের নাম অনুযায়ী', 'Country name')}</option></>;
  const active = dimensions.filter(key => filters[key]);
  const activeText = (key: Dimension) => options[key].find(o => o.value === filters[key])?.text || t('অজানা নির্বাচন', 'Unknown selection');
  const shortNames: Record<string,string> = { driving:t('ড্রাইভিং','Driving'), construction:t('নির্মাণ','Construction'), hospitality:t('হোটেল ও সেবা','Hospitality') };
  const filtersKey = keyOf(filters);
  const count = rows.length.toLocaleString(lang);
  // Submitting the filter bar remounts it, and removing a chip or clearing the filters deletes the focused
  // button. Once the new results are committed, focus moves to a control that is still on the page.
  const countRef = useRef<HTMLParagraphElement>(null);
  const chipRefs = useRef<Partial<Record<Dimension, HTMLButtonElement | null>>>({});
  const focusAfter = useRef<{ key: string; target: FocusTarget } | null>(null);
  useLayoutEffect(() => {
    const pending = focusAfter.current;
    focusAfter.current = null;
    if (pending?.key === filtersKey) pending.target()?.focus();
  }, [filtersKey]);
  const resultCount: FocusTarget = () => countRef.current;
  function updateAndFocus(values: FilterValues, target: FocusTarget) {
    const key = keyOf(values);
    focusAfter.current = key === filtersKey ? null : { key, target };
    update(values);
  }
  /** The chip that moves into the removed chip's place gets focus, else the one before it, else the count. */
  function removeFilter(key: Dimension) {
    const rest = active.filter(other => other !== key), i = active.indexOf(key), next = rest[i] ?? rest[i - 1];
    updateAndFocus({ ...filters, [key]: undefined }, () => next ? chipRefs.current[next] : countRef.current);
  }
  return <>
    <section className="pl-pagehead" data-variant="directory">
      <div className="mk-wrap">
        <div className="pl-pagehead__inner">
          <Breadcrumbs items={[{ label: t('কাজের তথ্য', 'Work information') }]} />
          <PreviewBadge />
          <h1>{t('আপনার পছন্দের কাজ খুঁজুন', 'Find work that fits your skills')}</h1>
          <p className="pl-lead">{t('দেশ, কাজের ধরন বা এজেন্সি বেছে তালিকা ছোট করুন।', 'Narrow the list by country, type of work or agency.')}</p>
        </div>
        <div className={s.searchWrap}><SearchBar key={filtersKey} filters={filters} apply={values => updateAndFocus(values, resultCount)} /></div>
        <div className={s.mobileRow}>
          <button type="button" className="pl-btn pl-btn--secondary" onClick={() => sheet.current?.showModal()}>
            <ListFilter aria-hidden="true" />{t('ফিল্টার', 'Filters')}{active.length > 0 && <span className="pl-count">{active.length.toLocaleString(lang)}</span>}</button>
          <label className={cx('pl-btn pl-btn--secondary', s.sortButton)}><ArrowDownUp aria-hidden="true" />{t('সাজান', 'Sort')}
            <select value={sort} onChange={e => update(filters, e.target.value)}>{sortOptions}</select></label>
        </div>
      </div>
    </section>
    <FilterSheet key={filtersKey} sheetRef={sheet} filters={filters} apply={update} />
    <div className={cx('mk-wrap', s.results)}>
      <div className="pl-chiprow" role="group" aria-label={t('কাজের ধরন', 'Type of work')}>
        {[{ value: '', text: t('সব', 'All') }, ...options.work].map(o =>
          <button type="button" key={o.value} className="pl-chip" aria-label={o.text} aria-pressed={(filters.work || '') === o.value} onClick={() => update({ ...filters, work: o.value || undefined })}>{shortNames[o.value] || o.text}</button>)}
      </div>
      {active.length > 0 && <div className={s.active}>
        <span className={s.activeLabel}>{t('নির্বাচিত ফিল্টার', 'Active filters')}</span>
        {active.map(key => <button type="button" key={key} ref={el => { chipRefs.current[key] = el; }} className="pl-chip" onClick={() => removeFilter(key)} aria-label={t('সরান', 'Remove') + ' ' + activeText(key)}>
          {activeText(key)}<X size={16} aria-hidden="true" /></button>)}
        <button type="button" className={cx('pl-link', s.textButton)} onClick={() => updateAndFocus({}, resultCount)}>{t('ফিল্টার মুছুন', 'Clear filters')}</button>
      </div>}
      <div className={s.toolbar}>
        <p ref={countRef} tabIndex={-1} className={s.count} aria-live="polite">{mode === 'demo'
          ? t(count + 'টি নমুনা সেবা', count + (rows.length === 1 ? ' sample service' : ' sample services'))
          : t(count + 'টি বিষয়', count + (rows.length === 1 ? ' topic' : ' topics'))}</p>
        <label className={s.sortField}><span>{t('সাজান', 'Sort')}</span>
          <span className="pl-select"><select value={sort} onChange={e => update(filters, e.target.value)}>{sortOptions}</select><ChevronDown aria-hidden="true" /></span></label>
      </div>
      {rows.length > 0 && <div className="pl-rows">{rows.map(row => <ServiceCard key={row.id} offer={row} chosenAgency={filters.agency} image={artwork?.[row.work]} />)}</div>}
      {!rows.length && <section className="pl-empty"><Search aria-hidden="true" />
        <h2>{t('এই নির্বাচনে কোনো সেবা পাওয়া যায়নি', 'No services match this selection')}</h2>
        {active.length > 0 && <>
          <p>{t('নির্বাচিত দেশ, কাজ ও এজেন্সির জন্য তালিকায় কোনো সেবা নেই। একটি ফিল্টার সরিয়ে আবার দেখুন।', 'This catalogue has no service for this combination. Remove a filter to see other options.')}</p>
          <Link href={href('/jobs')} className="pl-btn pl-btn--secondary">{t('সব কাজ দেখুন', 'Browse all work')}</Link>
        </>}
      </section>}
      <SupportStrip />
    </div>
  </>;
}
