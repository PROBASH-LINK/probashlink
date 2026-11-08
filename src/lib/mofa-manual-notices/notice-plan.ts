import manifest from '@/lib/takamol/template-manifest.json';

export const MANUAL_FINGER_TEMPLATE = 'alislah_finger_schedule' as const;
export const MANUAL_FINGER_MAX_BYTES = 4 * 1024 * 1024;
export type ManualFingerNoticeContext = {
  noticeId: string; workflowId: number; contextId: string; companyId: 'alislah';
  passportId: number; name: string; passport: string; fingerDate: string; recipients: string[];
  media: {id: string; kind: 'finger_schedule'; bucket: 'mofa-finger-documents'; path: string; size: number; sha256: string; mime: 'application/pdf'};
};
const uuid = (s: unknown): s is string => typeof s === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(s);
const text = (s: unknown, max: number): s is string => typeof s === 'string' && s.trim() === s && s.length > 0 && s.length <= max && !/[\u0000-\u001f\u007f<>]/.test(s);
// SQL btrim() normalizes the outgoing name without changing the source identity.
// Keep its ASCII-space semantics so accepted legacy Unicode names stay sendable.
const name = (s: unknown): s is string => typeof s === 'string' && s.replace(/^ +| +$/g, '') === s && s.length > 0 && Array.from(s).length <= 300 && !/[\u0000-\u001f\u007f<>]/.test(s);
const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
export const manualFingerPhone = (s: unknown): s is string => typeof s === 'string' && /^[1-9]\d{7,14}$/.test(s);
export function manualFingerDate(value: unknown): string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000-')) throw Error('INVALID_MANUAL_FINGER_DATE');
  const d = new Date(value + 'T00:00:00Z');
  if (!Number.isFinite(d.valueOf()) || d.toISOString().slice(0, 10) !== value) throw Error('INVALID_MANUAL_FINGER_DATE');
  return `${value.slice(8, 10)}/${value.slice(5, 7)}/${value.slice(0, 4)}`;
}
export function validateManualFingerNoticeContext(value: unknown, noticeId: string): ManualFingerNoticeContext {
  if (!record(value) || !uuid(noticeId) || value.noticeId !== noticeId || value.companyId !== 'alislah' ||
      !uuid(value.contextId) || !Number.isSafeInteger(value.workflowId) || Number(value.workflowId) < 1 ||
      !Number.isSafeInteger(value.passportId) || Number(value.passportId) < 1 ||
      !name(value.name) || !text(value.passport, 32) || !/^[A-Z0-9-]+$/.test(value.passport) ||
      !Array.isArray(value.recipients) || value.recipients.length > 2 || !value.recipients.every(manualFingerPhone) || new Set(value.recipients).size !== value.recipients.length)
    throw Error('INVALID_MANUAL_FINGER_CONTEXT');
  manualFingerDate(value.fingerDate);
  const m = value.media;
  if (!record(m) || !uuid(m.id) || m.kind !== 'finger_schedule' || m.bucket !== 'mofa-finger-documents' ||
      m.path !== `alislah/${value.contextId}/${m.id}` || m.mime !== 'application/pdf' ||
      typeof m.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(m.sha256) ||
      !Number.isSafeInteger(m.size) || Number(m.size) < 1 || Number(m.size) > MANUAL_FINGER_MAX_BYTES)
    throw Error('INVALID_MANUAL_FINGER_MEDIA_SCOPE');
  return value as ManualFingerNoticeContext;
}
export function sameManualFingerNotice(a: ManualFingerNoticeContext, b: ManualFingerNoticeContext) {
  return ['noticeId', 'workflowId', 'contextId', 'companyId', 'passportId', 'name', 'passport', 'fingerDate']
    .every(k => a[k as keyof ManualFingerNoticeContext] === b[k as keyof ManualFingerNoticeContext]) &&
    ['id', 'kind', 'bucket', 'path', 'size', 'sha256', 'mime'].every(k => a.media[k as keyof ManualFingerNoticeContext['media']] === b.media[k as keyof ManualFingerNoticeContext['media']]);
}
export function buildManualFingerNoticePlan(context: ManualFingerNoticeContext, phone: string, mediaId: string) {
  const n = validateManualFingerNoticeContext(context, context.noticeId);
  if (!manualFingerPhone(phone) || !n.recipients.includes(phone)) throw Error('MANUAL_FINGER_RECIPIENT_SCOPE');
  if (!/^\d{5,40}$/.test(mediaId)) throw Error('INVALID_MANUAL_FINGER_META_MEDIA');
  // Independent workflow ownership; no invented completed Takamol job.
  // Audience is absent so passenger and staff sharing a number receive one copy.
  const key = `mofa-finger:alislah:${n.passportId}:${n.contextId}:${n.media.id}:${phone}`;
  const values = [n.name, n.passport, manualFingerDate(n.fingerDate)];
  const payload = {messaging_product: 'whatsapp', recipient_type: 'individual', to: phone, type: 'template', template: {
    name: MANUAL_FINGER_TEMPLATE, language: {code: 'bn'}, components: [
      {type: 'header', parameters: [{type: 'document', document: {id: mediaId, filename: 'finger-schedule.pdf'}}]},
      {type: 'body', parameters: values.map(value => ({type: 'text', text: value}))},
    ],
  }};
  return {key, payload};
}
export function manualFingerInboxSnapshot(payload: ReturnType<typeof buildManualFingerNoticePlan>['payload']) {
  const t = payload.template;
  if (t.name !== MANUAL_FINGER_TEMPLATE || t.language.code !== 'bn' || t.components.length !== 2) throw Error('INVALID_MANUAL_FINGER_SNAPSHOT');
  const header = t.components.find(c => c.type === 'header')?.parameters;
  const body = t.components.find(c => c.type === 'body')?.parameters;
  if (!header || header.length !== 1 || !body || body.length !== 3) throw Error('INVALID_MANUAL_FINGER_SNAPSHOT');
  const document = 'document' in header[0] ? header[0].document : null;
  const values = body.map(p => 'text' in p ? p.text : null);
  if (!document || document.filename !== 'finger-schedule.pdf' || !/^\d{5,40}$/.test(document.id) || values.some(v => typeof v !== 'string')) throw Error('INVALID_MANUAL_FINGER_SNAPSHOT');
  const content = manifest[MANUAL_FINGER_TEMPLATE].components.filter(c => c.type === 'BODY' || c.type === 'FOOTER').map(c => ('text' in c ? c.text ?? '' : '').replace(/\{\{(\d+)\}\}/g, (_, i) => {
    const v = values[Number(i) - 1]; if (typeof v !== 'string') throw Error('INVALID_MANUAL_FINGER_SNAPSHOT'); return v;
  })).join('\n\n');
  return {content, messageType: 'document', media: {id: document.id, mime_type: 'application/pdf', filename: document.filename, mofa_manual_template: MANUAL_FINGER_TEMPLATE}, buttons: []};
}
