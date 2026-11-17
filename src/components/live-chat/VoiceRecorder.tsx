'use client';
import {useEffect,useEffectEvent,useRef,useState,type PointerEvent} from 'react';
import {Mic,Pause,Play,Square,Trash2,X,Loader2,LockKeyhole,ChevronUp,ChevronLeft} from 'lucide-react';
import {RecordingClock} from '@/lib/live-chat/recording-clock';
import {AudioMessage} from './AudioMessage';
import composerStyles from '@/app/management/dashboard/whatsapp-chat/chat-theme.module.css';
import styles from './VoiceRecorder.module.css';

const formats=['audio/ogg;codecs=opus','audio/webm;codecs=opus','audio/mp4;codecs=mp4a.40.2','audio/mp4'];
const microphoneWaitMs=45_000;
const finalizationWaitMs=10_000;
type Phase='idle'|'starting'|'recording'|'paused'|'stopping'|'preview';
type Hold={pointerId:number;x:number;y:number;startedAt:number};
const microphoneSettings=()=>/Android/i.test(navigator.userAgent||'')&&/ProbashLinkShell\//.test(navigator.userAgent||'')
 ?'Open Android Settings → Apps → ProbashLink → Permissions → Microphone, allow access and try again.'
 :'Check microphone access in browser settings and try again.';
/** Capture starts only from a user gesture; no audio leaves the device here. */
export function VoiceRecorder({disabled,onRecorded,onActiveChange,releaseOnly=false}:{releaseOnly?:boolean;disabled:boolean;onRecorded:(file:File)=>void;onActiveChange:(active:boolean)=>void}){
 const recorder=useRef<MediaRecorder|null>(null),stream=useRef<MediaStream|null>(null),timer=useRef<ReturnType<typeof setInterval>|null>(null),generation=useRef(0),discard=useRef(false),clock=useRef(new RecordingClock()),sendOnStop=useRef(false),previewUrl=useRef<string|null>(null),previewFile=useRef<File|null>(null),isDisabled=useRef(disabled);
 const startPending=useRef(false),permissionTimer=useRef<ReturnType<typeof setTimeout>|null>(null),stopTimer=useRef<ReturnType<typeof setTimeout>|null>(null),captureEndedCleanup=useRef<(()=>void)|null>(null);
 const host=useRef<HTMLDivElement>(null),hold=useRef<Hold|null>(null),phaseRef=useRef<Phase>('idle'),finalized=useRef(false),captureStarted=useRef(0),ignorePointerClick=useRef(false),focusIntent=useRef<'mic'|'controls'|null>(null);
 const canvas=useRef<HTMLCanvasElement>(null),audio=useRef<AudioContext|null>(null),analyser=useRef<AnalyserNode|null>(null),samples=useRef(new Uint8Array(256)),levels=useRef<number[]>(Array(30).fill(0));
 const [phase,setPhase]=useState<Phase>('idle'),[holding,setHolding]=useState(false),[seconds,setSeconds]=useState(0),[error,setError]=useState(''),[preview,setPreview]=useState('');
 const keyboardHeld=useRef(false);
 const notify=useRef(onActiveChange);
 useEffect(()=>{notify.current=onActiveChange;},[onActiveChange]);
 useEffect(()=>{isDisabled.current=disabled;},[disabled]);
 function transition(next:Phase){phaseRef.current=next;setPhase(next);}
 function endHold(){
  const current=hold.current;hold.current=null;setHolding(false);
  if(current&&host.current?.hasPointerCapture(current.pointerId))host.current.releasePointerCapture(current.pointerId);
 }
 function clearPermissionWait(){if(permissionTimer.current!==null)clearTimeout(permissionTimer.current);permissionTimer.current=null;}
 function clearStopWait(){if(stopTimer.current!==null)clearTimeout(stopTimer.current);stopTimer.current=null;}
 function stopDiscardedCapture(){
  // These callers already invalidated the generation. A native stop fault must
  // never skip releasing microphone tracks, timers, or the composer binding.
  try{if(recorder.current&&recorder.current.state!=='inactive')recorder.current.stop();}catch{/* Cleanup continues below even if the native recorder cannot stop. */}
 }
 function release(){clearPermissionWait();clearStopWait();captureEndedCleanup.current?.();captureEndedCleanup.current=null;stream.current?.getTracks().forEach(track=>track.stop());stream.current=null;if(timer.current)clearInterval(timer.current);timer.current=null;void audio.current?.close().catch(()=>{});audio.current=null;analyser.current=null;recorder.current=null;startPending.current=false;}
 function clearPreview(){if(previewUrl.current)URL.revokeObjectURL(previewUrl.current);previewUrl.current=null;previewFile.current=null;setPreview('');}
 function finish(){endHold();transition('idle');notify.current(false);focusIntent.current='mic';}
 useEffect(()=>()=>{generation.current++;discard.current=true;clearPermissionWait();clearStopWait();stopDiscardedCapture();captureEndedCleanup.current?.();stream.current?.getTracks().forEach(track=>track.stop());if(timer.current)clearInterval(timer.current);void audio.current?.close().catch(()=>{});if(previewUrl.current)URL.revokeObjectURL(previewUrl.current);notify.current(false);},[]);
 function cancel(){keyboardHeld.current=false;endHold();generation.current++;discard.current=true;stopDiscardedCapture();release();clearPreview();finish();setError('');}
 function stopForFinalization(active:MediaRecorder){
  if(active.state==='inactive')return;
  endHold();clock.current.pause(performance.now());transition('stopping');clearStopWait();
  const token=generation.current;
  const failed=()=>{
   if(token!==generation.current||recorder.current!==active||finalized.current)return;
   generation.current++;discard.current=true;sendOnStop.current=false;finalized.current=true;release();finish();
   setError('Voice recording did not finish. Please record again. Nothing was sent.');
  };
  // Some WebViews can stop capture without ever delivering the final stop event.
  // Bound this attempt and make any late data/stop callbacks inert.
  stopTimer.current=setTimeout(failed,finalizationWaitMs);
  try{active.stop();}catch{failed();}
 }
 // Touch capture belongs to this stable host, not the mic button replaced by the bar.
 function pointerStart(event:PointerEvent<HTMLButtonElement>){
  if(!releaseOnly&&event.pointerType==='mouse'){ignorePointerClick.current=false;return;}
  if(!event.isPrimary||event.button!==0||disabled||phaseRef.current!=='idle'||hold.current)return;
  event.preventDefault();ignorePointerClick.current=true;
  try{host.current?.setPointerCapture(event.pointerId);}catch{if(releaseOnly){setError('Recording could not start. Hold the microphone and try again.');return;}void start();return;}
  hold.current={pointerId:event.pointerId,x:event.clientX,y:event.clientY,startedAt:event.timeStamp};setHolding(true);void start();
 }
 function pointerMove(event:PointerEvent<HTMLDivElement>){
  const current=hold.current;if(!current||current.pointerId!==event.pointerId)return;
  const left=current.x-event.clientX,up=current.y-event.clientY;
  if(left>=80&&left>=up){event.preventDefault();cancel();}
  else if(!releaseOnly&&up>=70&&up>left){event.preventDefault();endHold();}
 }
 function pointerEnd(event:PointerEvent<HTMLDivElement>){
  const current=hold.current;if(!current||current.pointerId!==event.pointerId)return;
  event.preventDefault();const elapsed=event.timeStamp-current.startedAt;endHold();
  // A quick tap is the accessible hands-free alternative; no drag is required.
  if(!releaseOnly&&elapsed<250)return;
  if(phaseRef.current==='starting'){cancel();return;}
  if(phaseRef.current!=='recording'&&!(releaseOnly&&phaseRef.current==='paused'))return;
  if(isDisabled.current||event.timeStamp-captureStarted.current<350){if(releaseOnly)cancel();else reviewRecording();return;}
  sendRecording();
 }
 function pointerInterrupted(event:PointerEvent<HTMLDivElement>){
  if(hold.current?.pointerId!==event.pointerId)return;
  endHold();if(phaseRef.current==='starting')cancel();else reviewRecording();
 }
 function draw(){
  const c=canvas.current,ctx=c?.getContext('2d');if(!c||!ctx)return;
  if(analyser.current&&recorder.current?.state==='recording'){
   analyser.current.getByteTimeDomainData(samples.current);let energy=0;
   for(const value of samples.current)energy+=((value-128)/128)**2;
   levels.current=[...levels.current.slice(1),Math.min(1,Math.sqrt(energy/samples.current.length)*5)];
  }
  ctx.clearRect(0,0,c.width,c.height);ctx.fillStyle='#737778';
  levels.current.forEach((level,i)=>{const h=3+level*23;ctx.beginPath();ctx.roundRect(i*6,(32-h)/2,3.5,h,2);ctx.fill();});
 }
 async function start(){
  if(phaseRef.current!=='idle'||isDisabled.current||startPending.current)return;
  setError('');
  if(!navigator.mediaDevices?.getUserMedia||typeof MediaRecorder==='undefined'){endHold();setError('Voice recording is unavailable. Use an updated browser over HTTPS.');return;}
  const mimeType=formats.find(type=>MediaRecorder.isTypeSupported(type));
  if(!mimeType){endHold();setError('This browser cannot record compatible audio. Use a browser with AAC/MP4 or Opus/OGG recording.');return;}
  const token=++generation.current;startPending.current=true;transition('starting');notify.current(true);discard.current=false;sendOnStop.current=false;finalized.current=false;setSeconds(0);levels.current=Array(30).fill(0);
  // A browser or native permission prompt may never settle getUserMedia.
  // Invalidate this attempt so a late grant cannot record or send after recovery.
  permissionTimer.current=setTimeout(()=>{
   if(token!==generation.current||!startPending.current)return;
   generation.current++;discard.current=true;release();finish();
   setError(`Microphone access did not finish. Close any permission prompt. ${microphoneSettings()}`);
  },microphoneWaitMs);
  try{
   const capture=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:true},video:false});
   if(token!==generation.current){capture.getTracks().forEach(track=>track.stop());return;}
   clearPermissionWait();
   if(isDisabled.current){capture.getTracks().forEach(track=>track.stop());startPending.current=false;finish();return;}
   stream.current=capture;const active=new MediaRecorder(capture,{mimeType,audioBitsPerSecond:64000});recorder.current=active;
   const chunks:Blob[]=[];let size=0;
   active.ondataavailable=event=>{if(token!==generation.current)return;if(event.data.size){chunks.push(event.data);size+=event.data.size;if(size>4_000_000){discard.current=true;setError('Recording is too large. Please record a shorter message.');stopForFinalization(active);}}};
   active.onerror=(event)=>{if(token!==generation.current)return;generation.current++;discard.current=true;stopDiscardedCapture();release();finish();setError((event as Event & {error?:DOMException}).error?.name==='EncodingError'?'This browser could not encode compatible audio. Try another browser with AAC/MP4 or Opus/OGG recording support.':'Recording failed. Check your microphone and try again.');};
   active.onstop=()=>{
    if(token!==generation.current||finalized.current)return;
    finalized.current=true;endHold();clock.current.pause(performance.now());setSeconds(clock.current.seconds(performance.now()));release();
    if(discard.current){finish();return;}
    if(!size){finish();setError('No audio was captured. Please try again.');return;}
    const type=(active.mimeType||mimeType).split(';')[0].trim().toLowerCase();
    if(!['audio/ogg','audio/webm','audio/mp4'].includes(type)){finish();setError('The browser recorded an unsupported audio format. Please try another browser.');return;}
    const file=new File(chunks,`voice-${Date.now()}.${type==='audio/ogg'?'ogg':type==='audio/webm'?'webm':'m4a'}`,{type});
    if(sendOnStop.current&&!isDisabled.current){finish();onRecorded(file);return;}
    // A duration limit or device interruption must never send a message by itself.
    if(releaseOnly){finish();setError('Recording was interrupted. Hold to record again. Nothing was sent.');return;}
    previewFile.current=file;previewUrl.current=URL.createObjectURL(file);setPreview(previewUrl.current);transition('preview');
   };
   // The waveform reflects microphone samples, not a decorative animation.
   try{const context=new AudioContext();audio.current=context;const meter=context.createAnalyser();meter.fftSize=256;context.createMediaStreamSource(capture).connect(meter);analyser.current=meter;void context.resume().catch(()=>{});}catch{/* Recording still works if visual metering is unavailable. */}
   active.start(250);startPending.current=false;captureStarted.current=performance.now();clock.current.start(performance.now());transition('recording');
   // Losing a headset or microphone keeps the captured file for explicit review.
   const captureEnded=()=>{if(token!==generation.current||active.state==='inactive')return;if(releaseOnly){cancel();setError('Microphone disconnected. Nothing was sent.');return;}sendOnStop.current=false;stopForFinalization(active);};
   capture.getAudioTracks().forEach(track=>track.addEventListener('ended',captureEnded));
   captureEndedCleanup.current=()=>capture.getAudioTracks().forEach(track=>track.removeEventListener('ended',captureEnded));
   timer.current=setInterval(()=>{const elapsed=clock.current.seconds(performance.now());setSeconds(elapsed);draw();if(elapsed>=120&&active.state==='recording'){if(releaseOnly){active.pause();clock.current.pause(performance.now());stream.current?.getAudioTracks().forEach(track=>{track.enabled=false;});transition('paused');}else{sendOnStop.current=false;stopForFinalization(active);}}},100);
  }catch(e){if(token!==generation.current)return;release();finish();setError(e instanceof DOMException&&e.name==='NotAllowedError'?`Microphone access was denied. ${microphoneSettings()}`:'No microphone is available. Check your device and try again.');}
 }
 function togglePause(){
  const active=recorder.current;if(!active)return;
  if(active.state==='recording'){active.pause();clock.current.pause(performance.now());stream.current?.getAudioTracks().forEach(track=>{track.enabled=false;});setSeconds(clock.current.seconds(performance.now()));transition('paused');}
  else if(active.state==='paused'){stream.current?.getAudioTracks().forEach(track=>{track.enabled=true;});active.resume();clock.current.resume(performance.now());transition('recording');}
 }
 function sendRecording(){
  if(isDisabled.current)return;
  if(phaseRef.current==='preview'&&previewFile.current){const file=previewFile.current;clearPreview();finish();onRecorded(file);return;}
  const active=recorder.current;if(!active||active.state==='inactive'||phaseRef.current==='stopping')return;sendOnStop.current=true;stopForFinalization(active);
 }
 function reviewRecording(){
  if(releaseOnly){cancel();return;}
  const active=recorder.current;if(!active||active.state==='inactive'||phaseRef.current==='stopping')return;
  sendOnStop.current=false;stopForFinalization(active);
 }
 const releaseKeyboard=useEffectEvent((event:KeyboardEvent)=>{if(!releaseOnly||!keyboardHeld.current||![' ','Enter'].includes(event.key))return;event.preventDefault();keyboardHeld.current=false;if(phaseRef.current==='starting'||isDisabled.current)cancel();else sendRecording();});
 const interruptForBlur=useEffectEvent(()=>{if(releaseOnly&&phaseRef.current!=='idle')cancel();});
 useEffect(()=>{const keyup=(event:KeyboardEvent)=>releaseKeyboard(event);const blur=()=>interruptForBlur();window.addEventListener('keyup',keyup);window.addEventListener('blur',blur);return()=>{window.removeEventListener('keyup',keyup);window.removeEventListener('blur',blur);};},[]);
 const interruptForVisibility=useEffectEvent(()=>{if(document.visibilityState!=='hidden')return;endHold();if(phaseRef.current==='starting')cancel();else reviewRecording();});
 useEffect(()=>{
  if(typeof document==='undefined')return;
  const hidden=()=>interruptForVisibility();
  document.addEventListener('visibilitychange',hidden);
  return()=>document.removeEventListener('visibilitychange',hidden);
 },[]);
 useEffect(()=>{
  const target=focusIntent.current;if(!target||(target==='mic'&&phase!=='idle'))return;
  host.current?.querySelector<HTMLButtonElement>(target==='mic'?'[data-voice-mic]':'button')?.focus();focusIntent.current=null;
 },[phase]);
 return <div ref={host} className={styles.recorderHost} data-voice-recorder data-active={phase!=='idle'} data-holding={holding} onPointerMove={pointerMove} onPointerUp={pointerEnd} onPointerCancel={pointerInterrupted} onLostPointerCapture={pointerInterrupted}>
  {phase==='idle'?<button data-voice-mic type="button" className={`${composerStyles.send} ${styles.microphone}`} title={releaseOnly?"Hold to record, release to send. Slide left to cancel.":"Hold to record, release to send. Tap for hands-free recording."} aria-label="Voice message" disabled={disabled} onPointerDown={pointerStart} onKeyDown={e=>{if(!releaseOnly||![' ','Enter'].includes(e.key))return;e.preventDefault();if(e.repeat||keyboardHeld.current||disabled)return;keyboardHeld.current=true;focusIntent.current='controls';void start();}} onClick={event=>{if(releaseOnly){event.preventDefault();return;}if(event.detail!==0&&ignorePointerClick.current){ignorePointerClick.current=false;return;}ignorePointerClick.current=false;focusIntent.current='controls';void start();}}><Mic size={25} strokeWidth={2.5}/></button>:<div className={styles.voiceBar} data-phase={phase} data-holding={holding} role="group" aria-label="Voice recording" onKeyDown={e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();cancel();}}}>
   <button type="button" className={styles.voiceControl} aria-label="Delete recording" title="Delete recording" onClick={cancel}><Trash2 size={25} strokeWidth={2.3}/></button>
   <div className={styles.voiceTime}><span className={styles.recordingDot} aria-hidden="true"/><time aria-label="Recording duration" title="Maximum recording: 2 minutes">{Math.floor(seconds/60)}:{String(seconds%60).padStart(2,'0')}</time></div>
   <div className={styles.voiceWave}>{phase==='starting'?<span role="status">Allow microphone access…</span>:phase==='preview'?<AudioMessage key={preview} source={preview} label="Preview recorded voice message" durationSeconds={seconds} variant="preview"/>:<canvas ref={canvas} width={180} height={32} aria-label={phase==='paused'?'Paused audio waveform':'Microphone waveform'}/>}</div>
   {holding&&<><span className={styles.slideHint}><ChevronLeft size={18}/>Slide to cancel</span>{!releaseOnly&&<span className={styles.lockHint} aria-label="Slide up to lock recording"><LockKeyhole size={20}/><ChevronUp size={18}/></span>}<span className={styles.heldMic} aria-hidden="true"><Mic size={27}/></span></>}
   {releaseOnly&&phase==='paused'&&<span role="status">2 minutes reached. Release to send.</span>}
   <span className={styles.srOnly} role="status">{phase==='recording'?'Recording voice message':phase==='paused'?'Recording paused':phase==='preview'?'Recording ready to review and send':phase==='stopping'?'Preparing voice message':''}</span>
   {!releaseOnly&&!holding&&phase!=='preview'&&<button type="button" className={`${styles.voiceControl} ${styles.voicePause}`} disabled={phase==='starting'||phase==='stopping'} aria-label={phase==='paused'?'Resume recording':'Pause recording'} title={phase==='paused'?'Resume recording':'Pause recording'} onClick={togglePause}>{phase==='paused'?<Play size={25} fill="currentColor"/>:<Pause size={26} fill="currentColor"/>}</button>}
   {!releaseOnly&&!holding&&phase!=='preview'&&<button type="button" className={styles.voiceControl} disabled={phase==='starting'||phase==='stopping'} aria-label="Stop and review voice message" title="Stop and review voice message" onClick={reviewRecording}><Square size={22} fill="currentColor"/></button>}
   {!releaseOnly&&!holding&&<button type="button" className={composerStyles.send} disabled={disabled||phase==='starting'||phase==='stopping'} aria-label={phase==='preview'?'Send voice message':'Stop and send voice message'} title={phase==='preview'?'Send voice message':'Stop and send voice message'} onClick={sendRecording}>{phase==='stopping'?<Loader2 size={23} className="animate-spin"/>:<svg width="28" height="28" viewBox="0 0 28 28" fill="currentColor" aria-hidden="true"><path d="M5 4.6a1 1 0 0 1 1.4-.9l19 9.4a1 1 0 0 1 0 1.8l-19 9.4a1 1 0 0 1-1.4-.9v-7l11-2.4L5 11.6Z"/></svg>}</button>}
  </div>}
  {error&&<div role="alert" className={styles.voiceError}><span>{error}</span><button type="button" aria-label="Dismiss recording error" onClick={()=>setError('')}><X size={17}/></button></div>}
 </div>;
}
