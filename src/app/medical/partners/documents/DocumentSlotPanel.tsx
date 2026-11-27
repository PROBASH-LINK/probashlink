'use client';

import {useEffect,useRef,useState} from 'react';
import Link from 'next/link';
import { Camera, IdCard, ImageIcon } from 'lucide-react';
import type { DocumentSlot,DocumentTaskView } from '@/lib/medical/document-types';
import {documentLabels} from '../../document-labels';
import {localNumber} from '../partner-api';
import {useMedicalPreferences} from '@/components/medical-ui/MedicalPreferences';
import {readableDate} from '../Dashboard';
import {Status} from '../PartnerStatus';
import GuidedCapture from './GuidedCapture';
import PrivateReview from './PrivateReview';
import {documentError,reasonText,sendFile,slotLabelPairs,type UploadSelection} from './document-ui';
import styles from '../partners.module.css';

const instructions: Record<DocumentSlot['kind'],readonly [string,string]> = {
  passport_scan: ['Keep the full passport identity page inside the frame. The writing and photo must be clearly visible.', 'পাসপোর্টের পরিচিতি পাতাটি সম্পূর্ণ ফ্রেমে রাখুন। লেখা ও ছবি যেন স্পষ্ট দেখা যায়।'],
  passport_size_photo: ['Provide a clear passport-size photo with the full face towards the camera and enough light.', 'পুরো মুখ সামনে রেখে পর্যাপ্ত আলোতে পরিষ্কার পাসপোর্ট সাইজের ছবি দিন।'],
  guided_camera_photo: ['Take a photo with the camera matching the sample pose, or choose a photo with the same pose from the gallery.', 'নমুনার ভঙ্গি মিলিয়ে ক্যামেরায় ছবি তুলুন অথবা গ্যালারি থেকে একই ভঙ্গির ছবি দিন।'],
};

export default function DocumentSlotPanel({task,slot,role,camera,onChange}:{
  task:DocumentTaskView;slot:DocumentSlot;role:'manager'|'partner';camera:boolean;onChange:(task:DocumentTaskView)=>void;
}) {
  const {lang,t} = useMedicalPreferences();
  const num = (value:number) => localNumber(value,lang);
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
  const Icon = guided ? Camera : slot.kind === 'passport_scan' ? IdCard : ImageIcon;
  const tone = slot.status === 'verified' ? 'good' : slot.status === 'missing' ? 'neutral' :
    slot.status === 'quarantined' || slot.status === 'rejected' ? 'danger' : slot.status === 'replacement_required' ? 'warning' : 'info';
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
    } catch(e) {if (!controller.signal.aborted) setError(documentError(e,lang));}
    finally {active.current = null;if (!controller.signal.aborted) {setSending(false);setPercent(null);}}
  }
  return <section className={styles.uploadBlock} data-kind={slot.kind} aria-label={t(documentLabels[slot.kind].en,documentLabels[slot.kind].bn)}>
    <div className={styles.docTitle}>
      <span className={styles.docIcon}><Icon size={21} aria-hidden="true"/></span>
      <h3>{t(documentLabels[slot.kind].en,documentLabels[slot.kind].bn)}</h3>
    </div>
    <p className={styles.documentMeta}><Status tone={tone}>{t(...slotLabelPairs[slot.status])}</Status>
      {slot.revision > 0 && <span>{t('Version', 'সংস্করণ')} {num(slot.revision)}</span>}
      {slot.uploadedAt && <time dateTime={slot.uploadedAt}>{readableDate(slot.uploadedAt,lang)}</time>}
    </p>
    {writable && !(guided && camera) && <p>{t(...instructions[slot.kind])}</p>}
    {guided && slot.source && <p>{t('Photo source ·', 'ছবির উৎস ·')} {slot.source==='gallery'?t('Submitted from gallery', 'গ্যালারি থেকে জমা'):slot.source==='guided_camera'?t('Taken with the guided camera', 'নির্দেশিত ক্যামেরায় তোলা'):t('Earlier submission', 'আগের জমা')}</p>}
    {slot.reason && <p className={styles.notice}>{reasonText(slot.reason,lang)}</p>}
    {slot.status === 'quarantined' && <p>{t('The file has been set aside. The manager will review the next step.', 'ফাইলটি আলাদা রাখা হয়েছে। ম্যানেজার পরবর্তী পদক্ষেপ পর্যালোচনা করবেন।')}</p>}
    {role === 'partner' && mayReplace && !showReplace && <button type="button" className={styles.link} onClick={() => setShowReplace(true)}>{t('I want to replace this document', 'এই নথি বদলাতে চাই')}</button>}
    {writable && <>{mayReplace && <p>{t('If you submit a new version, only this document will be checked again.', 'নতুন সংস্করণ দিলে শুধু এই নথিটি আবার যাচাই করা হবে।')}</p>}
      {guided && !camera ? <Link className={styles.secondary} href={'/medical/partners/documents/camera?offer='+encodeURIComponent(task.offerId)} prefetch={false}>{t('Take the guided photo or choose it from the gallery', 'নির্দেশিত ছবি তুলুন বা গ্যালারি থেকে দিন')}</Link> :
        <>
          {guided ? <GuidedCapture offerId={task.offerId} busy={sending} onSelect={setSelected}/> :
            <label>{t('Choose a sample file', 'নমুনা ফাইল বাছুন')} <small>{slot.kind === 'passport_scan' ? t('JPG, PNG, WebP or PDF', 'JPG, PNG, WebP অথবা PDF') : t('JPG, PNG or WebP', 'JPG, PNG অথবা WebP')} {t('· Maximum 6 MiB', '· সর্বোচ্চ ৬ MiB')}</small>
              <input ref={input} type="file" disabled={sending} accept={'image/jpeg,image/png,image/webp'+(slot.kind==='passport_scan'?',application/pdf':'')}
                onChange={e => {const file=e.target.files?.[0];setError('');setSelected(null);
                  if (!file) return;
                  if (!file.size || file.size > 6*1024*1024) {setError(t('Choose a sample file that is not empty and is under 6 MiB.', '৬ MiBের মধ্যে একটি খালি নয় এমন নমুনা ফাইল বাছুন।'));e.target.value='';return;}
                  setSelected({file,key:crypto.randomUUID()});}}/></label>}
          {selected && <button type="button" className={styles.primary} disabled={sending} onClick={upload}>
            {sending ? t('Submitting…', 'জমা হচ্ছে…') : error ? t('Submit again', 'আবার জমা দিন') : guided ? t('Submit this photo', 'এই ছবি জমা দিন') : t('Submit selected document', 'নির্বাচিত নথি জমা দিন')}</button>}
          {sending && <div role="status"><progress aria-label={t('Document upload progress', 'নথি জমার অগ্রগতি')} max={100} value={percent ?? undefined}/><p>{percent === 100 ? t('File received. Waiting for the server result…', 'ফাইল পৌঁছেছে। সার্ভারের ফলাফলের অপেক্ষায়…') : percent === null ? t('Connecting…', 'সংযোগ হচ্ছে…') : num(percent)+t('% sent', '% পাঠানো হয়েছে')}</p></div>}
          {error && <p className={styles.error} role="alert">{error}</p>}
        </>}
    </>}
    {(role === 'manager' || activeTask) && <PrivateReview role={role} offerId={task.offerId} slot={slot} onChange={onChange}/>}
  </section>;
}
