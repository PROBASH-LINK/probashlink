'use client';

import {useEffect, useRef, useState} from 'react';
import {Camera, Check, ImagePlus, Loader2, RefreshCw, RotateCcw} from 'lucide-react';
import Image from 'next/image';
import {attachmentType} from '@/lib/live-chat/composer-tools';
import {cameraCaptureSize, cameraErrorMessage, createCameraSession, type CameraFacing} from '@/lib/live-chat/camera-capture';
import styles from './ComposerTools.module.css';

type Props = {onCapture: (file: File) => void; onChooseFile: () => void};

export function CameraCapture({onCapture, onChooseFile}: Props) {
  const video = useRef<HTMLVideoElement>(null);
  const session = useRef<ReturnType<typeof createCameraSession> | null>(null);
  const availableDevices = useRef<string[]>([]);
  const activeDeviceId = useRef('');
  const mounted = useRef(true);
  const [facing, setFacing] = useState<CameraFacing>('environment');
  const [deviceId, setDeviceId] = useState<string>();
  const [mirrored, setMirrored] = useState(false);
  const [retry, setRetry] = useState(0);
  const [ready, setReady] = useState(false);
  const [starting, setStarting] = useState(true);
  const [capturing, setCapturing] = useState(false);
  const [canSwitch, setCanSwitch] = useState(false);
  const [error, setError] = useState('');
  const [capturePreview, setCapturePreview] = useState<{file:File;url:string}|null>(null);
  const photo=capturePreview?.file,photoUrl=capturePreview?.url;

  useEffect(() => {mounted.current = true; return () => {mounted.current = false;};}, []);
  useEffect(() => () => {if(photoUrl)URL.revokeObjectURL(photoUrl);}, [photoUrl]);

  useEffect(() => {
    if (photo) return;
    let cancelled = false;
    let tracks: MediaStreamTrack[] = [];
    const ended = () => {if(!cancelled){setReady(false);setStarting(false);setError("Camera disconnected. Reconnect it and try again.");}};
    const supported=window.isSecureContext&&Boolean(navigator.mediaDevices?.getUserMedia);
    const camera = createCameraSession(supported?navigator.mediaDevices:{getUserMedia:()=>Promise.reject(new Error('CAMERA_UNSUPPORTED'))});
    session.current = camera;
    const player = video.current;
    void (async () => {
      try {
        const stream = await camera.open(facing, deviceId);
        if (!stream || cancelled || !player) return;
        tracks=stream.getVideoTracks();
        tracks.forEach(track=>track.addEventListener("ended",ended));
        const settings = tracks[0]?.getSettings();
        activeDeviceId.current = settings?.deviceId || deviceId || '';
        setMirrored(settings?.facingMode === 'user' || (!settings?.facingMode && !deviceId && facing === 'user'));
        player.srcObject = stream;
        await player.play();
        if (cancelled) return;
        setStarting(false);
        if (navigator.mediaDevices.enumerateDevices) {
          // Device enumeration is optional; its denial must not break a working camera.
          const devices = await navigator.mediaDevices.enumerateDevices().catch(() => []);
          if (!cancelled) {
            availableDevices.current = devices.filter(device => device.kind === 'videoinput' && device.deviceId).map(device => device.deviceId);
            setCanSwitch(availableDevices.current.length > 1);
          }
        }
      } catch (cause) {
        camera.close();
        if (!cancelled) {setError(supported?cameraErrorMessage(cause):'Live camera is unavailable in this browser. Use your device camera or choose a photo below.'); setStarting(false);}
      }
    })();
    return () => {
      cancelled = true;
      tracks.forEach(track=>track.removeEventListener("ended",ended));
      camera.close();
      if (session.current === camera) session.current = null;
      if (player) {player.pause(); player.srcObject = null;}
    };
  }, [facing, deviceId, retry, photo]);

  function switchCamera() {
    if (!canSwitch || starting || capturing) return;
    setReady(false);setStarting(true);setError('');
    const devices = availableDevices.current;
    const next = devices[(devices.indexOf(activeDeviceId.current) + 1) % devices.length];
    if (next) setDeviceId(next);
    else {setDeviceId(undefined); setFacing(value => value === 'environment' ? 'user' : 'environment');}
  }

  async function capture() {
    if (!ready || capturing || !video.current) return;
    setCapturing(true); setError('');
    try {
      const player = video.current;
      const dimensions = cameraCaptureSize(player.videoWidth, player.videoHeight);
      const canvas = document.createElement('canvas');
      canvas.width = dimensions.width; canvas.height = dimensions.height;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Your browser could not capture the photo. Please choose a photo from your device.');
      context.drawImage(player, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(value => value ? resolve(value) : reject(new Error('Could not capture this photo. Please try again.')), 'image/jpeg', 0.88));
      if (!mounted.current) return;
      const file = new File([blob], `Photo-${new Date().toISOString().replace(/[:.]/g, '-')}.jpg`, {type: 'image/jpeg'});
      attachmentType(file);
      setCapturePreview({file,url:URL.createObjectURL(file)});
    } catch (cause) {
      if (mounted.current) setError(cause instanceof Error ? cause.message : 'Could not capture the photo. Try again.');
    } finally {if (mounted.current) setCapturing(false);}
  }

  return <section className={styles.camera} aria-label="Camera">
    <div className={styles.cameraFrame}>
      {photo && photoUrl ? <Image src={photoUrl} width={1280} height={960} unoptimized alt="Captured photo preview"/> : <video ref={video} autoPlay muted playsInline aria-label="Live camera preview" onLoadedData={() => setReady(true)} className={mirrored ? styles.cameraMirrored : undefined}/>}
      {starting && !photo && <div className={styles.cameraOverlay} role="status"><Loader2 size={30} className="animate-spin"/><span>Opening camera…</span></div>}
      {error && !photo && <div className={styles.cameraOverlay}><Camera size={42}/><span>Camera unavailable</span></div>}
    </div>
    {error && <p role="alert" className={styles.cameraError}>{error}</p>}
    <div className={styles.cameraControls}>
      {photo ? <>
        <button type="button" onClick={() => {setCapturePreview(null);setReady(false);setStarting(true);setError('');}}><RotateCcw size={19}/>Retake</button>
        <button type="button" className={styles.cameraUse} onClick={() => onCapture(photo)}><Check size={20}/>Use photo</button>
      </> : <>
        <button type="button" disabled={capturing} onClick={() => {session.current?.close(); onChooseFile();}} className={styles.cameraFile}><ImagePlus size={21}/><span>Choose photo</span></button>
        <button type="button" className={styles.shutter} disabled={!ready || starting || capturing || Boolean(error)} onClick={() => void capture()} aria-label="Take photo">{capturing ? <Loader2 size={26} className="animate-spin"/> : <span/>}</button>
        {error ? <button type="button" onClick={() => {setReady(false);setStarting(true);setError('');setRetry(value => value + 1);}}><RefreshCw size={21}/><span>Try again</span></button> : <button type="button" disabled={!canSwitch || starting || capturing} onClick={switchCamera} aria-label="Switch camera"><RefreshCw size={23}/><span>Flip</span></button>}
      </>}
    </div>
    <p className={styles.cameraPrivacy}>Your camera is used only while this window is open. Review the photo before sending.</p>
  </section>;
}
