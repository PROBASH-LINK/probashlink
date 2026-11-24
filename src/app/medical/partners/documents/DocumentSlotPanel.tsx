'use client';

import {useEffect,useRef,useState} from 'react';
import Link from 'next/link';
import type { DocumentSlot,DocumentTaskView } from '@/lib/medical/document-types';
import {documentLabels} from '../../document-labels';
import {bnNumber} from '../partner-api';
import {readableDate} from '../Dashboard';
import GuidedCapture from './GuidedCapture';
import PrivateReview from './PrivateReview';
import {documentError,reasonText,sendFile,slotLabels,type UploadSelection} from './document-ui';
import styles from '../partners.module.css';

export default function DocumentSlotPanel({task,slot,role,camera,onChange}:{
  task:DocumentTaskView;slot:DocumentSlot;role:'manager'|'partner';camera:boolean;onChange:(task:DocumentTaskView)=>void;
}) {
  const [selected,setSelected] = useState<UploadSelection|null>(null);
  const [sending,setSending] = useState(false);
  const [percent,setPercent] = useState<number|null>(null);
  const [error,setError] = useState('');
  const [showReplace,setShowReplace] = useState(false);
  const active = useRef<AbortController|null>(null);
  const input = useRef<HTMLInputElement>(null);
  const guided = slot.kind === 'guided_camera_photo';
  const awaiting = ['missing','rejected','replacement_required'].includes(slot.status);
  const activeTask = ['collecting','review_pending','correction_required'].includes(task.state);
  const mayReplace = activeTask && ['verified','verification_pending'].includes(slot.status);
  const writable = role === 'partner' && activeTask && (awaiting || mayReplace && showReplace);
  useEffect(() => {
    const discard = () => {if (document.hidden) {
      active.current?.abort();setSelected(null);setError('');setSending(false);setPercent(null);
      if (input.current) input.current.value = '';
    }};
    document.addEventListener('visibilitychange',discard);
    return () => {active.current?.abort();document.removeEventListener('visibilitychange',discard);};
  },[]);
  async function upload() {
    if (!selected || !writable || active.current) return;
    const controller = new AbortController();active.current = controller;
    setSending(true);setPercent(null);setError('');
    try {
      const updated = await sendFile(task.offerId,slot.kind,slot.revision,selected,controller.signal,setPercent);
      if (!controller.signal.aborted) {setSelected(null);onChange(updated);}
    } catch(e) {if (!controller.signal.aborted) setError(documentError(e));}
    finally {active.current = null;if (!controller.signal.aborted) {setSending(false);setPercent(null);}}
  }
  return <section className={styles.uploadBlock} aria-label={documentLabels[slot.kind].bn}>
    <h3>{documentLabels[slot.kind].bn}</h3>
    <p><strong>{slotLabels[slot.status]}</strong>{slot.revision > 0 && <> · সংস্করণ {bnNumber(slot.revision)}</>}{slot.uploadedAt && <> · {readableDate(slot.uploadedAt)}</>}</p>
    {guided && slot.source && <p>ছবির উৎস · {slot.source==='gallery'?'গ্যালারি থেকে জমা':slot.source==='guided_camera'?'নির্দেশিত ক্যামেরায় তোলা':'আগের জমা'}</p>}
    {slot.reason && <p className={styles.notice}>{reasonText(slot.reason)}</p>}
    {slot.status === 'quarantined' && <p>ফাইলটি আলাদা রাখা হয়েছে। ম্যানেজার পরবর্তী পদক্ষেপ পর্যালোচনা করবেন।</p>}
    {role === 'partner' && mayReplace && !showReplace && <button type="button" className={styles.link} onClick={() => setShowReplace(true)}>এই নথি বদলাতে চাই</button>}
    {writable && <>{mayReplace && <p>নতুন সংস্করণ দিলে শুধু এই নথিটি আবার যাচাই করা হবে।</p>}
      {guided && !camera ? <Link className={styles.secondary} href={'/medical/partners/documents/camera?offer='+encodeURIComponent(task.offerId)} prefetch={false}>নির্দেশিত ছবি তুলুন বা গ্যালারি থেকে দিন</Link> :
        <>
          {guided ? <GuidedCapture offerId={task.offerId} busy={sending} onSelect={setSelected}/> :
            <label>নমুনা ফাইল বাছুন <small>{slot.kind === 'passport_scan' ? 'JPG, PNG, WebP অথবা PDF' : 'JPG, PNG অথবা WebP'} · সর্বোচ্চ ৬ MiB</small>
              <input ref={input} type="file" disabled={sending} accept={'image/jpeg,image/png,image/webp'+(slot.kind==='passport_scan'?',application/pdf':'')}
                onChange={e => {const file=e.target.files?.[0];setError('');setSelected(null);
                  if (!file) return;
                  if (!file.size || file.size > 6*1024*1024) {setError('৬ MiBের মধ্যে একটি খালি নয় এমন নমুনা ফাইল বাছুন।');e.target.value='';return;}
                  setSelected({file,key:crypto.randomUUID()});}}/></label>}
          {selected && <button type="button" className={styles.primary} disabled={sending} onClick={upload}>
            {sending ? 'জমা হচ্ছে…' : error ? 'আবার জমা দিন' : guided ? 'এই ছবি জমা দিন' : 'নির্বাচিত নথি জমা দিন'}</button>}
          {sending && <div role="status"><progress aria-label="নথি জমার অগ্রগতি" max={100} value={percent ?? undefined}/><p>{percent === 100 ? 'ফাইল পৌঁছেছে। সার্ভারের ফলাফলের অপেক্ষায়…' : percent === null ? 'সংযোগ হচ্ছে…' : bnNumber(percent)+'% পাঠানো হয়েছে'}</p></div>}
          {error && <p className={styles.error} role="alert">{error}</p>}
        </>}
    </>}
    {(role === 'manager' || activeTask) && <PrivateReview role={role} offerId={task.offerId} slot={slot} onChange={onChange}/>}
  </section>;
}
