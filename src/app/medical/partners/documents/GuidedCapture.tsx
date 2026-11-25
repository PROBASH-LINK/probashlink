'use client';

import Image from 'next/image';
import Link from 'next/link';
import { Camera, CircleCheck, ImageIcon, X } from 'lucide-react';
import {useCallback,useEffect,useRef,useState} from 'react';
import type {UploadSelection} from './document-ui';
import {documentAction,documentError} from './document-ui';
import {useMedicalPreferences} from '@/components/medical-ui/MedicalPreferences';
import styles from '../partners.module.css';

const rejectedExamples: readonly {key:string;label:readonly [string,string]}[] = [
  { key: 'cropped', label: ['Hand outside the frame', 'হাত ফ্রেমের বাইরে'] },
  { key: 'blurred', label: ['Blurred photo', 'ঝাপসা ছবি'] },
  { key: 'obstructed', label: ['Face covered', 'মুখ ঢাকা'] },
];

export default function GuidedCapture({offerId,busy,onSelect}:{offerId:string;busy:boolean;onSelect:(selection:UploadSelection|null)=>void}) {
  const {lang,t} = useMedicalPreferences();
  const [phase,setPhase] = useState<'guide'|'starting'|'live'|'ready'|'preview'|'gallery'>('guide');
  const [problem,setProblem] = useState('');
  const [photo,setPhoto] = useState('');
  const [source,setSource] = useState<'camera'|'gallery'>('camera');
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
    release();onSelect(null);setPhoto('');setProblem('');setSource('camera');setPhase('starting');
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
      setProblem(name === 'NotAllowedError' ? t('Camera permission was not granted. Turn the camera on in your browser\'s site settings and try again.', 'ক্যামেরার অনুমতি পাওয়া যায়নি। ব্রাউজারের সাইট সেটিংসে ক্যামেরা চালু করে আবার চেষ্টা করুন।') :
        name === 'NotFoundError' || name === 'NotSupportedError' ? t('No camera was found in this browser. Open this task on a device that has a camera.', 'এই ব্রাউজারে ক্যামেরা পাওয়া যায়নি। ক্যামেরা আছে এমন ডিভাইসে এই কাজটি খুলুন।') :
          name ? t('The camera could not be started. If another app is using it, close that app and try again.', 'ক্যামেরা চালু করা যায়নি। অন্য অ্যাপে ব্যবহৃত হলে সেটি বন্ধ করে আবার চেষ্টা করুন।') : documentError(error,lang));
    }
  }
  async function take() {
    const source = video.current;
    const ticket = capture.current;
    if (!source?.videoWidth || !source.videoHeight || !ticket) return;
    if (Date.parse(ticket.expiresAt) <= Date.now()) {
      release();setPhase('guide');onSelect(null);setProblem(t('The camera session has expired. Please turn the camera on again.', 'ক্যামেরা সেশনের মেয়াদ শেষ হয়েছে। আবার ক্যামেরা চালু করুন।'));return;
    }
    const attempt = generation.current;
    setPhase('live');
    const canvas = document.createElement('canvas');
    const scale = Math.min(1,1440/Math.max(source.videoWidth,source.videoHeight));
    canvas.width = Math.round(source.videoWidth*scale);canvas.height = Math.round(source.videoHeight*scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) {setProblem(t('The photo could not be created. Please try again.', 'ছবি তৈরি করা যায়নি। আবার চেষ্টা করুন।'));setPhase('ready');return;}
    ctx.drawImage(source,0,0,canvas.width,canvas.height);
    const blob = await new Promise<Blob|null>(resolve => canvas.toBlob(resolve,'image/jpeg',0.92));
    canvas.width = 0;canvas.height = 0;
    if (attempt !== generation.current) return;
    if (!blob) {setProblem(t('The photo could not be created. Please try again.', 'ছবি তৈরি করা যায়নি। আবার চেষ্টা করুন।'));setPhase('ready');return;}
    release();
    still.current = URL.createObjectURL(blob);
    setPhoto(still.current);setPhase('preview');setProblem('');
    onSelect({file:new File([blob],'guided-capture.jpg',{type:'image/jpeg'}),key:crypto.randomUUID(),captureToken:ticket.token});
  }
  function chooseGallery(file?:File) {
    release();onSelect(null);setPhoto('');setProblem('');setSource('gallery');setPhase('gallery');
    if (!file) return;
    if (!file.size || file.size>6*1024*1024 || !['image/jpeg','image/png','image/webp'].includes(file.type)) {
      setProblem(t('Choose a JPG, PNG or WebP sample photo under 6 MiB.', '৬ MiB-এর মধ্যে একটি JPG, PNG অথবা WebP নমুনা ছবি বাছুন।'));return;
    }
    still.current=URL.createObjectURL(file);setPhoto(still.current);
    onSelect({file,key:crypto.randomUUID()});
  }
  const filming = phase === 'live' || phase === 'ready';
  return <div>
    <div className={styles.cameraHelp}>
      <figure>
        <Image src="/medical/partners/guide-image" width={800} height={600} unoptimized
          alt={t('Sample pose. Full face, both palms by the shoulders and all ten fingers inside the frame.', 'নমুনা ভঙ্গি। সম্পূর্ণ মুখ, কাঁধের পাশে দুই হাতের তালু ও দশ আঙুল ফ্রেমের মধ্যে।')}/>
        <figcaption><CircleCheck size={17} aria-hidden="true"/>{t('Acceptable sample', 'গ্রহণযোগ্য নমুনা')}</figcaption>
      </figure>
      <div><h4>{t('How to take the photo', 'কীভাবে ছবি তুলবেন')}</h4><ol><li>{t('Look straight at the camera. Remove any mask, cap or sunglasses from your face.', 'সোজা ক্যামেরার দিকে তাকান। মুখের সামনে মাস্ক, টুপি বা সানগ্লাস সরান।')}</li>
        <li>{t('Raise both hands beside your shoulders with palms facing forward. Keep all ten fingers, your full face and your upper body in the same frame.', 'কাঁধের পাশে দুই হাত তুলে তালু সামনে রাখুন। দশটি আঙুল, পুরো মুখ ও শরীরের ওপরের অংশ একই ফ্রেমে রাখুন।')}</li>
        <li>{t('Keep the light in front of you. If the photo is blurry or a hand is cut off, take it again.', 'সামনে আলো রাখুন। ছবি ঝাপসা হলে বা হাত কেটে গেলে আবার তুলুন।')}</li></ol></div></div>
    <p>{t('Take the photo with the camera, or choose a sample photo with the same pose from the gallery. Use artificial sample photos for local testing.', 'ক্যামেরায় তুলুন অথবা একই ভঙ্গির নমুনা ছবি গ্যালারি থেকে দিন। স্থানীয় পরীক্ষায় কৃত্রিম ছবি ব্যবহার করুন।')}</p>
    <div className={styles.cameraFrame} hidden={!filming}>
      <video ref={video} muted playsInline autoPlay onLoadedData={() => setPhase(value => value === 'live' ? 'ready' : value)} aria-label={t('Live camera view', 'ক্যামেরার সরাসরি দৃশ্য')}/>
      <span aria-hidden="true" className={styles.frameCorners}/><span aria-hidden="true" className={styles.faceGuide}/>
    </div>
    {photo && <Image unoptimized src={photo} width={640} height={480} className={styles.capturePreview} alt={source==='gallery'?t('Sample chosen from the gallery. Check the face, palms and frame before submitting.', 'গ্যালারি থেকে বাছাই করা নমুনা। জমা দেওয়ার আগে মুখ, তালু ও ফ্রেম দেখুন।'):t('Photo just taken. Check the face, palms and frame before submitting.', 'এইমাত্র তোলা ছবি। জমা দেওয়ার আগে মুখ, তালু ও ফ্রেম দেখুন।')}/>}
    {problem && <p className={styles.error} role="alert">{problem} <Link href="/medical/partners/dashboard#partner-support" prefetch={false}>{t('Report to partner support', 'পার্টনার সহায়তায় জানান')}</Link></p>}
    {filming ? <div className={styles.actions}>
      <button className={styles.primary} type="button" disabled={busy || phase !== 'ready'} onClick={take}>{t('Take photo', 'ছবি তুলুন')}</button>
      <button className={styles.link} type="button" onClick={() => {release();setPhase('guide');onSelect(null);}}>{t('Turn off camera', 'ক্যামেরা বন্ধ করুন')}</button>
    </div> : <div className={styles.choiceGrid}>
      <div className={styles.choice}>
        <strong>{t('Take a photo with the camera', 'ক্যামেরায় ছবি তুলুন')}</strong>
        <button className={styles.secondary} type="button" disabled={busy || phase === 'starting'} onClick={start}>
          <Camera size={18} aria-hidden="true"/>
          {phase === 'starting' ? t('Waiting for camera permission…', 'ক্যামেরার অনুমতির অপেক্ষায়…') : photo && source==='camera' ? t('Take the photo again', 'আবার ছবি তুলুন') : problem && source==='camera' ? t('Turn the camera on again', 'আবার ক্যামেরা চালু করুন') : t('Turn on camera', 'ক্যামেরা চালু করুন')}
        </button>
      </div>
      {phase !== 'starting' && <div className={styles.choice}>
        <strong>{t('Upload a photo from the gallery', 'গ্যালারি থেকে ছবি আপলোড করুন')}</strong>
        {phase==='gallery' ? <label>{t('Sample photo from the gallery with the same pose', 'একই ভঙ্গির গ্যালারির নমুনা ছবি')} <small>{t('JPG, PNG or WebP · Maximum 6 MiB', 'JPG, PNG অথবা WebP · সর্বোচ্চ ৬ MiB')}</small>
          <input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={e=>chooseGallery(e.target.files?.[0])}/></label> :
          <button className={styles.secondary} type="button" disabled={busy} onClick={()=>chooseGallery()}><ImageIcon size={18} aria-hidden="true"/>{t('Choose a photo from the gallery', 'গ্যালারি থেকে ছবি বাছুন')}</button>}
      </div>}
    </div>}
    <details className={styles.details}>
      <summary>{t('Examples of photos that are not acceptable', 'গ্রহণযোগ্য নয় এমন ছবির উদাহরণ')}</summary>
      <ul className={styles.examples}>{rejectedExamples.map(example => <li key={example.key}>
        <figure><div className={styles.exampleImage} data-example={example.key} aria-hidden="true"/>
          <figcaption><X size={16} aria-hidden="true"/>{t(...example.label)}</figcaption></figure>
      </li>)}</ul>
    </details>
  </div>;
}
