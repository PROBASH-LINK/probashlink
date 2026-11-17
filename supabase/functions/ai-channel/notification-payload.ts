import {legacyMediaReference,legacyAuthenticatedMediaUrl} from './legacy-media-reference.ts';
/** Shared validation for server producers and the Meta worker. No credentials here. */
export type RichNotification = {
  text: string;
  media?: { type: 'image' | 'document'; source: string; filename?: string };
};
export function validateNotificationPayload(value: unknown, storageOrigin: string): RichNotification {
  if (!value || typeof value !== 'object') throw Error('INVALID_NOTIFICATION');
  const p = value as RichNotification;
  if (typeof p.text !== 'string' || p.text.length > 16000 || /[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(p.text) || (!p.text.trim() && !p.media)) throw Error('INVALID_NOTIFICATION');
  if (!p.media) return { text: p.text.trim() };
  const { type, source, filename } = p.media;
  if (!['image', 'document'].includes(type) || typeof source !== 'string') throw Error('INVALID_NOTIFICATION_MEDIA');
  if (source.startsWith('data:')) {
    const match = /^data:(image\/(?:png|jpeg)|application\/pdf);base64,([A-Za-z0-9+/]*={0,2})$/.exec(source);
    if (!match || source.length > 7_000_000 || !match[2] || (type === 'image') !== match[1].startsWith('image/')) throw Error('INVALID_NOTIFICATION_MEDIA');
  } else {
    const legacy=legacyMediaReference(source);
    if(legacy){legacyAuthenticatedMediaUrl(legacy,storageOrigin);}else{
    const url = new URL(source);
    if (url.origin !== new URL(storageOrigin).origin || url.protocol !== 'https:' || url.username || url.password || url.hash ||
      !/^\/storage\/v1\/object\/(?:public|sign)\/(?:passports|documents)\//.test(url.pathname)) throw Error('UNTRUSTED_NOTIFICATION_MEDIA');
    }
  }
  if (filename !== undefined && (typeof filename !== 'string' || filename.length > 150 || /[\x00-\x1f/\\]/.test(filename))) throw Error('INVALID_FILENAME');
  return { text: p.text.trim(), media: { type, source, ...(filename ? { filename } : {}) } };
}
export function notificationParts(payload: RichNotification): RichNotification[] {
  // One bounded body parameter per template. Preserve every character across parts.
  const chars = Array.from(payload.text);
  const result: RichNotification[] = [];
  do {
    const text = chars.splice(0, 800).join('');
    result.push({ text: text || 'AL ISLAH document update.', ...(result.length === 0 && payload.media ? { media: payload.media } : {}) });
  } while (chars.length);
  return result;
}
export function richTemplateBody(kind: string) {
  const introductions: Record<string, string> = {
    lead_alert: 'A new AL ISLAH lead has been assigned to you.',
    followup: 'A reminder about your scheduled AL ISLAH follow-ups.',
    report: 'Your AL ISLAH operations report is ready.',
    receipt: 'An update about your AL ISLAH receipt or registration.',
    workflow: 'An update about your assigned AL ISLAH work or application.',
  };
  if (!introductions[kind]) throw Error('INVALID_NOTIFICATION_KIND');
  return `${introductions[kind]}\n{{1}}\nPlease review this update in your workspace or contact your assigned AL ISLAH representative.`;
}
export function richTemplateName(kind: string, media?: RichNotification['media']) {
  if (!['lead_alert', 'followup', 'report', 'receipt', 'workflow'].includes(kind)) throw Error('INVALID_NOTIFICATION_KIND');
  return `alislah_${kind}_${media?.type || 'text'}_v2`;
}

/** Template variables are single-line; keep source formatting in the ledger/media. */
export function templateParameterText(text: string) { return text.replace(/\s+/g, " ").trim(); }

export function approvedRichTemplate(value: unknown, kind: string, mediaType?: 'image'|'document') {
  if (!value || typeof value !== 'object') return false;
  const t = value as {name?: string;status?: string;category?: string;language?: string;components?: {type?: string;text?: string;format?: string}[]};
  const name = richTemplateName(kind, mediaType ? {type:mediaType,source:''} : undefined);
  return t.name === name && t.status === 'APPROVED' && t.category === 'UTILITY' && t.language === 'en_US'
    && Array.isArray(t.components) && t.components.length === (mediaType ? 2 : 1)
    && t.components.find(c=>c.type==='BODY')?.text === richTemplateBody(kind)
    && (mediaType ? t.components.find(c=>c.type==='HEADER')?.format === mediaType.toUpperCase() : !t.components.some(c=>c.type==='HEADER'));
}






