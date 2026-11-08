import manifest from './notice-template-manifest.json';

export type VisaNoticeContext = {
  noticeId: string; issuanceId: string; memberId: string; companyId: 'alislah';
  passportId: number; name: string; passport: string; issueDate: string; recipients: string[];
  media: {id: string; kind: 'visa'; bucket: 'okala-visa-documents'; path: string; size: number; sha256: string; mime: 'application/pdf'};
};
const uuid = (s: unknown): s is string => typeof s === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(s);
const text = (s: unknown, max: number): s is string => typeof s === 'string' && s.trim() === s && s.length > 0 && s.length <= max && !/[\u0000-\u001f\u007f<>]/.test(s);
const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
export const visaPhone = (s: unknown): s is string => typeof s === 'string' && /^[1-9]\d{7,14}$/.test(s);
export function visaDate(value: unknown): string {
  if (typeof value !== 'string' || !/^20\d{2}-\d{2}-\d{2}$/.test(value)) throw Error('INVALID_VISA_DATE');
  const d = new Date(value + 'T00:00:00Z');
  if (!Number.isFinite(d.valueOf()) || d.toISOString().slice(0, 10) !== value) throw Error('INVALID_VISA_DATE');
  return `${value.slice(8, 10)}/${value.slice(5, 7)}/${value.slice(0, 4)}`;
}
export function validateVisaNoticeContext(value: unknown, noticeId: string): VisaNoticeContext {
  if (!record(value) || !uuid(noticeId) || value.noticeId !== noticeId || value.companyId !== 'alislah' ||
      !uuid(value.issuanceId) || !uuid(value.memberId) || !Number.isSafeInteger(value.passportId) || Number(value.passportId) < 1 ||
      !text(value.name, 200) || !text(value.passport, 32) || !/^[A-Z0-9-]+$/.test(value.passport) ||
      !Array.isArray(value.recipients) || value.recipients.length > 2 || !value.recipients.every(visaPhone) || new Set(value.recipients).size !== value.recipients.length)
    throw Error('INVALID_VISA_NOTICE_CONTEXT');
  visaDate(value.issueDate);
  const m = value.media;
  if (!record(m) || !uuid(m.id) || m.kind !== 'visa' || m.bucket !== 'okala-visa-documents' ||
      m.path !== `alislah/${value.issuanceId}/${m.id}` || m.mime !== 'application/pdf' ||
      typeof m.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(m.sha256) ||
      !Number.isSafeInteger(m.size) || Number(m.size) < 1 || Number(m.size) > 10 * 1024 * 1024)
    throw Error('INVALID_VISA_MEDIA_SCOPE');
  return value as VisaNoticeContext;
}
export function sameVisaNotice(a: VisaNoticeContext, b: VisaNoticeContext) {
  return ['noticeId', 'issuanceId', 'memberId', 'companyId', 'passportId', 'name', 'passport', 'issueDate']
    .every(k => a[k as keyof VisaNoticeContext] === b[k as keyof VisaNoticeContext]) &&
    ['id', 'kind', 'bucket', 'path', 'size', 'sha256', 'mime'].every(k => a.media[k as keyof VisaNoticeContext['media']] === b.media[k as keyof VisaNoticeContext['media']]);
}
export function buildVisaNoticePlan(context: VisaNoticeContext, phone: string, mediaId: string) {
  const n = validateVisaNoticeContext(context, context.noticeId);
  if (!visaPhone(phone) || !n.recipients.includes(phone)) throw Error('VISA_RECIPIENT_SCOPE');
  if (!/^\d{5,40}$/.test(mediaId)) throw Error('INVALID_VISA_META_MEDIA');
  // Audience is intentionally absent: a passenger and staff sharing a phone receive one copy.
  const key = `visa-issued:alislah:${n.passportId}:${n.issuanceId}:${n.media.id}:${phone}`;
  const values = [n.name, n.passport, visaDate(n.issueDate)];
  const payload = {messaging_product: 'whatsapp', recipient_type: 'individual', to: phone, type: 'template', template: {
    name: manifest.name, language: {code: 'bn'}, components: [
      {type: 'header', parameters: [{type: 'document', document: {id: mediaId, filename: 'visa.pdf'}}]},
      {type: 'body', parameters: values.map(value => ({type: 'text', text: value}))},
    ],
  }};
  return {key, payload};
}
export function visaInboxSnapshot(payload: ReturnType<typeof buildVisaNoticePlan>['payload']) {
  const t = payload.template;
  if (t.name !== manifest.name || t.language.code !== 'bn' || t.components.length !== 2) throw Error('INVALID_VISA_SNAPSHOT');
  const header = t.components.find(c => c.type === 'header')?.parameters;
  const body = t.components.find(c => c.type === 'body')?.parameters;
  if (!header || header.length !== 1 || !body || body.length !== 3) throw Error('INVALID_VISA_SNAPSHOT');
  const document = 'document' in header[0] ? header[0].document : null;
  const values = body.map(p => 'text' in p ? p.text : null);
  if (!document || document.filename !== 'visa.pdf' || !/^\d{5,40}$/.test(document.id) || values.some(v => typeof v !== 'string')) throw Error('INVALID_VISA_SNAPSHOT');
  const content = manifest.components.filter(c => c.type === 'BODY' || c.type === 'FOOTER').map(c => (c.text ?? '').replace(/\{\{(\d+)\}\}/g, (_, i) => {
    const v = values[Number(i) - 1]; if (typeof v !== 'string') throw Error('INVALID_VISA_SNAPSHOT'); return v;
  })).join('\n\n');
  return {content, messageType: 'document', media: {id: document.id, mime_type: 'application/pdf', filename: document.filename, visa_template: manifest.name}, buttons: []};
}
