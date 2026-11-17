'use client';

import {useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent} from 'react';
import {Download, Minus, Plus, RotateCw, X, Loader2, ImageIcon, Video, Maximize, Copy, Check} from 'lucide-react';
import {clampMediaPan, clampMediaZoom, mediaDownloadName, mediaImageBounds} from '@/lib/live-chat/media-presentation';
import styles from './MessageMedia.module.css';

/** Native modal contains focus and keeps authenticated media inside the current staff session. */
export function MediaViewer({source, label, caption, type = 'image', onClose}: {source: string; label: string; caption: string; type?: 'image' | 'video'; onClose: () => void}) {
  const dialog = useRef<HTMLDialogElement>(null), canvas = useRef<HTMLDivElement>(null), imageFrame = useRef<HTMLDivElement>(null), video = useRef<HTMLVideoElement>(null);
  const drag = useRef<{pointer: number; x: number; y: number; startX: number; startY: number} | null>(null);
  const [zoom, setZoom] = useState(1), [rotation, setRotation] = useState(0), [pan, setPan] = useState({x: 0, y: 0});
  const [failed, setFailed] = useState(false), [attempt, setAttempt] = useState(0), [loading, setLoading] = useState(true), [dragging, setDragging] = useState(false);
  const [copied, setCopied] = useState(false), [copyError, setCopyError] = useState(false);
  const [frameSize, setFrameSize] = useState({width: 0, height: 0});
  const sourceWithRetry = attempt === 0 ? source : `${source}${source.includes('?') ? '&' : '?'}viewer=${attempt}`;
  const bindVideo = useCallback((player: HTMLVideoElement | null) => {if(video.current !== player) video.current?.pause(); video.current=player;}, []);
  const downloadName = mediaDownloadName(label), imageSize = mediaImageBounds(frameSize.width, frameSize.height, rotation);
  useEffect(() => {
    const element = dialog.current, player = video.current;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    element?.showModal();
    return () => { player?.pause(); element?.close(); if (previous?.isConnected) previous.focus({preventScroll: true}); };
  }, []);
  useEffect(() => {
    const frame = imageFrame.current;
    if (!frame || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(entries => {
      const {width, height} = entries[0].contentRect;
      setFrameSize(current => current.width === width && current.height === height ? current : {width, height});
    });
    observer.observe(frame);
    return () => observer.disconnect();
  }, [failed]);

  function changeZoom(value: number) {
    const next = clampMediaZoom(value), bounds = canvas.current?.getBoundingClientRect();
    setZoom(next); setPan(current => clampMediaPan(current.x, current.y, next, bounds?.width || 0, bounds?.height || 0));
  }
  function movePan(x: number, y: number) {
    const bounds = canvas.current?.getBoundingClientRect();
    setPan(clampMediaPan(x, y, zoom, bounds?.width || 0, bounds?.height || 0));
  }
  function startDrag(event: PointerEvent<HTMLDivElement>) {
    if (type !== 'image' || zoom <= 1 || event.button !== 0) return;
    drag.current = {pointer: event.pointerId, x: event.clientX, y: event.clientY, startX: pan.x, startY: pan.y};
    event.currentTarget.setPointerCapture(event.pointerId); setDragging(true);
  }
  function stopDrag(event: PointerEvent<HTMLDivElement>) {
    if (drag.current?.pointer !== event.pointerId) return;
    drag.current = null; setDragging(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  }
  function handleKey(event: KeyboardEvent<HTMLDialogElement>) {
    event.stopPropagation();
    if (type !== 'image' || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === '+' || event.key === '=') { event.preventDefault(); changeZoom(zoom + .5); }
    else if (event.key === '-') { event.preventDefault(); changeZoom(zoom - .5); }
    else if (event.key === '0') { event.preventDefault(); changeZoom(1); }
    else if (zoom > 1 && ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) {
      event.preventDefault(); movePan(pan.x + (event.key === 'ArrowLeft' ? 60 : event.key === 'ArrowRight' ? -60 : 0), pan.y + (event.key === 'ArrowUp' ? 60 : event.key === 'ArrowDown' ? -60 : 0));
    }
  }
  function retry() { setFailed(false); setLoading(true); setAttempt(value => value + 1); }
  async function copyCaption() {
    try { await navigator.clipboard.writeText(caption); setCopied(true); setCopyError(false); }
    catch { setCopyError(true); }
  }
  function fullscreenVideo() {
    const player = video.current as (HTMLVideoElement & {webkitEnterFullscreen?: () => void}) | null;
    if (player?.requestFullscreen) void player.requestFullscreen().catch(() => undefined);
    else if (player?.webkitEnterFullscreen) player.webkitEnterFullscreen();
  }

  return <dialog ref={dialog} className={styles.viewer} aria-label={`Media preview: ${label}`} onCancel={event => { event.preventDefault(); event.stopPropagation(); onClose(); }} onKeyDown={handleKey}>
    <header className={styles.viewerHeader}>
      <span className={styles.viewerIdentity}>{type === 'video' ? <Video size={24}/> : <ImageIcon size={24}/>}<span><strong title={label}>{label}</strong><small>{type === 'video' ? 'Video' : 'Photo'} · Live Chat</small></span></span>
      <div className={styles.viewerActions}>
        {type === 'image' && <>
          <button type="button" aria-label="Zoom out" title="Zoom out (−)" disabled={zoom <= 1} onClick={() => changeZoom(zoom - .5)}><Minus size={21}/></button>
          <button type="button" className={styles.zoomValue} aria-label="Reset image zoom" title="Reset zoom (0)" onClick={() => changeZoom(1)}>{Math.round(zoom * 100)}%</button>
          <button type="button" aria-label="Zoom in" title="Zoom in (+)" disabled={zoom >= 4} onClick={() => changeZoom(zoom + .5)}><Plus size={21}/></button>
          <button type="button" aria-label="Rotate image" title="Rotate image" onClick={() => { setRotation(value => (value + 90) % 360); setPan({x: 0, y: 0}); }}><RotateCw size={21}/></button>
        </>}
        {type === 'video' && <button type="button" aria-label="Fullscreen video" title="Fullscreen video" onClick={fullscreenVideo}><Maximize size={21}/></button>}
        <a href={source} download={downloadName} aria-label={`Download ${label}`} title="Download"><Download size={21}/></a>
        <button type="button" autoFocus aria-label="Close media preview" title="Close (Esc)" onClick={onClose}><X size={25}/></button>
      </div>
    </header>
    <div ref={canvas} className={styles.viewerCanvas} data-zoomed={zoom > 1 || undefined} data-dragging={dragging || undefined}
      onPointerDown={startDrag} onPointerMove={event => { const current = drag.current; if (current?.pointer === event.pointerId) movePan(current.startX + event.clientX - current.x, current.startY + event.clientY - current.y); }} onPointerUp={stopDrag} onPointerCancel={stopDrag} onLostPointerCapture={() => { drag.current = null; setDragging(false); }}>
      {failed ? <div className={styles.viewerFailure} role="status"><ImageIcon size={42}/><p>{type === 'video' ? 'Could not play this video.' : 'Could not load this photo.'}</p><button type="button" onClick={retry}><RotateCw size={17}/>Try again</button><a href={source} download={downloadName}>Download {type === 'video' ? 'video' : 'photo'}</a></div> : <>
        {type === 'video' ? <video key={sourceWithRetry} ref={bindVideo} src={sourceWithRetry} className={styles.viewerVideo} controls autoPlay playsInline preload="metadata" aria-label={label} onLoadedData={() => setLoading(false)} onPlaying={() => setLoading(false)} onWaiting={() => setLoading(true)} onCanPlay={() => setLoading(false)} onError={() => { setFailed(true); setLoading(false); }}/>
          : <div ref={imageFrame} className={styles.viewerImage} style={{transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`}}>
            {/* Native authenticated media; never send private image references to a public optimizer. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={sourceWithRetry} alt={label} draggable={false} decoding="async" style={{transform: `rotate(${rotation}deg)`, ...(imageSize.width && imageSize.height ? imageSize : {})}} onLoad={() => setLoading(false)} onError={() => { setFailed(true); setLoading(false); }} onDoubleClick={() => changeZoom(zoom === 1 ? 2 : 1)}/>
          </div>}
        {loading && <span className={styles.viewerLoading} role="status" aria-label="Loading media"><Loader2 size={36} className={styles.loading}/></span>}
      </>}
    </div>
    {caption && <div className={styles.viewerCaption}><p>{caption}</p><button type="button" aria-label={copied ? 'Caption copied' : 'Copy caption'} title={copied ? 'Copied' : 'Copy caption'} onClick={() => void copyCaption()}>{copied ? <Check size={18}/> : <Copy size={18}/>}</button>{copyError && <small role="status">Could not copy. Select the caption to copy it.</small>}</div>}
    {type === 'image' && <p className={styles.viewerHint}>Double-click to zoom{zoom > 1 ? ' · Drag to move' : ''}</p>}
  </dialog>;
}
