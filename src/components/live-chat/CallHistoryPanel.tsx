'use client';

import { useMemo, useRef, useState, type ReactNode } from 'react';
import { ArrowDownLeft, ArrowUpRight, ChevronLeft, Phone, Search, UserRound, X } from 'lucide-react';
import type { VoiceCall } from '@/lib/live-chat/calling';
import s from './CallHistoryPanel.module.css';

export type CallHistoryPanelProps = {
  history: VoiceCall[];
  activeCalls: VoiceCall[];
  loading: boolean;
  error?: string | null;
  onRetry: () => void;
  selectedId: string | null;
  onSelect: (call: VoiceCall) => void;
  conversation?: string | null;
  name?: string;
  scopeLabel?: string;
  onClose?: () => void;
  toolbar?: ReactNode;
  children?: ReactNode;
};

const terminalStates = new Set(['ended', 'rejected', 'failed', 'missed']);
const dateFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Dhaka' });
const timeFormat = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Dhaka' });
const dayFormat = new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'Asia/Dhaka' });

function callDate(call: VoiceCall) {
  const date = new Date(call.created_at);
  return Number.isFinite(date.getTime()) ? date : null;
}

function dateLabel(call: VoiceCall, now: Date) {
  const date = callDate(call);
  if (!date) return 'Date unavailable';
  const day = dayFormat.format(date);
  if (day === dayFormat.format(now)) return 'Today';
  if (day === dayFormat.format(new Date(now.getTime() - 86_400_000))) return 'Yesterday';
  return dateFormat.format(date);
}

function timeLabel(call: VoiceCall) {
  const date = callDate(call);
  return date ? timeFormat.format(date) : 'Time unavailable';
}

function callStatus(call: VoiceCall) {
  switch (call.state) {
    case 'missed': return 'Missed';
    case 'ended': return 'Ended';
    case 'rejected': return 'Declined';
    case 'failed': return 'Failed';
    case 'accepted': return 'Accepted';
    case 'connected': return 'Connected';
    case 'ringing': return 'Ringing';
    case 'initiated':
    case 'preparing': return 'Calling';
    case 'preaccepted':
    case 'negotiating': return 'Connecting';
    case 'review': return 'Provider review needed';
    default: return 'Status unavailable';
  }
}

function durationLabel(call: VoiceCall) {
  // The provider also stores zero when duration was not supplied.
  if (call.duration === null || !Number.isFinite(call.duration) || call.duration <= 0) return 'Duration not recorded';
  const total = Math.floor(call.duration);
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return minutes > 0 ? `${minutes} min ${seconds} sec` : `${seconds} sec`;
}

function directionLabel(call: VoiceCall) {
  return call.direction === 'USER_INITIATED' ? 'Incoming' : 'Outgoing';
}

function CallDirection({ call, className }: { call: VoiceCall; className?: string }) {
  const Icon = call.direction === 'USER_INITIATED' ? ArrowDownLeft : ArrowUpRight;
  return <Icon size={15} strokeWidth={2.2} className={className} aria-hidden="true" />;
}

function ContactAvatar({ displayName, large = false }: { displayName?: string; large?: boolean }) {
  const initial = displayName?.trim().match(/[A-Za-z\u0980-\u09FF]/u)?.[0];
  return <span className={`${s.avatar} ${large ? s.avatarLarge : ''}`} aria-hidden="true">
    {initial ? initial.toUpperCase() : <UserRound size={large ? 28 : 22} strokeWidth={1.65} />}
  </span>;
}

export function CallHistoryPanel({ history, activeCalls, loading, error, onRetry, selectedId, onSelect, conversation, name, scopeLabel, onClose, toolbar, children }: CallHistoryPanelProps) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | 'missed'>('all');
  const [backedOutId, setBackedOutId] = useState<string | null>(null);
  const [showControls, setShowControls] = useState(false);
  const searchInput = useRef<HTMLInputElement>(null);
  const detailHeading = useRef<HTMLHeadingElement>(null);
  const focusDetail = () => requestAnimationFrame(() => {
    if (window.matchMedia('(max-width: 780px)').matches) detailHeading.current?.focus();
  });
  const now = new Date();
  const calls = useMemo(() => {
    const records = new Map<string, VoiceCall>();
    for (const call of history) records.set(call.id, call);
    for (const call of activeCalls) records.set(call.id, { ...records.get(call.id), ...call });
    return [...records.values()].sort((left, right) => {
      const timeDifference = (callDate(right)?.getTime() ?? 0) - (callDate(left)?.getTime() ?? 0);
      return timeDifference || left.id.localeCompare(right.id);
    });
  }, [history, activeCalls]);
  const selected = calls.find(call => call.id === selectedId);
  const knownName = (call: VoiceCall) => call.contact_name?.trim() || (conversation && call.conversation === conversation ? name?.trim() : undefined);
  const displayName = (call: VoiceCall) => knownName(call) || call.peer || 'Unknown caller';
  const search = query.trim().toLocaleLowerCase();
  const searchDigits = search.replace(/[^0-9]/g, '');
  const visible = calls.filter(call => {
    // An ended call with no duration is not proof of a missed call.
    if (filter === 'missed' && call.state !== 'missed') return false;
    return !search || displayName(call).toLocaleLowerCase().includes(search) || call.peer.toLocaleLowerCase().includes(search) || (searchDigits.length > 0 && call.peer.replace(/[^0-9]/g, '').includes(searchDigits));
  });
  const ongoing = visible.filter(call => !terminalStates.has(call.state) && activeCalls.some(active => active.id === call.id));
  const recent = visible.filter(call => !ongoing.some(active => active.id === call.id));
  const contactCalls = selected ? calls.filter(call => selected.conversation ? call.conversation === selected.conversation : !call.conversation && call.peer === selected.peer) : [];
  const detailGroups = new Map<string, VoiceCall[]>();
  for (const call of contactCalls) {
    const day = dateLabel(call, now);
    detailGroups.set(day, [...(detailGroups.get(day) ?? []), call]);
  }
  const mobileDetail = Boolean(selected && backedOutId !== selected.id) || showControls;
  const choose = (call: VoiceCall) => {
    setBackedOutId(null);
    setShowControls(false);
    onSelect(call);
    focusDetail();
  };
  const back = () => {
    setBackedOutId(selected?.id ?? null);
    setShowControls(false);
    requestAnimationFrame(() => searchInput.current?.focus());
  };

  const renderRow = (call: VoiceCall, active = false) => {
    const missed = call.state === 'missed';
    const title = displayName(call);
    const date = callDate(call);
    return <li key={call.id}>
      <button type="button" className={`${s.callRow} ${selected?.id === call.id ? s.selected : ''}`} onClick={() => choose(call)} aria-pressed={selected?.id === call.id}>
        <ContactAvatar displayName={knownName(call)} />
        <span className={s.rowBody}>
          <span className={s.rowTop}><span className={s.contactName}>{title}</span><time className={s.rowTime} dateTime={date?.toISOString()}>{dateLabel(call, now) === 'Today' ? timeLabel(call) : dateLabel(call, now)}</time></span>
          <span className={`${s.rowSubtitle} ${missed ? s.missed : ''}`}>
            <CallDirection call={call} />
            <span>{missed ? 'Missed' : directionLabel(call)}</span>
            {active ? <span className={s.liveBadge}>{callStatus(call)}</span> : !missed && <span className={s.stateLabel}>· {callStatus(call)}</span>}
          </span>
        </span>
      </button>
    </li>;
  };

  return <div className={`${s.workspace} ${mobileDetail ? s.showDetail : ''}`}>
    <section className={s.listPanel} aria-label="Calls history">
      <div className={s.listHeader}>
        <div><h2 className={s.heading}>Calls</h2>{scopeLabel && <p className={s.scope}>{scopeLabel}</p>}</div>
        <div className={s.headerActions}>{toolbar}{onClose && <button type="button" className={`${s.iconButton} ${s.mobileClose}`} onClick={onClose} aria-label="Minimize calls"><X size={22} /></button>}</div>
      </div>
      <div className={s.searchAndFilters}>
        <label className={s.searchBox}>
          <Search size={19} aria-hidden="true" />
          <input ref={searchInput} type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search name or number" aria-label="Search calls by name or number" />
        </label>
        <div className={s.filters} aria-label="Filter call history">
          <button type="button" className={`${s.filterButton} ${filter === 'all' ? s.filterActive : ''}`} aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>All</button>
          <button type="button" className={`${s.filterButton} ${filter === 'missed' ? s.filterActive : ''}`} aria-pressed={filter === 'missed'} onClick={() => setFilter('missed')}>Missed</button>
        </div>
      </div>
      {error && <div className={s.errorNotice} role="alert"><p>{error}</p><button type="button" onClick={onRetry} disabled={loading}>Try again</button></div>}
      <div className={s.scrollList} aria-busy={loading}>
        {ongoing.length > 0 && <div className={s.listGroup}><h3 className={s.sectionHeading}>Current calls</h3><ul className={s.callList}>{ongoing.map(call => renderRow(call, true))}</ul></div>}
        <div className={s.listGroup}>
          <div className={s.sectionHeadingRow}><h3 className={s.sectionHeading}>Recent</h3>{loading && calls.length > 0 && <span className={s.refreshing} role="status">Updating…</span>}</div>
          {recent.length > 0 ? <ul className={s.callList}>{recent.map(call => renderRow(call))}</ul> : <div className={s.listEmpty} role="status">
            <Phone size={27} strokeWidth={1.5} aria-hidden="true" />
            <strong>{loading && calls.length === 0 ? 'Loading calls…' : search ? 'No matching calls' : filter === 'missed' ? 'No calls marked as missed' : error ? 'Call history is unavailable' : 'No recent calls'}</strong>
            {!loading && !error && <p>{search ? 'Try another name or number.' : filter === 'missed' ? 'Only calls explicitly marked as missed appear here.' : 'Available call records will appear here.'}</p>}
          </div>}
        </div>
      </div>
      {children && <button type="button" className={s.mobileControlsButton} onClick={() => {setShowControls(true);focusDetail();}}><Phone size={16} aria-hidden="true" /> Call controls</button>}
    </section>

    <section className={s.detailPanel} aria-label="Call information">
      <div className={s.detailHeader}>
        <div className={s.detailTitle}><button type="button" className={`${s.iconButton} ${s.backButton}`} onClick={back} aria-label="Back to calls"><ChevronLeft size={23} /></button><h2 ref={detailHeading} tabIndex={-1} className={s.heading}>Call info</h2></div>
        {onClose && <button type="button" className={s.iconButton} onClick={onClose} aria-label="Minimize calls"><X size={23} /></button>}
      </div>
      <div className={s.detailContent}>
        {selected ? <article className={s.contactCard}>
          <div className={s.contactHeader}>
            <ContactAvatar displayName={knownName(selected)} large />
            <div className={s.contactHeading}><h3>{displayName(selected)}</h3>{knownName(selected) && selected.peer && <p>{selected.peer}</p>}</div>
            <span className={s.voiceLabel}><Phone size={16} strokeWidth={1.7} aria-hidden="true" /> Voice calls</span>
          </div>
          <div className={s.contactHistory}>
            {[...detailGroups].map(([day, records]) => <section key={day} className={s.dateGroup} aria-label={day}>
              <h4>{day}</h4>
              <ul>{records.map(call => {
                const missed = call.state === 'missed';
                const active = !terminalStates.has(call.state) && activeCalls.some(item => item.id === call.id);
                return <li key={call.id} className={`${s.detailRecord} ${selected.id === call.id ? s.detailRecordSelected : ''}`}>
                  <CallDirection call={call} className={missed ? s.missed : s.directionIcon} />
                  <div className={s.recordBody}><span className={missed ? s.missed : undefined}>{missed ? 'Missed voice call' : `${directionLabel(call)} voice call`}</span><span className={s.recordTime}>{timeLabel(call)} · {callStatus(call)}</span></div>
                  <span className={s.duration}>{active ? callStatus(call) : durationLabel(call)}</span>
                </li>;
              })}</ul>
            </section>)}
          </div>
        </article> : <div className={s.detailEmpty}>
          <span className={s.emptyIcon}><Phone size={37} strokeWidth={1.4} aria-hidden="true" /></span>
          <h3>Your call history</h3><p>Select a call to see its details.</p>
        </div>}
        {children && <div className={s.controlsSlot}>{children}</div>}
      </div>
    </section>
  </div>;
}
