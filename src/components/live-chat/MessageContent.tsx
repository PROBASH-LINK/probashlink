'use client';

import {takamolMessageButtons} from '@/lib/live-chat/template-buttons';
import {memo, useState} from 'react';
import {FileText, Contact, Download, Play, ImageIcon, RotateCw, Loader2, Video} from 'lucide-react';
import {mediaLabel, safeLink, type ChatMessage} from '@/lib/live-chat/messages';
import {documentDetails, mediaDownloadName, mediaSize, mediaTime} from '@/lib/live-chat/media-presentation';
import {MediaViewer} from './MediaViewer';
import {AudioMessage} from './AudioMessage';
import {LocationMessage} from './LocationMessage';
import styles from '@/app/management/dashboard/whatsapp-chat/chat-theme.module.css';
import mediaStyles from './MessageMedia.module.css';

// Messenger can store a Like as an image with sticker metadata in its payload.
const messengerLikeIds = new Set(['369239263222822', '369239343222814', '369239383222810']);
// Legacy AL ISLAH messages retained the CDN URL without the sticker ID.
const messengerLikeAssets = new Set(['39178562_1505197616293642_5411344281094848512_n.png', '851587_369239346556147_162929011_n.png']);
function messengerLike(media: Record<string, unknown>) {
  if (messengerLikeIds.has(String(media.sticker_id))) return true;
  if (typeof media.url === 'string') {
    try {
      const url = new URL(media.url);
      if (url.protocol === 'https:' && url.hostname.endsWith('.fbcdn.net') && url.pathname.startsWith('/v/t39.1997-6/') &&
        messengerLikeAssets.has(url.pathname.split('/').pop() || '')) return true;
    } catch { /* Unrecognized media keeps its existing frame. */ }
  }
  return Array.isArray(media.attachments) && media.attachments.some(attachment => {
    if (!attachment || typeof attachment !== 'object') return false;
    const payload = attachment.payload;
    return payload && typeof payload === 'object' && messengerLikeIds.has(String(payload.sticker_id)) &&
      (typeof media.url !== 'string' || payload.url === media.url);
  });
}

function LinkedText({text}: {text: string}) {
  return <p>{text.split(/(https?:\/\/[^\s<>]+)/g).map((part, i) => {
    const href = /^https?:\/\//.test(part) && safeLink(part);
    return href ? <a key={i} href={href} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">{part}</a> : part;
  })}</p>;
}

export const MessageContent = memo(function MessageContent({message: m,companyMediaUnavailable=false,mediaSource,outgoingAvatarSrc='/images/logo.png'}: {message: ChatMessage;companyMediaUnavailable?:boolean;mediaSource?:string;outgoingAvatarSrc?:string}) {
  const [failed, setFailed] = useState(false), [attempt, setAttempt] = useState(0);
  const [preview, setPreview] = useState(false), [loading, setLoading] = useState(true);
  const type = m.message_type || 'text', media = m.media || {}, label = mediaLabel(m);
  const websiteVoice = type === 'audio' && media.website_voice === true;
  const websiteSource = websiteVoice && typeof media.website_voice_id === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(media.website_voice_id) && mediaSource?.startsWith('/api/live-chat/website-voice?') ? mediaSource : null;
  const medicalDocument = type === 'document' && media.medical_document === true;
  const hasMedia = medicalDocument || (websiteVoice ? Boolean(websiteSource) : (typeof media.id === 'string' && /^\d{5,40}$/.test(media.id)) || (typeof media.url === 'string' && Boolean(safeLink(media.url))));
  if(companyMediaUnavailable&&['audio','voice','image','video','document','sticker'].includes(type))return <p>Media is not connected for this company yet.</p>;
  const base = websiteVoice ? websiteSource || '' : mediaSource || `/api/live-chat/media/${m.id}`;
  const source = `${base}${attempt ? `${base.includes("?")?"&":"?"}attempt=${attempt}` : ""}`;
  const isVisual = ['image', 'sticker', 'video'].includes(type);
  const compactLike = ['image', 'sticker'].includes(type) && messengerLike(media);
  // AI audio keeps its transcript for search and review without repeating it below the player.
  const hideAiVoiceCaption = m.sender_type === 'ai' && type === 'audio';
  const caption = !hideAiVoiceCaption && m.content && !/^\[(image|sticker|audio|voice message|video|document|location|contacts)\]$/i.test(m.content) ? m.content : '';
  const document = documentDetails(label, media);

  return <>
    {type === 'audio' && (hasMedia ? <AudioMessage key={source} source={source} label={label} direction={m.sender_type === 'customer' ? 'incoming' : 'outgoing'} avatarLabel={m.sender_name || undefined} avatarSrc={m.sender_type !== 'customer' ? outgoingAvatarSrc : undefined}/> : <div className={styles.attachment}>Voice message · এই মিডিয়ার নিরাপদ reference পাওয়া যায়নি।</div>)}
    {isVisual && <div className={`${mediaStyles.visualFrame} ${type === 'sticker' ? mediaStyles.stickerFrame : ''} ${compactLike ? mediaStyles.messengerLikeFrame : ''}`}>
      {!hasMedia || failed ? <button type="button" className={mediaStyles.mediaRetry} disabled={!hasMedia} onClick={() => { setFailed(false); setLoading(true); setAttempt(a => a + 1); }} aria-label={`${failed ? 'Retry' : 'Load'} ${label}`}>
        {failed ? <RotateCw size={30}/> : type === 'video' ? <Play size={30}/> : <ImageIcon size={30}/>}
        <span>{label}</span><small>{failed ? 'Could not load media. Tap to retry.' : 'This media is unavailable.'}</small>
      </button> : type === 'video' ? <button type="button" className={mediaStyles.videoButton} aria-label={`Play ${label}`} onClick={() => setPreview(true)}>
        <Video size={76} className={mediaStyles.videoBackdrop} strokeWidth={1}/>
        <span className={mediaStyles.videoPlay}><Play size={30} fill="currentColor" strokeWidth={0}/></span>
        <span className={mediaStyles.videoDetails}><Video size={15}/>{mediaTime(media.duration) || 'Video'}{mediaSize(media.file_size ?? media.size) && <small>{mediaSize(media.file_size ?? media.size)}</small>}</span>
      </button> : <button type="button" className={mediaStyles.imageButton} aria-label={`Open ${label} preview`} onClick={() => setPreview(true)}>
        {/* Authenticated same-origin stream: Next image optimization cannot forward this viewer's session. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={source} alt={label} loading="lazy" decoding="async" onLoad={() => setLoading(false)} onError={() => setFailed(true)}/>
        {loading && <span className={mediaStyles.imageLoading} aria-hidden="true"><Loader2 size={26} className={mediaStyles.loading}/></span>}
      </button>}
    </div>}
    {type === 'document' && <div className={mediaStyles.documentCard}>
      <span className={mediaStyles.documentIcon} data-pdf={document.type === 'PDF' || undefined}><FileText size={33} strokeWidth={1.5}/><b>{document.type === 'Document' ? 'FILE' : document.type}</b></span>
      <span className={mediaStyles.documentText}><strong title={label}>{label}</strong><small>{document.description}</small></span>
      {hasMedia ? <a className={mediaStyles.documentDownload} href={source} download={mediaDownloadName(label)} aria-label={`Download ${label}`} title={`Download ${label}`}><Download size={21}/></a> : <span className={mediaStyles.unavailable}>Unavailable</span>}
    </div>}
    {type === 'location' && <LocationMessage location={media}/>}
    {type === 'contacts' && <div className={styles.attachment}><Contact size={24}/><span>{String(media.contact_name || 'Shared contact')}{typeof media.contact_phone === 'string' && <small>{String(media.contact_phone)}</small>}</span></div>}
    {type === 'template' && <small className={styles.contentLabel}>Template</small>}
    {!['text', 'image', 'sticker', 'video', 'audio', 'document', 'location', 'contacts', 'template', 'interactive', 'button'].includes(type) && <div className={styles.attachment}>Unsupported message · {type}</div>}
    {caption && <LinkedText text={caption}/>}
    {takamolMessageButtons(m).map(b=><a key={b.url} className={mediaStyles.templateButton} href={b.url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">{b.text}</a>)}
    {preview && <MediaViewer source={source} type={type === 'video' ? 'video' : 'image'} label={label} caption={caption} onClose={() => setPreview(false)}/>}
  </>;
});
