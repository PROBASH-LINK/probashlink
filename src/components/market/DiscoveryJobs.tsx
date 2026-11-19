'use client';

import Link from 'next/link';
import { useRef, useState } from 'react';
import { ArrowDownUp, ChevronDown, Filter, Grid2X2, List, RotateCcw, Search, SlidersHorizontal, X } from 'lucide-react';
import { WorkIcon } from './MarketIcons';
import { usePublicCatalog } from './PublicCatalog';
import { useMarket } from './navigation';
import { matchesOffering, type FilterValues } from './catalog';
import { Breadcrumbs, fieldIcons, PreviewBadge, readFilters, ServiceCard, SupportStrip } from './DiscoveryShared';
import s from './discovery.module.css';

const dimensions = ['country', 'work', 'agency'] as const;
type Dimension = typeof dimensions[number];
const labels: Record<Dimension, readonly [string, string]> = { country: ['দেশ', 'Country'], work: ['কাজের ধরন', 'Work type'], agency: ['এজেন্সি', 'Agency'] } as const;
const all: Record<Dimension, readonly [string, string]> = { country: ['সব দেশ', 'All countries'], work: ['সব ধরনের কাজ', 'All work types'], agency: ['সব এজেন্সি', 'All agencies'] } as const;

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
  const Icon = fieldIcons[dimension];
  return <label className={s.selectField}>
    <Icon size={20} /><span><small>{t(...labels[dimension])}</small>
      <select value={value || ''} onChange={e => onChange(e.target.value || undefined)}>
        <option value="">{t(...all[dimension])}</option>
        {value && !options.some(o => o.value === value) && <option value={value}>{t('অজানা নির্বাচন', 'Unknown selection')}</option>}
        {options.map(o => <option key={o.value} value={o.value}>{o.text}</option>)}
      </select></span><ChevronDown size={16} className={s.selectArrow} />
  </label>;
}

function SearchBar({ filters, apply }: { filters: FilterValues; apply: (values: FilterValues) => void }) {
  const { t } = useMarket();
  const [draft, setDraft] = useState(filters);
  return <form className={s.searchBar} onSubmit={e => { e.preventDefault(); apply(draft); }}>
    {dimensions.map(key => <FilterSelect key={key} dimension={key} value={draft[key]} onChange={value => setDraft({ ...draft, [key]: value })} />)}
    <button className={s.blueLink}><Search size={20} />{t('খুঁজুন', 'Search')}</button>
  </form>;
}

function FilterSheet({ filters, apply }: { filters: FilterValues; apply: (values: FilterValues) => void }) {
  const { t } = useMarket();
  const [draft, setDraft] = useState(filters);
  const ref = useRef<HTMLDialogElement>(null);
  return <>
    <button className={s.mobileSelect} onClick={() => { setDraft(filters); ref.current?.showModal(); }}><Filter size={20} />{t('ফিল্টার', 'Filters')}</button>
    <dialog ref={ref} className={s.sheet} aria-labelledby="market-filters-title" onClick={e => { if (e.target === ref.current) ref.current?.close(); }}>
      <div className={s.sheetContent}>
        <header><h2 id="market-filters-title"><SlidersHorizontal size={21} />{t('ফিল্টার', 'Filters')}</h2>
          <button autoFocus aria-label={t('বাতিল', 'Cancel')} className={s.iconButton} onClick={() => ref.current?.close()}><X size={19} /></button></header>
        {dimensions.map(key => <FilterSelect key={key} dimension={key} value={draft[key]} onChange={value => setDraft({ ...draft, [key]: value })} />)}
        <button className={s.clearDraft} onClick={() => setDraft({})}><RotateCcw size={17} />{t('ফিল্টার মুছুন', 'Reset filters')}</button>
        <div className={s.sheetActions}><button className={s.outlineLink} onClick={() => ref.current?.close()}>{t('বাতিল', 'Cancel')}</button>
          <button className={s.blueLink} onClick={() => { apply(draft); ref.current?.close(); }}>{t('ফলাফল দেখুন', 'Apply filters')}</button></div>
      </div>
    </dialog>
  </>;
}

function SideFilters({ filters, apply }: { filters: FilterValues; apply: (values: FilterValues) => void }) {
  const { t } = useMarket();
  const options = useOptions();
  return <aside className={s.sidebar}>
    <h2><Filter size={23} />{t('ফিল্টার', 'Filters')}</h2>
    {dimensions.slice(0, 2).map(key => <details key={key} open>
      <summary>{t(...labels[key])}<ChevronDown size={16} /></summary>
      <div className={key === 'work' ? s.pills : s.checks}>
        {options[key].map(o => <button key={o.value} aria-pressed={filters[key] === o.value}
          onClick={() => apply({ ...filters, [key]: filters[key] === o.value ? undefined : o.value })}>
          {key === 'country' ? <span aria-hidden className={s.checkmark}>{filters[key] === o.value ? '✓' : ''}</span> : <WorkIcon work={o.value} size={16} />}{o.text}
        </button>)}
      </div>
    </details>)}
    <FilterSelect dimension="agency" value={filters.agency} onChange={agency => apply({ ...filters, agency })} />
    <button className={s.clearAll} onClick={() => apply({})}><RotateCcw size={17} />{t('ফিল্টার মুছুন', 'Clear filters')}</button>
  </aside>;
}

export default function DiscoveryJobs() {
  const { offerings, mode, countries } = usePublicCatalog();
  const { t, href, params, lang } = useMarket();
  const filters = readFilters(params);
  const sort = params.get('sort') || 'relevance';
  const view = params.get('view') === 'list' ? 'list' : 'grid';
  const options = useOptions();
  function update(values: FilterValues, nextSort = sort, nextView = view) {
    const url = href('/jobs', { ...values, sort: nextSort === 'relevance' ? undefined : nextSort, view: nextView === 'grid' ? undefined : nextView });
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
  const shortNames: Record<string,string> = { driving:t('ড্রাইভিং','Driving'), construction:t('নির্মাণ','Construction'), hospitality:t('হোটেল ও সেবা','Hospitality') };
  return <div className={s.resultsBg}><div className={'mk-wrap ' + s.resultsPage}>
    <div className={s.resultsIntro}><PreviewBadge /><Breadcrumbs items={[{ label: t('কাজের তথ্য', 'Work information') }]} /></div>
    <h1 className={s.resultTitle}>{t('আপনার পছন্দের কাজ খুঁজুন', 'Find work that fits your skills')}</h1>
    <SideFilters filters={filters} apply={update} />
    <div className={s.resultsMain}>
      <SearchBar key={dimensions.map(key => filters[key] || '').join('/')} filters={filters} apply={update} />
      <div className={s.mobileFilters}><FilterSheet filters={filters} apply={update} />
        <label className={s.mobileSelect}><ArrowDownUp size={19} /><span>{t('সাজান', 'Sort')}</span><select aria-label={t('সাজান', 'Sort')} value={sort} onChange={e => update(filters, e.target.value)}>{sortOptions}</select></label>
      </div>
      <div className={s.quick}>
        {[{ value: '', text: t('সব', 'All') }, ...['driving', 'construction', 'hospitality', 'logistics', 'electrical', 'maintenance', 'support'].map(id => options.work.find(o => o.value === id)!)].map(o =>
          <button key={o.value} aria-label={o.text} aria-pressed={(filters.work || '') === o.value} onClick={() => update({ ...filters, work: o.value || undefined })}>{shortNames[o.value] || o.text}</button>)}
      </div>
      <div className={s.toolbar}>
        <div className={s.activeFilters}>{active.length ? <>
          <span>{t('নির্বাচিত ফিল্টার', 'Active filters')}</span>
          {active.map(key => <button key={key} onClick={() => update({ ...filters, [key]: undefined })} aria-label={t('সরান', 'Remove') + ' ' + (options[key].find(o => o.value === filters[key])?.text || filters[key])}>
            {options[key].find(o => o.value === filters[key])?.text || t('অজানা নির্বাচন', 'Unknown selection')}<X size={14} /></button>)}
        </> : <span>{t('সব কাজ ও সেবা', 'All work & services')}</span>}</div>
        <div className={s.desktopTools}><label>{t('সাজান', 'Sort')} <select value={sort} onChange={e => update(filters, e.target.value)}>{sortOptions}</select></label>
          <div className={s.viewSwitch}>{(['grid','list'] as const).map(mode =>
            <button key={mode} aria-pressed={view === mode} aria-label={mode === 'grid' ? t('গ্রিড', 'Grid view') : t('তালিকা', 'List view')} onClick={() => update(filters, sort, mode)}>{mode === 'grid' ? <Grid2X2 size={18} /> : <List size={18} />}</button>)}</div>
        </div>
      </div>
      <p className={s.resultCount} aria-live="polite">{rows.length.toLocaleString(lang)} {mode === 'demo' ? t('টি নমুনা সেবা', rows.length === 1 ? 'sample service' : 'sample services') : t('টি বিষয়', rows.length === 1 ? 'topic' : 'topics')}</p>
      <div className={s.resultGrid} data-view={view}>{rows.map(row => <ServiceCard key={row.id} offer={row} chosenAgency={filters.agency} />)}</div>
      {!rows.length && <section className={s.empty}><Search size={33} /><h2>{t('এই নির্বাচনে কোনো সেবা পাওয়া যায়নি', 'No services match this selection')}</h2>
        <p>{t('নির্বাচিত দেশ, কাজ ও এজেন্সির জন্য তালিকায় কোনো সেবা নেই। একটি ফিল্টার সরিয়ে আবার দেখুন।', 'This catalogue has no service for this combination. Remove a filter to see other options.')}</p>
        <Link href={href('/jobs')} className={s.outlineLink}>{t('সব কাজ দেখুন', 'Browse all work')}</Link></section>}
      <SupportStrip values={filters} />
    </div>
  </div></div>;
}
