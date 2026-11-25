'use client';

import {useEffect, useId, useRef, useState} from 'react';
import { Circle, CircleCheck, CircleDot } from 'lucide-react';
import type {CustomerResultPreview} from '@/lib/medical/result-preview';
import {PortalError, pick} from './portal-api';
import { useMedicalText } from '@/components/medical-ui/MedicalPreferences';
import styles from './customer.module.css';

const stages = [
  {id: 'application_completed', label: ['Application completed', 'আবেদন সম্পন্ন']},
  {id: 'processing', label: ['Medical processing', 'মেডিকেল প্রক্রিয়াধীন']},
  {id: 'awaiting_result', label: ['Awaiting result', 'ফলাফলের অপেক্ষায়']},
  {id: 'result_published', label: ['Result published', 'ফলাফল প্রকাশিত']},
] as const;
type Stage = (typeof stages)[number]['id'];

function StageList({ stage, label }: {stage: Stage; label: string}) {
  const t = useMedicalText();
  const active = stages.findIndex(item => item.id === stage);
  return <ol className={styles.medicalProgress} aria-label={label} role="list">
    {stages.map((item, index) =>
      <li key={item.id} aria-current={item.id === stage ? 'step' : undefined} data-done={index < active || undefined}>
        <span className={styles.stageMark}>{index < active ? <CircleCheck aria-hidden="true" size={19}/> :
          index === active ? <CircleDot aria-hidden="true" size={19}/> : <Circle aria-hidden="true" size={19}/>}</span>
        <span>{pick(t, item.label)}</span>
      </li>)}
  </ol>;
}

function SampleResult({orderId, readResult}: {orderId: string; readResult: (id: string) => Promise<CustomerResultPreview>}) {
  const t = useMedicalText();
  const [result, setResult] = useState<CustomerResultPreview | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const generation = useRef({value: 0});
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (result) heading.current?.focus();
  }, [result]);
  useEffect(() => {
    const lifecycle = generation.current;
    function conceal() {
      if (!document.hidden) return;
      lifecycle.value++;
      setResult(null);
      setBusy(false);
      setError('');
    }
    document.addEventListener('visibilitychange', conceal);
    return () => {
      lifecycle.value++;
      document.removeEventListener('visibilitychange', conceal);
    };
  }, []);

  async function open() {
    const attempt = ++generation.current.value;
    setBusy(true);
    setError('');
    try {
      const sample = await readResult(orderId);
      if (sample?.kind !== 'synthetic' || sample.orderId !== orderId) throw new PortalError(503, 'invalid_result');
      if (generation.current.value === attempt) setResult(sample);
    } catch (cause) {
      if (generation.current.value === attempt) {
        setError(cause instanceof PortalError && cause.status === 401 ?
          t('An active customer session is needed to view the sample result.', 'নমুনা ফলাফল দেখতে সক্রিয় গ্রাহক সেশন প্রয়োজন।') : t('The sample result for this order could not be opened.', 'এই অর্ডারের নমুনা ফলাফল খোলা যায়নি।'));
      }
    } finally {
      if (generation.current.value === attempt) setBusy(false);
    }
  }

  if (!result) return <>
    <button className={styles.secondary} type="button" onClick={open} disabled={busy}>
      {busy ? t('Loading sample result…', 'নমুনা ফলাফল আনা হচ্ছে…') : t('View sample result', 'নমুনা ফলাফল দেখুন')}
    </button>
    {error && <p role="alert" className={styles.error}>{error}</p>}
  </>;
  return <section className={styles.notice} aria-label={t('Sample result', 'নমুনা ফলাফল')}>
    <h3 ref={heading} tabIndex={-1}>{t('Sample result', 'নমুনা ফলাফল')}</h3>
    <p>{t('Order number', 'অর্ডার নম্বর')} <bdi className={styles.reference}>{result.orderId}</bdi></p>
    <p>{t('This is an artificial sample. It contains no medical decision or report.', 'এটি কৃত্রিম নমুনা। এতে কোনো চিকিৎসাগত সিদ্ধান্ত বা রিপোর্ট নেই।')}</p>
    <button className={styles.textButton} type="button" onClick={() => setResult(null)}>{t('Close result', 'ফলাফল বন্ধ করুন')}</button>
  </section>;
}

function ProgressSample({orderId, readResult}: {orderId: string; readResult: (id: string) => Promise<CustomerResultPreview>}) {
  const t = useMedicalText();
  const [stage, setStage] = useState<Stage>('application_completed');
  return <>
    <p>{t('Artificial sample · changing the step does not change the status of your order.', 'কৃত্রিম নমুনা · ধাপ বদলালে আপনার অর্ডারের অবস্থা বদলায় না।')}</p>
    <label className={styles.field}>{t('Sample step', 'নমুনার ধাপ')}
      <select value={stage} onChange={event => {
        const next = stages.find(item => item.id === event.target.value);
        if (next) setStage(next.id);
      }}>
        {stages.map(item => <option key={item.id} value={item.id}>{pick(t, item.label)}</option>)}
      </select>
    </label>
    <StageList stage={stage} label={t('Sample medical progress', 'নমুনা মেডিকেল অগ্রগতি')}/>
    {stage === 'result_published' && <SampleResult {...{orderId, readResult}}/>}
  </>;
}

export default function MedicalProgress({orderId, readResult}: {
  orderId: string; readResult: (id: string) => Promise<CustomerResultPreview>;
}) {
  const t = useMedicalText();
  const [sample, setSample] = useState(false);
  const panel = useId();
  return <section className={styles.subsection}>
    <h2>{t('Medical progress', 'মেডিকেল অগ্রগতি')}</h2>
    {/* A persisted order supports only the application stage until the clinical workflow exists. */}
    <StageList stage="application_completed" label={t('Medical progress of the order', 'অর্ডারের মেডিকেল অগ্রগতি')}/>
    <button className={styles.textButton} type="button" aria-expanded={sample} aria-controls={panel}
      onClick={() => setSample(value => !value)}>{sample ? t('Hide sample', 'নমুনা আড়াল করুন') : t('View the four-step sample', 'চার ধাপের নমুনা দেখুন')}</button>
    <div id={panel} hidden={!sample}>
      {sample && <ProgressSample {...{orderId, readResult}}/>}
    </div>
  </section>;
}
