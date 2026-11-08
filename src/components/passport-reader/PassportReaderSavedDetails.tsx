'use client';

import {useEffect, useState} from 'react';
import {BookOpen, ChevronDown, ExternalLink, ImageIcon, Loader2, RefreshCw} from 'lucide-react';
import type {CompanyId} from '@/lib/companies/catalog';
import css from './passport-reader-saved-details.module.css';
import SavedMedicalPaymentLink from '@/components/medical-payments/SavedMedicalPaymentLink';

type Field = 'passportNo' | 'firstName' | 'lastName' | 'dob' | 'pob' | 'sex' | 'nationality' | 'doi' | 'doe' | 'personalNo' | 'type' | 'countryCode' | 'father' | 'emergencyPhone';
type Document = {id: string; kind: 'passport' | 'photo'; mimeType: string; url: string};
type RecordData = {details: Record<Field, string> | null; documents: Document[]};
type Snapshot = {key: string; value?: RecordData; error?: boolean};
type Props = {company: CompanyId; passportId: string | number; language?: 'bn' | 'en'; role?: string};
const fields: [Field, string, string][] = [
  ['passportNo', 'পাসপোর্ট নম্বর', 'Passport No'], ['firstName', 'প্রথম নাম', 'First Name'], ['lastName', 'শেষ / পারিবারিক নাম', 'Last / Family Name'],
  ['dob', 'জন্মতারিখ', 'Date of Birth'], ['pob', 'জন্মস্থান', 'Place of Birth'], ['sex', 'লিঙ্গ', 'Sex / Gender'],
  ['nationality', 'জাতীয়তা', 'Nationality'], ['doi', 'পাসপোর্ট ইস্যুর তারিখ', 'Date of Issue'], ['doe', 'পাসপোর্টের মেয়াদ', 'Date of Expiry'],
  ['personalNo', 'ব্যক্তিগত / এনআইডি নম্বর', 'Personal / NID No'], ['type', 'পাসপোর্টের ধরন', 'Passport Type'], ['countryCode', 'দেশের কোড / ইস্যুকারী দেশ', 'Country Code / Issuing Country'],
  ['father', 'পিতার নাম', 'Father’s Name'], ['emergencyPhone', 'জরুরি যোগাযোগ নম্বর', 'Emergency Phone'],
];
const languageKeys = ['probashlink-master-language', 'probashlink-operations-language', 'probashlink-company-admin-language'];
function savedLanguage(role?: string):'bn'|'en' {
  try {
    const path = window.location.pathname;
    const key = role === 'Operations' ? languageKeys[1] : path.startsWith('/management/companies/') ? languageKeys[2] : languageKeys[0];
    return localStorage.getItem(key) === 'en' ? 'en' : 'bn';
  } catch {return 'bn';}
}
function documentPath(value: unknown, company: CompanyId): string | null {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value, 'https://probashlink.com');
    if (url.protocol !== 'https:' || url.hostname !== 'probashlink.com' || !/^\/api\/passport-reader\/document\/[a-f0-9-]{36}\.(?:pdf|jpg|png|webp)$/.test(url.pathname) || url.searchParams.get('company') !== company) return null;
    return `${url.pathname}?company=${company}`;
  } catch {return null;}
}
function parseRecord(value: unknown, company: CompanyId, passportId: string | number): RecordData {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('INVALID_RESPONSE');
  const row = value as Record<string, unknown>;
  if (row.company !== company || String(row.id) !== String(passportId)) throw Error('INVALID_RESPONSE');
  if (row.details === null) return {details: null, documents: []};
  if (!row.details || typeof row.details !== 'object' || Array.isArray(row.details)) throw Error('INVALID_RESPONSE');
  const details = row.details as Record<string, unknown>;
  if (fields.some(([key]) => typeof details[key] !== 'string' || (details[key] as string).length > 200)) throw Error('INVALID_RESPONSE');
  const documents: Document[] = [];
  if (Array.isArray(row.documents)) {
    for (const candidate of row.documents) {
      if (!candidate || typeof candidate !== 'object') continue;
      const url = documentPath(candidate.url, company);
      if (!url || !['passport', 'photo'].includes(candidate.kind) || typeof candidate.id !== 'string' || typeof candidate.mimeType !== 'string' || !['image/jpeg', 'image/png', 'image/webp', 'application/pdf'].includes(candidate.mimeType) || candidate.kind === 'photo' && candidate.mimeType === 'application/pdf') continue;
      documents.push({id: candidate.id, kind: candidate.kind, mimeType: candidate.mimeType, url});
    }
  }
  return {details: details as Record<Field, string>, documents};
}
function showValue(key: Field, value: string, bn: boolean) {
  if (['dob', 'doi', 'doe'].includes(key) && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const date = new Date(`${value}T00:00:00Z`);
    if (Number.isFinite(date.getTime())) return date.toLocaleDateString(bn ? 'bn-BD' : 'en-GB', {day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC'});
  }
  if (bn && ['sex', 'type', 'countryCode', 'nationality'].includes(key)) {
    const translated: Record<string, string> = {Male: 'পুরুষ', Female: 'নারী', Unspecified: 'অনির্দিষ্ট', Normal: 'সাধারণ', Bangladesh: 'বাংলাদেশ', Bangladeshi: 'বাংলাদেশি', BANGLADESHI: 'বাংলাদেশি'};
    return translated[value] ?? value;
  }
  return value || '—';
}

/** Read-only identity review. Existing passport scan editing keeps its separate permissions. */
export default function PassportReaderSavedDetails({company, passportId, language: preferredLanguage, role}: Props) {
  const [language, setLanguage] = useState<'bn' | 'en'>('bn');
  const [openedKey, setOpenedKey] = useState<string | null>(null), [snapshot, setSnapshot] = useState<Snapshot | null>(null), [revision, setRevision] = useState(0);
  const [failedPhoto, setFailedPhoto] = useState<string | null>(null);
  const key = `${company}:${passportId}`, open = openedKey === key;
  const state = snapshot?.key === key ? snapshot : null;
  const loading = open && !state;
  const bn = (preferredLanguage ?? language) === 'bn', t = (b: string, e: string) => bn ? b : e;
  useEffect(() => {
    const sync = () => setLanguage(savedLanguage(role)); sync();
    const events = [...languageKeys, 'probashlink-operations-language-changed', 'probashlink-company-admin-language-changed', 'storage'];
    events.forEach(event => window.addEventListener(event, sync));
    return () => events.forEach(event => window.removeEventListener(event, sync));
  }, [role]);
  useEffect(() => {
    setOpenedKey(null); setSnapshot(null); setFailedPhoto(null);
  }, [company, passportId]);
  useEffect(() => {
    if (!open) return;
    const abort = new AbortController(); setSnapshot(null);
    fetch(`/api/passport-reader/record?${new URLSearchParams({company, id: String(passportId)})}`, {cache: 'no-store', credentials: 'same-origin', signal: abort.signal})
      .then(async response => {if (!response.ok) throw Error('READ_FAILED'); return parseRecord(await response.json(), company, passportId);})
      .then(value => {if (!abort.signal.aborted) setSnapshot({key, value});})
      .catch(() => {if (!abort.signal.aborted) setSnapshot({key, error: true});});
    return () => abort.abort();
  }, [company, passportId, key, open, revision]);
  const photo = state?.value?.documents.find(file => file.kind === 'photo');
  const passport = state?.value?.documents.find(file => file.kind === 'passport');
  return <details className={css.root} open={open} onToggle={event => {const next = event.currentTarget.open; if (next !== open) setSnapshot(null); setOpenedKey(next ? key : null);}}>
    <summary><span><BookOpen size={14}/>{t('সংরক্ষিত পাসপোর্টের তথ্য', 'Saved passport details')}</span><ChevronDown size={14}/></summary>
    {open && <div className={css.body}>
      {loading && <p className={css.note} role="status"><Loader2 className={css.spinner} size={14}/>{t('তথ্য আসছে…', 'Loading details…')}</p>}
      {state?.error && <div className={css.error} role="alert"><span>{t('তথ্য পাওয়া যায়নি।', 'Details could not be loaded.')}</span><button type="button" onClick={() => setRevision(value => value + 1)}><RefreshCw size={12}/>{t('আবার চেষ্টা', 'Retry')}</button></div>}
      {state?.value?.details === null && <p className={css.note}>{t('এই পুরোনো রেকর্ডে অতিরিক্ত তথ্য নেই।', 'No additional details are saved for this older record.')}</p>}
      {state?.value?.details && <>
        <div className={css.documents}>
          {photo && <a className={css.photo} href={photo.url} target="_blank" rel="noopener noreferrer" aria-label={t('যাত্রীর ছবি খুলুন', 'Open passenger photo')}>{failedPhoto === photo.id ? <ImageIcon size={24}/> : <img src={photo.url} alt={t('যাত্রীর ছবি', 'Passenger photo')} loading="lazy" decoding="async" onError={() => setFailedPhoto(photo.id)}/>}<span>{t('যাত্রীর ছবি', 'Passenger photo')}<ExternalLink size={11}/></span></a>}
          {passport && <a className={css.copy} href={passport.url} target="_blank" rel="noopener noreferrer"><BookOpen size={15}/>{t('পাসপোর্ট কপি', 'Passport copy')}<ExternalLink size={12}/></a>}
          <SavedMedicalPaymentLink key={`${company}:${passportId}`} company={company} passportId={passportId} language={bn ? 'bn' : 'en'}/>
        </div>
        <dl className={css.grid}>{fields.map(([field, bengali, english]) => <div key={field}><dt>{bn ? bengali : english}</dt><dd>{showValue(field, state.value!.details![field], bn)}</dd></div>)}</dl>
      </>}
    </div>}
  </details>;
}
