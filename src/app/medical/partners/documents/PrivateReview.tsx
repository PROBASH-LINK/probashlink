'use client';

import Image from 'next/image';
import {useEffect,useRef,useState} from 'react';
import {documentReviewReasons,type DocumentDecision,type DocumentSlot,type DocumentTaskView} from '@/lib/medical/document-types';
import {documentLabels} from '../../document-labels';
import {bnNumber,PartnerApiError} from '../partner-api';
import {documentAction,documentError,reasonText,slotLabels} from './document-ui';
import styles from '../partners.module.css';

const decisions: Record<DocumentDecision,string> = {verify:'যাচাই গ্রহণ',reject:'প্রত্যাখ্যান',replace:'সংশোধন চাওয়া',escalate:'বিশেষ পর্যালোচনায় পাঠানো'};
const findings: Record<string,string> = {
  active_pdf_content:'PDF-এ সক্রিয় বিষয়বস্তুর সংকেত পাওয়া গেছে',passport_page_requires_review:'প্রয়োজনীয় পরিচিতি পাতা খুলে মিলিয়ে দেখুন',
  small_dimensions:'ছবির মাপ স্থানীয় সীমার নিচে',lighting_check:'আলো পরীক্ষা করুন',clarity_check:'ছবির স্পষ্টতা পরীক্ষা করুন',
};
const visualChecks = {
  passport_scan:'নমুনা পরিচিতি পাতাটি সম্পূর্ণ দেখা যায় ও লেখা পড়া যায় কি না দেখুন।',
  passport_size_photo:'নমুনা ছবিতে পুরো মুখ, আলো, ফোকাস ও ফ্রেম দেখুন।',
  guided_camera_photo:'মুখ, দুই তালু, দশটি আঙুল ও শরীরের ওপরের অংশ একই ফ্রেমে স্পষ্ট কি না দেখুন।',
};
type Props={role:'partner'|'manager';offerId:string;slot:DocumentSlot;onChange?:(task:DocumentTaskView)=>void};
export default function PrivateReview({role,offerId,slot,onChange}:Props) {
  const [preview,setPreview] = useState<{url:string;mime:string}|null>(null);
  const [read,setRead] = useState(false);
  const [decision,setDecision] = useState<DocumentDecision|null>(null);
  const [reason,setReason] = useState('');
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [acknowledged,setAcknowledged] = useState(false);
  const url = useRef('');
  const epoch = useRef(0);
  const writing = useRef(false);
  const retry = useRef<{payload:string;key:string}|null>(null);
  const signed = useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
  function close() {
    epoch.current++;
    if (url.current) URL.revokeObjectURL(url.current);
    url.current = '';clearTimeout(signed.current);setPreview(null);setBusy(false);
  }
  useEffect(() => {
    const hide = () => {if (document.hidden) {close();setRead(false);setAcknowledged(false);}};
    document.addEventListener('visibilitychange',hide);
    function invalidate() {epoch.current++;}
    return () => {invalidate();if (url.current) URL.revokeObjectURL(url.current);clearTimeout(signed.current);document.removeEventListener('visibilitychange',hide);};
  },[]);
  const readable = slot.revision > 0 && ['verification_pending','verified','rejected','replacement_required'].includes(slot.status);
  async function open() {
    if (busy) return;
    close();const version = epoch.current;
    setBusy(true);setError('');
    try {
      const ticket = await documentAction<{token:string;expiresAt:string}>({action:'access',role,offerId,kind:slot.kind,revision:slot.revision,
        purpose:role === 'manager' ? 'document_review' : 'own_submission',idempotencyKey:crypto.randomUUID()});
      if (version !== epoch.current) return;
      const response = await fetch('/api/medical/documents',{method:'POST',credentials:'same-origin',cache:'no-store',
        headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'read',role,token:ticket.token})});
      if (!response.ok) throw new PartnerApiError(response.status,'read_denied');
      const blob = await response.blob();
      if (version !== epoch.current) return;
      if (!['image/png','image/jpeg','image/webp','application/pdf'].includes(blob.type) || !blob.size) throw new Error('Unsupported preview');
      if (Date.parse(ticket.expiresAt) <= Date.now()) throw new PartnerApiError(403,'expired');
      url.current = URL.createObjectURL(blob);
      setPreview({url:url.current,mime:blob.type});setRead(false);
      signed.current = setTimeout(close,Math.max(0,Date.parse(ticket.expiresAt)-Date.now()));
    } catch (e) {if (version === epoch.current) setError(documentError(e));}
    finally {if (version === epoch.current) setBusy(false);}
  }
  async function review() {
    if (!decision || !reason || !onChange || writing.current || (decision === 'verify' && (!read || !acknowledged))) return;
    const body = {action:'review',offerId,kind:slot.kind,revision:slot.revision,decision,reason};
    const payload = JSON.stringify(body);
    if (retry.current?.payload !== payload) retry.current = {payload,key:crypto.randomUUID()};
    const version = epoch.current;
    writing.current = true;setBusy(true);setError('');
    try {
      const response = await documentAction<{task:DocumentTaskView}>({...body,idempotencyKey:retry.current.key});
      if (version !== epoch.current) return;
      retry.current = null;close();onChange(response.task);setDecision(null);setReason('');setAcknowledged(false);
    } catch(e) {if (version === epoch.current) setError(documentError(e));}
    finally {writing.current = false;if (version === epoch.current) setBusy(false);}
  }
  const options = (Object.keys(decisions) as DocumentDecision[]).filter(action => {
    switch (action) {
      case 'verify': return slot.status === 'verification_pending';
      case 'replace': return ['verified','verification_pending','rejected','quarantined'].includes(slot.status);
      case 'reject': return ['verified','verification_pending','quarantined','replacement_required'].includes(slot.status);
      case 'escalate': return ['verified','verification_pending','quarantined','replacement_required','rejected'].includes(slot.status);
    }
  });
  const reviewable = role === 'manager' && slot.revision > 0 && options.length > 0;
  if (!readable && !reviewable) return null;
  return <div>
    {readable && (preview ? <><button type="button" className={styles.link} disabled={busy} onClick={close}>ব্যক্তিগত প্রিভিউ বন্ধ করুন</button>
      {preview.mime === 'application/pdf' ? <p><a className={styles.secondary} href={preview.url} download="medical-sample-review.pdf" onClick={() => setRead(true)}>নমুনা PDF নামিয়ে দেখুন</a></p> :
        <Image onLoad={() => setRead(true)} src={preview.url} alt={documentLabels[slot.kind].bn + ' — বর্তমান নমুনা সংস্করণ'} unoptimized width={640} height={480} className={styles.capturePreview}/>}</> :
      <button type="button" className={styles.link} disabled={busy} onClick={open}>বর্তমান নথি দেখুন</button>)}
    {role === 'manager' && <><p>সংস্করণ {bnNumber(slot.revision)} · {slotLabels[slot.status]}</p>
      {slot.checks && <details className={styles.details}><summary>কারিগরি পরীক্ষার ফল</summary>
        <dl className={styles.facts}>
          {slot.checks.width && slot.checks.height && <div><dt>ছবির মাপ</dt><dd>{bnNumber(slot.checks.width)} × {bnNumber(slot.checks.height)} পিক্সেল</dd></div>}
          {slot.checks.pages && <div><dt>PDF-এর পৃষ্ঠা</dt><dd>{bnNumber(slot.checks.pages)}</dd></div>}
          <div><dt>নিরাপত্তা পরীক্ষা</dt><dd>স্থানীয় ফাইলের নিয়ম প্রয়োগ করা হয়েছে</dd></div>
        </dl>
        {slot.checks.qualityFlags.length > 0 && <ul>{slot.checks.qualityFlags.map(flag=><li key={flag}>{findings[flag]??'অতিরিক্ত কারিগরি পর্যালোচনা প্রয়োজন'}</li>)}</ul>}
        <p>{visualChecks[slot.kind]}</p>
      </details>}
      {slot.evidenceRef && <p>যাচাই প্রমাণের রেফারেন্স <bdi>{slot.evidenceRef}</bdi></p>}</>}
    {reviewable && <fieldset disabled={busy} className={styles.group}><legend>এই সংস্করণের সিদ্ধান্ত</legend>
      <label>পদক্ষেপ<select value={decision ?? ''} onChange={e => {setDecision((e.target.value || null) as DocumentDecision|null);setReason('');setAcknowledged(false);}}>
        <option value="">পদক্ষেপ বাছুন</option>{options.map(d => <option key={d} value={d}>{decisions[d]}</option>)}</select></label>
      {decision && <label>নথিভুক্ত কারণ<select value={reason} onChange={e => setReason(e.target.value)}><option value="">কারণ বাছুন</option>
        {documentReviewReasons[decision].map(r => <option key={r} value={r}>{reasonText(r)}</option>)}</select></label>}
      {decision === 'verify' && <label className={styles.check}><input type="checkbox" checked={acknowledged} disabled={!read}
        onChange={e => setAcknowledged(e.target.checked)}/>বর্তমান নমুনা নথিটি খুলে প্রয়োজনীয় বিষয়গুলো মিলিয়েছি।</label>}
      <button className={styles.primary} disabled={!decision || !reason || decision==='verify'&&(!read||!acknowledged)} onClick={review}>সিদ্ধান্ত সংরক্ষণ করুন</button>
    </fieldset>}
    {error && <p className={styles.error} role="alert">{error}</p>}
  </div>;
}
