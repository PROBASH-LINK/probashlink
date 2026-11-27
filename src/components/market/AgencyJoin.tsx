'use client';

import Link from 'next/link';
import { useRef, useState, type FormEvent } from 'react';
import { ArrowLeft, Building2, Check, ChevronDown, ChevronRight, CircleAlert, ClipboardCheck, FileCheck2, House, Info, Search } from 'lucide-react';
import { applicationStatuses, blankOrganisation, organisationIssue, type PartnerReceipt } from '@/lib/marketplace/agency-application';
import { applicationIdentityIssue, hasApplicationReferenceValue } from '@/lib/marketplace/agency-application-checks.mjs';
import AgencyApplicationTracker from './AgencyApplicationTracker';
import { countries, works } from './catalog';
import { Flag } from './MarketIcons';
import { useMarket, useMarketReady } from './navigation';
import s from './agency.module.css';

const fields = [
  { key: 'name', bn: 'প্রতিষ্ঠানের নাম', en: 'Organisation name', hintBn: 'প্রতিষ্ঠানের পূর্ণ নাম লিখুন', hintEn: 'Full organisation name', required: true },
  { key: 'type', bn: 'প্রতিষ্ঠানের ধরন', en: 'Organisation type', hintBn: 'ধরন নির্বাচন করুন', hintEn: 'Choose a type', required: true },
  { key: 'licence', bn: 'লাইসেন্স / নিবন্ধন নম্বর', en: 'Licence / registration number', hintBn: 'প্রযোজ্য হলে লিখুন', hintEn: 'If applicable', required: false },
  { key: 'person', bn: 'দায়িত্বপ্রাপ্ত ব্যক্তির নাম', en: 'Contact person', hintBn: 'যোগাযোগের দায়িত্বে থাকা ব্যক্তির নাম', hintEn: 'Name of the designated contact', required: true },
  { key: 'phone', bn: 'অফিসের মোবাইল', en: 'Office phone', hintBn: 'দেশের কোডসহ নম্বর', hintEn: 'Number with country code', required: true },
  { key: 'email', bn: 'ইমেইল', en: 'Email', hintBn: 'অফিসের ইমেইল ঠিকানা', hintEn: 'Office email address', required: true },
  { key: 'address', bn: 'অফিসের ঠিকানা', en: 'Office address', hintBn: 'এলাকা, শহর ও দেশ', hintEn: 'Area, city and country', required: true },
] as const;
const submissionStorageKey = 'probashlink:public-market:partner-submission-key';
const storeLocation = '~/Library/Application Support/ProbashLink/public-marketplace-demo/partner-applications.sqlite';

export default function AgencyJoin({ trackingEnabled }: { trackingEnabled: boolean }) {
  const interactive = useMarketReady();
  const { lang, t, href } = useMarket();
  const [step, setStep] = useState(0);
  const [details, setDetails] = useState(blankOrganisation);
  const [selectedCountries, setCountries] = useState<string[]>([]);
  const [selectedWorks, setWorks] = useState<string[]>([]);
  const [notes, setNotes] = useState('');
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState('');
  const [receipt, setReceipt] = useState<PartnerReceipt | null>(null);
  const [trackingCode, setTrackingCode] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const keyRef = useRef('');
  const busy = useRef(false);
  const head = useRef<HTMLHeadingElement>(null);
  const stages = [t('প্রতিষ্ঠানের তথ্য', 'Organisation'), t('সেবার তথ্য', 'Services'), t('পর্যালোচনা', 'Review')];
  const orgType = details.type === 'travel' ? t('ট্রাভেল', 'Travel') : t('রিক্রুটিং', 'Recruiting');
  const showStep = (next: number) => {
    setError('');
    setSaveError('');
    setStep(next);
    requestAnimationFrame(() => head.current?.focus());
  };
  const toggle = (ids: string[], id: string) => ids.includes(id) ? ids.filter(value => value !== id) : [...ids, id];

  function submissionKey() {
    if (keyRef.current) return keyRef.current;
    let previous = '';
    try { previous = sessionStorage.getItem(submissionStorageKey) || ''; } catch {}
    keyRef.current = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(previous) ? previous : crypto.randomUUID();
    try { sessionStorage.setItem(submissionStorageKey, keyRef.current); } catch {}
    return keyRef.current;
  }
  function forgetKey() {
    try {
      if (sessionStorage.getItem(submissionStorageKey) === keyRef.current) sessionStorage.removeItem(submissionStorageKey);
    } catch {}
    keyRef.current = '';
  }
  function startNew() {
    forgetKey();
    setReceipt(null);
    setTrackingCode('');
    setDetails(blankOrganisation);
    setCountries([]);
    setWorks([]);
    setNotes('');
    setConsent(false);
    showStep(0);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    let invalid = '';
    if (step === 0) {
      invalid = organisationIssue(details, consent) || applicationIdentityIssue(details) || '';
    } else if (step === 1) {
      invalid = !selectedCountries.length ? 'countries' : !selectedWorks.length ? 'works' : '';
    }
    if (invalid) {
      setError(invalid);
      const first = event.currentTarget.querySelector<HTMLElement>('[name="' + invalid + '"]');
      first?.focus();
      return;
    }
    if (step < 2) { showStep(step + 1); return; }
    if (busy.current || receipt) return;
    busy.current = true;
    setSaving(true);
    setSaveError('');
    try {
      const key = submissionKey();
      const response = await fetch('/api/marketplace/agency-applications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': key },
        body: JSON.stringify({ details, countries: selectedCountries, works: selectedWorks, notes, consent }),
        cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(20_000),
      });
      if (!response.ok) {
        const duplicate = response.status === 409 && (await response.json())?.error === 'DUPLICATE_APPLICATION';
        const problem = duplicate ? 'duplicate' : response.status === 403 ? 'unavailable' : response.status === 409 ? 'conflict' :
          response.status === 422 || response.status === 400 ? 'invalid' : 'retry';
        setSaveError(problem);
        return;
      }
      const saved: PartnerReceipt | undefined = (await response.json()).receipt;
      if (saved?.mode !== 'local-demo' || !applicationStatuses.includes(saved.status) ||
          !/^PL-AG-[A-F0-9]{16}$/.test(saved.reference) || !Number.isFinite(Date.parse(saved.receivedAt))) {
        setSaveError('retry');
        return;
      }
      setReceipt(saved);
      setTrackingCode(key);
      forgetKey();
      requestAnimationFrame(() => head.current?.focus());
    } catch {
      setSaveError('retry');
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }
  const fieldError = (key: string) => {
    if (error !== key) return null;
    let message = t('এই ঘরটি পূরণ করুন।', 'Complete this field.');
    if (key === 'email') message = t('সঠিক ইমেইল ঠিকানা লিখুন।', 'Enter a valid email address.');
    if (key === 'phone') message = t('৭ থেকে ১৫ অঙ্কের ফোন নম্বর লিখুন।', 'Enter a phone number with 7 to 15 digits.');
    if (key === 'consent') message = t('এগিয়ে যেতে সম্মতি প্রয়োজন।', 'Consent is required to continue.');
    if (key === 'countries' || key === 'works') message = t('অন্তত একটি বেছে নিন।', 'Select at least one.');
    return <p className="pl-error" role="alert" id={'join-' + key + '-error'}><CircleAlert size={16} aria-hidden="true" className={s.errorIcon} />{message}</p>;
  };
  const selectedNames = (items: typeof works, selected: string[]) => items.filter(item => selected.includes(item.id)).map(item => item[lang]).join(', ');
  const required = <span aria-hidden="true"> *</span>;

  const storageNote = <details className={s.storage}>
    <summary>{t('সংরক্ষণের স্থান ও মেয়াদ', 'Storage location and retention')}<ChevronDown aria-hidden="true" /></summary>
    <p><code>{storeLocation}</code></p>
    <p>{t('স্থানীয় ফাইলটি সরানো পর্যন্ত আবেদন থাকবে।', 'Applications remain until the local file is removed.')}</p>
  </details>;

  const benefits = [
    { icon: Search, title: t('খুঁজে পাওয়া সহজ', 'Easier to find'), text: t('দেশ ও কাজ অনুযায়ী মানুষ আপনার প্রোফাইল খুঁজে পাবে।', 'People can find your profile by destination and type of work.') },
    { icon: Building2, title: t('নিজস্ব পরিচয়', 'Your agency profile'), text: t('প্রতিষ্ঠানের পরিচয়, দেশ ও সেবা এক জায়গায়।', 'Present your organisation, destinations and services together.') },
    { icon: ClipboardCheck, title: t('প্রোফাইল পর্যালোচনা', 'Profile review'), text: t('প্রকাশের আগে প্রতিষ্ঠান ও সেবার তথ্য পর্যালোচনা করা হয়।', 'Organisation and service details are reviewed before publication.') },
  ];

  return <>
    <section className="pl-pagehead" data-variant="info">
      <div className={'mk-wrap pl-pagehead__inner ' + s.head}>
        <nav className="pl-crumbs" aria-label={t('পৃষ্ঠার অবস্থান', 'Breadcrumb')}>
          <Link href={href('/')}><House aria-hidden="true" />{t('হোম', 'Home')}</Link>
          <ChevronRight aria-hidden="true" />
          <span aria-current="page">{t('এজেন্সি হিসেবে যুক্ত হোন', 'Join as an agency')}</span>
        </nav>
        <h1>{t('এজেন্সি হিসেবে যুক্ত হোন', 'Join as an agency')}</h1>
        <p className="pl-lead">{t('আপনার সেবা, আরও মানুষের কাছে।', 'Your services, within reach.')}</p>
      </div>
    </section>
    <div className={'mk-wrap pl-split ' + s.join}>
      <div className={s.joinMain}>
        <section className={'pl-card ' + s.wizard} aria-labelledby="join-title">
          <h2 className="pl-h2" id="join-title" ref={head} tabIndex={-1}>{receipt ? t('স্থানীয় আবেদন সংরক্ষিত', 'Local application saved') : t('আপনার এজেন্সি যুক্ত করুন', 'List your agency')}</h2>
          {receipt ? <div className={s.finish} role="status">
            <span className={s.finishIcon} aria-hidden="true"><FileCheck2 /></span>
            <dl className={'pl-dl ' + s.facts}>
              <div><dt>{t('আবেদনের রেফারেন্স', 'Application reference')}</dt><dd>{receipt.reference}</dd></div>
              <div><dt>{t('সংরক্ষণের সময়', 'Saved at')}</dt><dd>{new Intl.DateTimeFormat(lang, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(receipt.receivedAt))}</dd></div>
            </dl>
            <p>{t('নমুনা আবেদনটি এই কম্পিউটারের স্থানীয় সার্ভারে রয়েছে। এজেন্সি প্রকাশ করতে পৃথক অনুমোদন প্রয়োজন।', 'The sample application is on this computer’s local server. Publishing an agency requires separate approval.')}</p>
            {storageNote}
            <div className={s.actions}>
              <button type="button" className="pl-btn pl-btn--secondary" onClick={startNew}>{t('নতুন নমুনা আবেদন', 'Start a new sample application')}</button>
              <Link className="pl-link" href={href('/agencies')}>{t('এজেন্সি ডিরেক্টরিতে যান', 'Browse the directory')}</Link>
            </div>
          </div> : <>
            <p className={s.intro}>{t('শুধু নমুনা তথ্য দিন। আবেদনটি এই কম্পিউটারে পর্যালোচনার জন্য সংরক্ষিত হবে।', 'Use sample details only. Your application will be stored on this computer for review.')}</p>
            <ol className={s.stepper}>{stages.map((stage, n) => <li aria-current={step === n ? 'step' : undefined} key={n}>
              <span>{n < step ? <Check aria-hidden="true" /> : new Intl.NumberFormat(lang).format(n + 1)}</span><span>{stage}</span>
            </li>)}</ol>
            <form method="post" noValidate onSubmit={submit} aria-busy={saving}>
              <fieldset disabled={!interactive || saving} className={s.fields}>
                {step === 0 && <div className={s.formGrid}>
                  {fields.map(field => {
                    const key = field.key;
                    const attributes = {
                      id: 'join-' + key, name: key, required: field.required, value: details[key],
                      'aria-invalid': error === key || undefined, 'aria-describedby': error === key ? 'join-' + key + '-error' : undefined,
                    };
                    const set = (value: string) => {
                      setDetails(current => ({ ...current, [key]: value }));
                      if (error === key) setError('');
                    };
                    return <div className={key === 'email' || key === 'phone' ? s.half : s.full} key={key}>
                      <label className="pl-field" htmlFor={attributes.id}>
                        <span>{field[lang]}{field.required && required}</span>
                        {key === 'type' ? <span className="pl-select">
                          <select {...attributes} onChange={e => set(e.target.value)}>
                            <option value="">{t(field.hintBn, field.hintEn)}</option><option value="recruiting">{t('রিক্রুটিং', 'Recruiting')}</option><option value="travel">{t('ট্রাভেল', 'Travel')}</option>
                          </select>
                          <ChevronDown aria-hidden="true" />
                        </span> : key === 'address' ? <textarea className="pl-input" {...attributes} onChange={e => set(e.target.value)} maxLength={400} placeholder={t(field.hintBn, field.hintEn)} />
                          : <input className="pl-input" {...attributes} type={key === 'email' ? 'email' : key === 'phone' ? 'tel' : 'text'} maxLength={key === 'phone' ? 28 : 160} onChange={e => set(e.target.value)} placeholder={t(field.hintBn, field.hintEn)} />}
                      </label>
                      {fieldError(key)}
                    </div>;
                  })}
                  <div className={s.full}>
                    <label className={s.check}><input name="consent" type="checkbox" checked={consent} required onChange={e => { setConsent(e.target.checked); setError(''); }} /><span>{t('প্রদত্ত তথ্য সঠিক এবং যোগাযোগে সম্মত', 'I confirm the details and consent to contact')}{required}</span></label>
                    {fieldError('consent')}
                  </div>
                </div>}
                {step === 1 && <div className={s.serviceFields}>
                  {[
                    { key: 'countries', label: t('সেবার দেশ', 'Service destinations'), items: countries, values: selectedCountries, change: setCountries },
                    { key: 'works', label: t('সেবার ধরন', 'Service categories'), items: works, values: selectedWorks, change: setWorks },
                  ].map(group => <fieldset key={group.key} className={s.group}>
                    <legend>{group.label}{required}</legend>
                    <div className={s.options}>
                      {group.items.map(item => <label key={item.id} className={s.check}>
                        <input name={group.key} type="checkbox" checked={group.values.includes(item.id)} onChange={() => { group.change(toggle(group.values, item.id)); setError(''); }} />
                        {group.key === 'countries' && <Flag country={item.id} width={24} />}<span>{item[lang]}</span>
                      </label>)}
                    </div>
                    {fieldError(group.key)}
                  </fieldset>)}
                  <label className="pl-field"><span>{t('সেবা সম্পর্কে অতিরিক্ত তথ্য (ঐচ্ছিক)', 'Additional service details (optional)')}</span><textarea className="pl-input" name="notes" maxLength={700} value={notes} onChange={e => setNotes(e.target.value)} /></label>
                </div>}
                {step === 2 && <div className={s.review}>
                  <h3 className="pl-h3">{t('আপনার দেওয়া তথ্য', 'Your review summary')}</h3>
                  <dl className={'pl-dl ' + s.facts}>
                    {fields.map(field => <div key={field.key}><dt>{field[lang]}</dt><dd>{field.key === 'type' ? orgType : details[field.key] || t('দেওয়া হয়নি', 'Not provided')}</dd></div>)}
                    <div><dt>{t('দেশ', 'Destinations')}</dt><dd>{selectedNames(countries, selectedCountries)}</dd></div>
                    <div><dt>{t('সেবার ধরন', 'Service categories')}</dt><dd>{selectedNames(works, selectedWorks)}</dd></div>
                    {notes && <div><dt>{t('অতিরিক্ত তথ্য', 'Additional details')}</dt><dd>{notes}</dd></div>}
                    <div><dt>{t('যোগাযোগের সম্মতি', 'Consent to contact')}</dt><dd>{t('সম্মতি দেওয়া হয়েছে', 'Given')}</dd></div>
                  </dl>
                  <button type="button" className={'pl-link ' + s.textButton} onClick={() => showStep(0)}>{t('প্রতিষ্ঠানের তথ্য সম্পাদনা', 'Edit organisation details')}</button>
                  {!hasApplicationReferenceValue(details.licence) && <p>{t('আবেদন জমা দেওয়া যাবে। পর্যালোচনা সম্পূর্ণ করতে লাইসেন্স বা নিবন্ধন নম্বর লাগবে।',
                  'You can submit the application. A licence or registration number is required to complete review.')}</p>}
                </div>}
                {step === 2 && storageNote}
                {saveError && <div role="alert" className={s.saveError}>
                  <p className="pl-error"><CircleAlert size={16} aria-hidden="true" className={s.errorIcon} /><span>{saveError === 'unavailable' ? t('এই ঠিকানায় স্থানীয় সংরক্ষণ চালু নেই। ডেমোতে তথ্য সার্ভারে জমা হয়নি।', 'Local storage is unavailable at this address. Demo information was not submitted to the server.') :
                    saveError === 'duplicate' ? t('এই প্রতিষ্ঠানের একটি চলমান বা অনুমোদিত আবেদন আছে। আপনার রেফারেন্স ও কোড দিয়ে অবস্থা দেখুন।', 'This organisation already has a pending or approved application. Check it with your reference and tracking code.') :
                    saveError === 'conflict' ? t('এই জমার রেফারেন্সে ভিন্ন তথ্য আগেই সংরক্ষিত হয়েছে। আলাদা আবেদন করতে নতুন করে শুরু করুন।', 'Different details were already saved under this submission key. Start a new application for a separate request.') :
                    saveError === 'invalid' ? t('স্থানীয় সার্ভার তথ্য গ্রহণ করেনি। পেছনে গিয়ে তথ্য যাচাই করুন।', 'The local server could not validate the details. Go back and review them.') :
                    t('সংরক্ষণের নিশ্চয়তা পাওয়া যায়নি। আপনার তথ্য আছে। একই আবেদন আবার জমা দিন।', 'Saving could not be confirmed. Your details are still here. Retry this submission.')}</span></p>
                  {saveError === 'conflict' && <button type="button" className="pl-btn pl-btn--secondary" onClick={startNew}>{t('নতুন আবেদন শুরু করুন', 'Start a new application')}</button>}
                </div>}
                <div className={s.controls}>
                  {step > 0 && <button type="button" className="pl-btn pl-btn--secondary" onClick={() => showStep(step - 1)}><ArrowLeft aria-hidden="true" />{t('পেছনে', 'Back')}</button>}
                  <button className="pl-btn pl-btn--primary" type="submit">{saving ? t('সংরক্ষণ হচ্ছে…', 'Saving…') : step === 2 ? t('স্থানীয় আবেদন জমা দিন', 'Submit local application') : t('পরবর্তী ধাপ', 'Next step')}</button>
                </div>
                <p className="pl-note"><Info aria-hidden="true" />{t('এটি স্থানীয় ডেমো। এজেন্সি প্রকাশের আগে আবেদন পর্যালোচনা প্রয়োজন।', 'Local demo. Applications require review before publication.')}</p>
              </fieldset>
            </form>
          </>}
        </section>
        {trackingEnabled && <AgencyApplicationTracker key={receipt?.reference ?? 'lookup'} receipt={receipt ?? undefined} trackingCode={trackingCode} />}
      </div>
      <aside className={s.joinAside}>
        <section className={'pl-card ' + s.card} aria-labelledby="join-why">
          <h2 className="pl-h3" id="join-why">{t('কেন যুক্ত হবেন?', 'Why join?')}</h2>
          <ul className="pl-inforows">
            {benefits.map(item => <li className="pl-inforow" key={item.title}>
              <span aria-hidden="true"><item.icon size={20} /></span>
              <h3>{item.title}</h3>
              <p>{item.text}</p>
            </li>)}
          </ul>
        </section>
        <section className={s.joinHelp} aria-labelledby="join-help">
          <h2 className="pl-h3" id="join-help">{t('সহায়তা বা কোনো প্রশ্ন আছে?', 'Questions about joining?')}</h2>
          <p>{t('এজেন্সি হিসেবে যুক্ত হওয়ার প্রক্রিয়া জানতে সহায়তা দেখুন।', 'Find help with the agency partnership process.')}</p>
          <Link className="pl-link" href={href('/how-it-works', { tab: 'agency' })}>{t('এজেন্সির জন্য নির্দেশনা', 'Guidance for agencies')}</Link>
        </section>
      </aside>
    </div>
  </>;
}
