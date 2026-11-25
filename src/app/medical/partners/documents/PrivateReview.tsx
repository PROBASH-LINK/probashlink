'use client';

import Image from 'next/image';
import {useEffect,useRef,useState,type ReactNode} from 'react';
import {FileScan, ShieldCheck, Check, X, RotateCcw, Flag, Clock3, EyeOff, LockKeyhole, ZoomIn, ZoomOut} from 'lucide-react';
import workspace from '../../document-workspace.module.css';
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
type Props={role:'partner'|'manager';offerId:string;slot:DocumentSlot;split?:boolean;selector?:ReactNode;orderId?:string;lang?:'bn'|'en';onChange?:(task:DocumentTaskView)=>void};
export default function PrivateReview({role,offerId,slot,onChange,split=false,selector,orderId,lang='bn'}:Props) {
  const [preview,setPreview] = useState<{url:string;mime:string}|null>(null);
  const [zoom,setZoom] = useState(1);
  const tr = (en:string,bn:string) => lang==='bn'?bn:en;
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
    url.current = '';clearTimeout(signed.current);setPreview(null);setBusy(false);setZoom(1);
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
      signed.current = setTimeout(() => {close();setRead(false);setAcknowledged(false);},Math.max(0,Date.parse(ticket.expiresAt)-Date.now()));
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
  if (!split && !readable && !reviewable) return null;
  const previewPanel=<>
    {readable && (preview ? <>{(!split||preview.mime==='application/pdf')&&<button type="button" className={styles.link} disabled={busy} onClick={close}>ব্যক্তিগত প্রিভিউ বন্ধ করুন</button>}
      {preview.mime === 'application/pdf' ? <p><a className={styles.secondary} href={preview.url} download="medical-sample-review.pdf" onClick={() => setRead(true)}>নমুনা PDF নামিয়ে দেখুন</a></p> :
        <>{split && <div className={workspace.zoom}><button type="button" aria-label="ব্যক্তিগত প্রিভিউ বন্ধ করুন" title="ব্যক্তিগত প্রিভিউ বন্ধ করুন" disabled={busy} onClick={close}><EyeOff size={18}/></button>
          <button type="button" aria-label={tr('Zoom out','ছোট করুন')} disabled={zoom===1} onClick={()=>setZoom(n=>n-.5)}><ZoomOut size={18}/></button>
          <output aria-live="polite">{Math.round(zoom*100)}%</output>
          <button type="button" aria-label={tr('Zoom in','বড় করুন')} disabled={zoom===3} onClick={()=>setZoom(n=>n+.5)}><ZoomIn size={18}/></button>
        </div>}
        <div className={split?workspace.viewport:undefined} tabIndex={split&&zoom>1?0:undefined}>
          <Image onLoad={() => setRead(true)} src={preview.url} alt={documentLabels[slot.kind].bn + ' — বর্তমান নমুনা সংস্করণ'} unoptimized width={640} height={480} className={styles.capturePreview}
            style={split?{width:zoom*100+'%',maxWidth:'none',height:'auto',maxHeight:zoom===1?'var(--doc-fit-height, 28rem)':undefined}:undefined}/>
        </div></>}</> :
      <div className={split?workspace.locked:undefined}>{split&&<LockKeyhole size={36}/>}<button type="button" className={styles.link} disabled={busy} onClick={open}>{busy?'নথি আনা হচ্ছে…':'বর্তমান নথি দেখুন'}</button></div>)}
  </>;
  const pick=(value:DocumentDecision|null)=>{setDecision(value);setReason('');setAcknowledged(false);};
  const actionIcons={verify:Check,reject:X,replace:RotateCcw,escalate:Flag};
  const actions=<>
    {role === 'manager' && <>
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
      {split?<div className={workspace.decisionGrid}>{options.map(d=>{const Icon=actionIcons[d];return <button key={d} type="button" data-decision={d} aria-pressed={decision===d} onClick={()=>pick(d)}><Icon size={17}/>{decisions[d]}</button>})}</div>:<label>পদক্ষেপ<select value={decision ?? ''} onChange={e=>pick((e.target.value||null) as DocumentDecision|null)}>
        <option value="">পদক্ষেপ বাছুন</option>{options.map(d => <option key={d} value={d}>{decisions[d]}</option>)}</select></label>}
      {decision && <label>নথিভুক্ত কারণ<select value={reason} onChange={e => setReason(e.target.value)}><option value="">কারণ বাছুন</option>
        {documentReviewReasons[decision].map(r => <option key={r} value={r}>{reasonText(r)}</option>)}</select></label>}
      {decision === 'verify' && <label className={styles.check}><input type="checkbox" checked={acknowledged} disabled={!read}
        onChange={e => setAcknowledged(e.target.checked)}/>বর্তমান নমুনা নথিটি খুলে প্রয়োজনীয় বিষয়গুলো মিলিয়েছি।</label>}
      <button className={styles.primary} disabled={!decision || !reason || decision==='verify'&&(!read||!acknowledged)} onClick={review}>সিদ্ধান্ত সংরক্ষণ করুন</button>
    </fieldset>}
    {error && <p className={styles.error} role="alert">{error}</p>}
  </>;
  if(!split) return <div>{previewPanel}{actions}</div>;
  return <>
    <section className={workspace.panel}>
      <div className={workspace.viewerTitle}><span className={workspace.viewerIcon}><FileScan size={23}/></span><div>
        <h3>{tr('Secure preview','সুরক্ষিত নথির প্রিভিউ')}</h3><small><bdi>{orderId}</bdi> · {tr('Revision','সংস্করণ')} {slot.revision?slot.revision.toLocaleString(lang==='bn'?'bn-BD':'en-GB'):'—'}</small>
      </div></div>
      {selector}
      {previewPanel}
      {!readable&&<p className={workspace.empty}>{tr('This revision has no viewable document.','এই সংস্করণে দেখার উপযোগী নথি পাওয়া যায়নি।')}</p>}
    </section>
    <section className={workspace.panel}>
      <h3><ShieldCheck size={19}/>{tr('Review and evidence','সিদ্ধান্ত ও প্রমাণ')}</h3>
      <p><span className={workspace.status} data-state={slot.status}>{slotLabels[slot.status]}</span></p>
      {actions}
      <h3><Clock3 size={19}/>{tr('Revision record','সংস্করণের রেকর্ড')}</h3>
      {slot.uploadedAt&&<p><time dateTime={slot.uploadedAt}>{new Date(slot.uploadedAt).toLocaleString(lang==='bn'?'bn-BD':'en-GB',{timeZone:'Asia/Dhaka'})}</time> · {tr('Dhaka','ঢাকা')}</p>}
      {slot.reason&&<p>{reasonText(slot.reason)}</p>}
    </section>
  </>;
}
