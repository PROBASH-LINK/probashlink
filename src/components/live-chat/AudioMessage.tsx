'use client';

import {useEffect, useRef, useState} from 'react';
import {Download, Loader2, Mic, Pause, Play, RotateCw, UserRound} from 'lucide-react';
import {audioWaveform} from '@/lib/live-chat/audio-waveform';
import {audioPlaybackError} from '@/lib/live-chat/audio-playback-error';
import {AudioPlaybackDeadline} from '@/lib/live-chat/audio-playback-deadline';
import styles from './AudioMessage.module.css';

const BAR_COUNT = 40;
const MAX_WAVEFORM_BYTES = 8 * 1024 * 1024;
const MAX_WAVEFORM_SECONDS = 15 * 60;
// Cache only small numeric envelopes, never audio bytes, credentials or object URLs.
const waveformCache = new Map<string, number[]>();
const neutralWaveform = Array<number>(BAR_COUNT).fill(0);

function audioTime(seconds: number) {
  const value = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
  return `${Math.floor(value / 60)}:${String(value % 60).padStart(2, '0')}`;
}

async function readWaveform(source: string, signal: AbortSignal) {
  if (typeof OfflineAudioContext === 'undefined') return null;
  const response = await fetch(source, {credentials: 'same-origin', signal});
  if (!response.ok || !response.body || Number(response.headers.get('content-length')) > MAX_WAVEFORM_BYTES) {
    await response.body?.cancel();
    return null;
  }
  const reader = response.body.getReader(), parts: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const {done, value} = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_WAVEFORM_BYTES) { await reader.cancel(); return null; }
      parts.push(value);
    }
  } finally { reader.releaseLock(); }
  if (signal.aborted || !size) return null;
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const part of parts) { bytes.set(part, offset); offset += part.byteLength; }
  // The decoder has no audio output. The existing <audio> element owns playback.
  const decoder = new OfflineAudioContext(1, 1, 8000);
  const decoded = await decoder.decodeAudioData(bytes.buffer);
  if (signal.aborted || decoded.duration > MAX_WAVEFORM_SECONDS) return null;
  const channels = Array.from({length: Math.min(decoded.numberOfChannels, 2)}, (_, index) => decoded.getChannelData(index));
  return {levels:audioWaveform(channels, BAR_COUNT),duration:decoded.duration};
}

type AudioMessageProps = {
  source: string;
  label: string;
  direction?: 'incoming' | 'outgoing';
  avatarLabel?: string;
  /** A same-origin profile image supplied by the authenticated conversation view. */
  avatarSrc?: string | null;
  durationSeconds?: number;
  /** Compact local recording review inside the composer; never uploads audio. */
  variant?: 'message' | 'preview';
};

/** Playback and waveform reads stay lazy and use the same authenticated media proxy. */
export function AudioMessage({source, label, direction = 'incoming', avatarLabel, avatarSrc, durationSeconds = 0, variant = 'message'}: AudioMessageProps) {
  const audio = useRef<HTMLAudioElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const waveformRequest = useRef<AbortController | null>(null);
  const failureRequest = useRef<AbortController | null>(null);
  const waveformAttempted = useRef(false);
  const interacted = useRef(false);
  const mounted = useRef(true);
  const playAttempt = useRef(0);
  const playPending = useRef(false);
  const playbackExpected = useRef(false);
  const playbackDeadline = useRef(new AudioPlaybackDeadline());
  const mediaEpochRef = useRef(0);
  const ownedMedia = useRef(new WeakSet<HTMLMediaElement>());
  const [mediaEpoch, setMediaEpoch] = useState(0);
  const [playing, setPlaying] = useState(false), [loading, setLoading] = useState(false), [failed, setFailed] = useState(false);
  const [position, setPosition] = useState(0), [duration, setDuration] = useState(Number.isFinite(durationSeconds) && durationSeconds > 0 ? durationSeconds : 0);
  const [rate, setRate] = useState(1), [started, setStarted] = useState(false);
  const [waveform, setWaveform] = useState<number[] | null>(() => waveformCache.get(source) || null);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [failureDetail, setFailureDetail] = useState('');
  const safeAvatar = avatarSrc?.startsWith('/') && !avatarSrc.startsWith('//') && !avatarSrc.includes('\\') ? avatarSrc : null;
  const progress = duration ? Math.min(100, Math.max(0, position / duration * 100)) : 0;

  useEffect(() => {
    mounted.current = true;
    const deadline = playbackDeadline.current;
    const pauseOther = (event: Event) => {
      if (event.target !== audio.current && event.target instanceof HTMLMediaElement && !ownedMedia.current.has(event.target)) {
        playAttempt.current++; playPending.current = false;
        playbackExpected.current = false; playbackDeadline.current.clear();
        audio.current?.pause(); setLoading(false);
      }
    };
    document.addEventListener('play', pauseOther, true);
    return () => {
      mounted.current = false;
      playPending.current = false;
      playbackExpected.current = false;
      deadline.clear();
      document.removeEventListener('play', pauseOther, true);
      waveformRequest.current?.abort();
      failureRequest.current?.abort();
    };
  }, []);

  useEffect(() => {
    // React clears DOM refs before passive unmount cleanup. Capture this exact
    // element so replacement or navigation still stops its playback.
    const element = audio.current;
    if (element) ownedMedia.current.add(element);
    return () => element?.pause();
  }, [mediaEpoch]);

  function clearFailure() {
    failureRequest.current?.abort();
    failureRequest.current = null;
    setFailed(false); setFailureDetail('');
  }

  function reportFailure(code = audio.current?.error?.code || 0) {
    playAttempt.current++; playPending.current = false;
    playbackExpected.current = false; playbackDeadline.current.clear();
    setFailed(true); setPlaying(false); setLoading(false);
    if (failureRequest.current) return;
    const request = new AbortController();
    failureRequest.current = request;
    setFailureDetail(`AUDIO_${[1, 2, 3, 4].includes(code) ? code : 'UNKNOWN'}`);
    const timeout = setTimeout(() => request.abort(), 10_000);
    void audioPlaybackError(source, code, request.signal).then(detail => {
      if (mounted.current && !request.signal.aborted && failureRequest.current === request) setFailureDetail(detail);
    }).finally(() => clearTimeout(timeout));
  }

  function waitForPlayback(attempt: number) {
    playbackDeadline.current.arm(() => {
      if (!mounted.current || attempt !== playAttempt.current || !playbackExpected.current) return;
      playAttempt.current++; playPending.current = false; playbackExpected.current = false;
      failureRequest.current?.abort(); failureRequest.current = null;
      audio.current?.pause();
      // Replacing the timed-out element also isolates late native media events
      // from the next deliberate retry. Nothing calls play() automatically.
      mediaEpochRef.current++;
      setMediaEpoch(mediaEpochRef.current);
      setPlaying(false); setLoading(false); setFailed(true); setFailureDetail('AUDIO_TIMEOUT');
    });
  }

  function currentMedia(element: HTMLAudioElement) {
    return mounted.current && mediaEpoch === mediaEpochRef.current && element === audio.current;
  }

  function loadWaveform(seconds: number) {
    if (!interacted.current || waveform || waveformAttempted.current || !Number.isFinite(seconds) || seconds < 0 || seconds > MAX_WAVEFORM_SECONDS) return;
    waveformAttempted.current = true;
    const request = new AbortController();
    waveformRequest.current = request;
    const timeout = setTimeout(() => request.abort(), 15_000);
    void readWaveform(source, request.signal).then(result => {
      if (!result || !mounted.current || request.signal.aborted) return;
      const {levels,duration:decodedDuration}=result;
      setDuration(previous=>previous||decodedDuration);
      if (waveformCache.size >= 64) waveformCache.delete(waveformCache.keys().next().value!);
      waveformCache.set(source, levels);
      setWaveform(levels);
    }).catch(() => { /* An unavailable waveform never interrupts working audio playback. */ }).finally(() => clearTimeout(timeout));
  }

  // Prepare only visible voice bubbles; never autoplay or load the full history.
  useEffect(() => {
    const element=host.current;
    if(!element||typeof IntersectionObserver==='undefined')return;
    const observer=new IntersectionObserver(entries=>{
      if(!entries.some(entry=>entry.isIntersecting)||document.visibilityState!=='visible')return;
      observer.disconnect();
      // A delayed visibility callback must not reload audio after the user
      // starts playback: load() aborts a pending play and resets active audio.
      if(interacted.current)return;
      interacted.current=true;
      if(audio.current){audio.current.preload='metadata';audio.current.load();}
      loadWaveform(0);
    },{threshold:0.25});
    observer.observe(element);
    return()=>observer.disconnect();
    // The parent keys the player by its authenticated media source.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source]);

  async function togglePlayback() {
    const element = audio.current;
    if (!element) return;
    if (!element.paused || playPending.current) {
      playAttempt.current++; playPending.current = false;
      playbackExpected.current = false; playbackDeadline.current.clear();
      element.pause(); setLoading(false); return;
    }
    const attempt = ++playAttempt.current;
    playPending.current = true;
    playbackExpected.current = true;
    interacted.current = true;
    if (failed) { clearFailure(); element.load(); waveformAttempted.current = false; }
    element.playbackRate = rate;
    setLoading(true);
    waitForPlayback(attempt);
    try {
      await element.play();
      if (mounted.current && attempt === playAttempt.current) loadWaveform(element.duration);
    }
    catch (error) {
      if (!mounted.current || attempt !== playAttempt.current) return;
      if (error instanceof DOMException && error.name === 'AbortError') { playbackExpected.current = false; playbackDeadline.current.clear(); setLoading(false); return; }
      reportFailure(element.error?.code || (error instanceof DOMException && error.name === 'NotSupportedError' ? 4 : 0));
    } finally { if (attempt === playAttempt.current) playPending.current = false; }
  }

  function updateDuration(element: HTMLAudioElement) {
    const value = element.duration;
    if (Number.isFinite(value) && value > 0) { setDuration(value); loadWaveform(value); }
  }

  function changeRate() {
    const next = rate === 1 ? 1.5 : rate === 1.5 ? 2 : 1;
    if (audio.current) audio.current.playbackRate = next;
    setRate(next);
  }

  function seek(value: number) {
    const element = audio.current;
    if (!element || !Number.isFinite(value) || !duration) return;
    const next = Math.min(duration, Math.max(0, value));
    try { element.currentTime = next; setPosition(next); } catch { /* Metadata can be unavailable during a media retry. */ }
  }

  return <div ref={host} className={styles.message} data-direction={direction} data-variant={variant} data-started={started || undefined} data-playing={playing || undefined} role="group" aria-label={label}>
    <audio key={mediaEpoch} ref={audio} src={source} preload="none" aria-label={label}
      onPlay={event => { if (!currentMedia(event.currentTarget) || !playbackExpected.current) { event.currentTarget.pause(); return; } setPlaying(true); setStarted(true); clearFailure(); }}
      onPause={event => { if (!currentMedia(event.currentTarget)) return; playAttempt.current++; playPending.current = false; playbackExpected.current = false; playbackDeadline.current.clear(); setPlaying(false); setLoading(false); }}
      onPlaying={event => { if (!currentMedia(event.currentTarget) || !playbackExpected.current) { event.currentTarget.pause(); return; } playbackDeadline.current.clear(); setLoading(false); }}
      onWaiting={event => { if (!currentMedia(event.currentTarget) || !playbackExpected.current) return; setLoading(true); waitForPlayback(playAttempt.current); }}
      onLoadedMetadata={event => { if (currentMedia(event.currentTarget)) updateDuration(event.currentTarget); }}
      onDurationChange={event => { if (currentMedia(event.currentTarget)) updateDuration(event.currentTarget); }}
      onTimeUpdate={event => { if (currentMedia(event.currentTarget)) setPosition(event.currentTarget.currentTime); }}
      onEnded={event => { if (!currentMedia(event.currentTarget)) return; playAttempt.current++; playPending.current = false; playbackExpected.current = false; playbackDeadline.current.clear(); setPlaying(false); setLoading(false); }}
      onError={event => { if (currentMedia(event.currentTarget)) reportFailure(event.currentTarget.error?.code || 0); }}/>
    <div className={styles.row}>
      <button type="button" className={styles.play} onClick={() => void togglePlayback()} aria-label={failed ? 'Retry voice message' : playing || loading ? 'Pause voice message' : 'Play voice message'} title={failed ? 'Retry voice message' : playing || loading ? 'Pause voice message' : 'Play voice message'} aria-pressed={playing}>
        {failed ? <RotateCw size={24}/> : loading ? <Loader2 size={24} className={styles.loading}/> : playing ? <Pause size={26} fill="currentColor" strokeWidth={0}/> : <Play size={27} fill="currentColor" strokeWidth={0}/>}
      </button>
      <div className={styles.timeline}>
        <div className={styles.waveform} data-sampled={Boolean(waveform)}>
          <div className={styles.bars} aria-hidden="true">
            {(waveform || neutralWaveform).map((level, index) => <i key={index} data-played={index / BAR_COUNT * 100 < progress || undefined} style={{height: `${4 + Math.round(level * 24)}px`}}/>)}
          </div>
          <input type="range" min={0} max={duration || 1} step={0.1} value={Math.min(position, duration || 0)} disabled={!duration || failed}
            aria-label="Seek voice message" aria-valuetext={`${audioTime(position)} of ${audioTime(duration)}`}
            onChange={event => seek(Number(event.target.value))}/>
        </div>
        <div className={styles.details}><time>{duration || position ? audioTime(playing || position ? position : duration) : 'Voice message'}</time></div>
      </div>
      {variant === 'preview' ? <button type="button" className={styles.previewSpeed} onClick={changeRate} aria-label={`Playback speed ${rate} times`} title="Change playback speed">{rate}×</button> : <div className={styles.avatar} title={avatarLabel}>
        {safeAvatar && !avatarFailed ?
          // Native image preserves the authenticated, same-origin profile URL.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={safeAvatar} alt="" loading="lazy" decoding="async" onError={() => setAvatarFailed(true)}/> : <UserRound size={31} strokeWidth={1.3} aria-hidden="true"/>}
        <span className={styles.microphone} aria-hidden="true"><Mic size={18} fill="currentColor" strokeWidth={1.7}/></span>
      </div>}
      {variant !== 'preview' && <button type="button" className={styles.speed} onClick={changeRate} aria-label={`Playback speed ${rate} times`} title="Change playback speed">{rate}×</button>}
    </div>
    {failed && <div className={styles.error} role="alert"><span>{failureDetail==='AUDIO_TIMEOUT'?'Audio loading timed out. Retry or download to listen.':'Could not play audio. Retry or download to listen.'}{failureDetail && <small> ({failureDetail})</small>}</span><a href={source} download aria-label={`Download ${label}`}><Download size={17}/> Download</a></div>}
  </div>;
}
