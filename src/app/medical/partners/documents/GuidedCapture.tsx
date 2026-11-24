'use client';

import Image from 'next/image';
import Link from 'next/link';
import {useCallback,useEffect,useRef,useState} from 'react';
import type {UploadSelection} from './document-ui';
import {documentAction,documentError} from './document-ui';
import styles from '../partners.module.css';

export default function GuidedCapture({offerId,busy,onSelect}:{offerId:string;busy:boolean;onSelect:(selection:UploadSelection|null)=>void}) {
  const [phase,setPhase] = useState<'guide'|'starting'|'live'|'ready'|'preview'>('guide');
  const [problem,setProblem] = useState('');
  const [photo,setPhoto] = useState('');
  const video = useRef<HTMLVideoElement>(null);
  const media = useRef<MediaStream|null>(null);
  const still = useRef('');
  const capture = useRef<{token:string;expiresAt:string}|null>(null);
  const generation = useRef(0);

  const release = useCallback(() => {
    generation.current++;
    media.current?.getTracks().forEach(track => track.stop());
    media.current = null;
    if (video.current) video.current.srcObject = null;
    if (still.current) URL.revokeObjectURL(still.current);
    still.current = '';
    capture.current = null;
  },[]);
  useEffect(() => release,[release]);
  useEffect(() => {
    const hide = () => {if (document.hidden) {release();onSelect(null);setPhoto('');setPhase('guide');}};
    document.addEventListener('visibilitychange',hide);
    return () => document.removeEventListener('visibilitychange',hide);
  },[release,onSelect]);

  async function start() {
    release();onSelect(null);setPhoto('');setProblem('');setPhase('starting');
    const attempt = generation.current;
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new DOMException('','NotSupportedError');
      const stream = await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'user'},width:{ideal:1280},height:{ideal:960}}});
      if (generation.current !== attempt) {stream.getTracks().forEach(t => t.stop());return;}
      media.current = stream;
      const ticket = await documentAction<{token:string;expiresAt:string}>({action:'capture',offerId,idempotencyKey:crypto.randomUUID()});
      if (generation.current !== attempt) return;
      capture.current = ticket;
      setPhase('live');
      if (!video.current) throw new DOMException('','NotReadableError');
      video.current.srcObject = stream;
      await video.current.play();
    } catch (error) {
      if (attempt !== generation.current) return;
      release();setPhase('guide');
      const name = error instanceof DOMException ? error.name : '';
      setProblem(name === 'NotAllowedError' ? 'ক্যামেরার অনুমতি পাওয়া যায়নি। ব্রাউজারের সাইট সেটিংসে ক্যামেরা চালু করে আবার চেষ্টা করুন।' :
        name === 'NotFoundError' || name === 'NotSupportedError' ? 'এই ব্রাউজারে ক্যামেরা পাওয়া যায়নি। ক্যামেরা আছে এমন ডিভাইসে এই কাজটি খুলুন।' :
          name ? 'ক্যামেরা চালু করা যায়নি। অন্য অ্যাপে ব্যবহৃত হলে সেটি বন্ধ করে আবার চেষ্টা করুন।' : documentError(error));
    }
  }
  async function take() {
    const source = video.current;
    const ticket = capture.current;
    if (!source?.videoWidth || !source.videoHeight || !ticket) return;
    if (Date.parse(ticket.expiresAt) <= Date.now()) {
      release();setPhase('guide');onSelect(null);setProblem('ক্যামেরা সেশনের মেয়াদ শেষ হয়েছে। আবার ক্যামেরা চালু করুন।');return;
    }
    const attempt = generation.current;
    setPhase('live');
    const canvas = document.createElement('canvas');
    const scale = Math.min(1,1440/Math.max(source.videoWidth,source.videoHeight));
    canvas.width = Math.round(source.videoWidth*scale);canvas.height = Math.round(source.videoHeight*scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) {setProblem('ছবি তৈরি করা যায়নি। আবার চেষ্টা করুন।');setPhase('ready');return;}
    ctx.drawImage(source,0,0,canvas.width,canvas.height);
    const blob = await new Promise<Blob|null>(resolve => canvas.toBlob(resolve,'image/jpeg',0.92));
    canvas.width = 0;canvas.height = 0;
    if (attempt !== generation.current) return;
    if (!blob) {setProblem('ছবি তৈরি করা যায়নি। আবার চেষ্টা করুন।');setPhase('ready');return;}
    release();
    still.current = URL.createObjectURL(blob);
    setPhoto(still.current);setPhase('preview');setProblem('');
    onSelect({file:new File([blob],'guided-capture.jpg',{type:'image/jpeg'}),key:crypto.randomUUID(),captureToken:ticket.token});
  }
  const filming = phase === 'live' || phase === 'ready';
  return <div>
    <div className={styles.cameraHelp}><Image src="/medical/partners/guide-image" width={800} height={600} unoptimized
      alt="নমুনা ভঙ্গি। সম্পূর্ণ মুখ, কাঁধের পাশে দুই হাতের তালু ও দশ আঙুল ফ্রেমের মধ্যে।"/>
      <div><h3>কীভাবে ছবি তুলবেন</h3><ol><li>সোজা ক্যামেরার দিকে তাকান। মুখের সামনে মাস্ক, টুপি বা সানগ্লাস সরান।</li>
        <li>কাঁধের পাশে দুই হাত তুলে তালু সামনে রাখুন। দশটি আঙুল, পুরো মুখ ও শরীরের ওপরের অংশ একই ফ্রেমে রাখুন।</li>
        <li>সামনে আলো রাখুন। ছবি ঝাপসা হলে বা হাত কেটে গেলে আবার তুলুন।</li></ol></div></div>
    <p>স্থানীয় পরীক্ষায় নমুনা চিত্র বা সিমুলেটেড ক্যামেরা ব্যবহার করুন।</p>
    <div className={styles.cameraFrame} hidden={!filming}>
      <video ref={video} muted playsInline autoPlay onLoadedData={() => setPhase(value => value === 'live' ? 'ready' : value)} aria-label="ক্যামেরার সরাসরি দৃশ্য"/>
      <span aria-hidden="true" className={styles.frameCorners}/><span aria-hidden="true" className={styles.faceGuide}/>
    </div>
    {photo && <Image unoptimized src={photo} width={640} height={480} className={styles.capturePreview} alt="এইমাত্র তোলা ছবি। জমা দেওয়ার আগে মুখ, তালু ও ফ্রেম দেখুন।"/>}
    {problem && <p className={styles.error} role="alert">{problem} <Link href="/medical/partners/dashboard#partner-support" prefetch={false}>পার্টনার সহায়তায় জানান</Link></p>}
    <div className={styles.actions}>
      {(phase === 'guide' || phase === 'starting' || phase === 'preview') &&
        <button className={styles.secondary} type="button" disabled={busy || phase === 'starting'} onClick={start}>
          {phase === 'starting' ? 'ক্যামেরার অনুমতির অপেক্ষায়…' : photo ? 'আবার ছবি তুলুন' : problem ? 'আবার ক্যামেরা চালু করুন' : 'ক্যামেরা চালু করুন'}</button>}
      {filming && <><button className={styles.primary} type="button" disabled={busy || phase !== 'ready'} onClick={take}>ছবি তুলুন</button>
        <button className={styles.link} type="button" onClick={() => {release();setPhase('guide');onSelect(null);}}>ক্যামেরা বন্ধ করুন</button></>}
    </div>
  </div>;
}
