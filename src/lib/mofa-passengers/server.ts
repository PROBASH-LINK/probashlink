import 'server-only';
import {createHash} from 'node:crypto';
import {AccessError} from '@/lib/security/access';
import {requireMedicalPaymentActor} from '@/lib/medical-payments/server';
import {passportReaderService} from '@/lib/passport-reader/server';
import {validatePassportReaderBytes} from '@/lib/passport-reader/file-validation';
import {decodeTakamolInlineFile} from '@/lib/takamol/inline-file';
import {isUuid} from '@/lib/security/policy';
import {isSupportedCountry} from '@/lib/finance/country-scope';
import {ownerPilotOrigin} from '@/lib/security/owner-pilot';
import {mofaFields, type MofaPassenger} from './model';
export {mofaDigits} from './model';
export type MofaActor = Awaited<ReturnType<typeof requireMedicalPaymentActor>>;
export function mofaCountry(value: unknown): string {
  if (!isSupportedCountry(value)) throw new AccessError(400, 'INVALID_COUNTRY');
  return value;
}
export function mofaRecordId(value: unknown): number {
  if (typeof value !== 'string' || !/^[1-9]\d{0,15}$/.test(value) || !Number.isSafeInteger(Number(value))) throw new AccessError(400, 'INVALID_MOFA_INPUT');
  return Number(value);
}
export async function mofaCall(actor: MofaActor, name: string, args: Record<string, unknown>) {
  const {data, error} = await actor.supabase.rpc(name, args);
  if (error) {
    const known = ['PASSPORT_NOT_FOUND', 'PASSPORT_CHANGED', 'PASSPORT_AMBIGUOUS', 'MOFA_MANUAL_NOT_ENABLED', 'MOFA_NOT_FOUND', 'MOFA_NOT_READY', 'MOFA_CHANGED', 'MOFA_FIELD_COMPLETED', 'INVALID_MOFA_INPUT', 'REQUEST_CONFLICT', 'WORKFLOW_WRITE_DENIED', 'MEDICAL_PAYMENT_ACCESS_DENIED', 'MASTER_ACCESS_DENIED', 'INVALID_FINGER_UPLOAD', 'FINGER_SCHEDULE_EXISTS', 'FINGER_UPLOAD_EXPIRED', 'FINGER_UPLOAD_RATE_LIMITED', 'FINGER_UPLOAD_CHANGED', 'FINGER_UPLOAD_NOT_FOUND', 'FINGER_UPLOAD_UNVERIFIED', 'FINGER_DOCUMENT_NOT_FOUND'];
    const code = known.includes(error.message) ? error.message : 'MOFA_UNAVAILABLE';
    throw new AccessError(error.code === '42501' ? 403 : error.code === 'PT404' ? 404 : error.code === 'PT409' ? 409 : error.code === '22023' ? 400 : error.code === 'P0429' ? 429 : 503, code);
  }
  return data;
}
const dateOrNull = (v: unknown) => v === null || typeof v === 'string' && Number.isFinite(Date.parse(v));
export function mofaResponse(value: unknown, id: number, country: string): MofaPassenger {
  const v = value as MofaPassenger | null;
  if (!v || v.workflowId !== id || v.country !== country || !Number.isSafeInteger(v.passportId) || v.passportId < 1 ||
    !(v.jobId === null || isUuid(v.jobId)) || typeof v.name !== 'string' || typeof v.passportNo !== 'string' ||
    !(v.staff === null || typeof v.staff === 'string') || typeof v.takamolCompleted !== 'boolean' || typeof v.canEdit !== 'boolean' ||
    v.canEdit && !v.takamolCompleted && v.manualMofa!==true || !Number.isSafeInteger(v.revision) || v.revision < 0 || typeof v.serverTime !== 'string' || !Number.isFinite(Date.parse(v.serverTime)) ||
    !v.identity || v.identity.passportNo !== v.passportNo || v.identity.email !== 'alwafint@gmail.com' ||
    ['firstName', 'lastName', 'dateOfIssue', 'dateOfExpiry', 'placeOfBirth', 'dateOfBirth', 'occupation'].some(k => {
      const x = v.identity[k as keyof typeof v.identity]; return x !== null && (typeof x !== 'string' || x.length > 200);
    }) || !v.fields || mofaFields.some(k => {
      const f = v.fields[k]; return !f || typeof f.value !== 'string' || !/^\d{0,32}$/.test(f.value) || !dateOrNull(f.enteredAt) || !dateOrNull(f.completedAt) || k === 'application' && f.completedAt !== null;
    })) throw new AccessError(503, 'INVALID_MOFA_RESPONSE');
  if(v.manualMofa!==undefined&&typeof v.manualMofa!=='boolean'||v.manualMofa===true&&(!isUuid(v.fingerOwnerId)||v.fingerStorageBucket!=='mofa-finger-documents')||v.manualMofa!==true&&(v.fingerOwnerId!==undefined||v.fingerStorageBucket!==undefined))throw new AccessError(503,'INVALID_MOFA_RESPONSE');
  const expected = `/api/mofa-passengers/${id}/photo?country=${encodeURIComponent(country)}`;
  // SQL returns availability only; the server constructs the single scoped same-origin URL.
  return {...v, canUploadFingerSchedule: false, fingerSchedule: null, photoUrl: (value as MofaPassenger & {photoAvailable?: boolean}).photoAvailable === true ? expected : null};
}
export async function mofaPhoto(actor: MofaActor, id: number, country: string, request: Request, download = false) {
  const d = await mofaCall(actor, 'app_mofa_passenger_photo', {p_id:id, p_country:country});
  if (!d) throw new AccessError(404, 'MOFA_PHOTO_UNAVAILABLE');
  if (d.workflowId !== id || d.country !== country || d.company !== 'alislah' || d.kind !== 'photo' || !Number.isSafeInteger(d.passportId) || d.passportId < 1 || !Number.isSafeInteger(d.size) || d.size < 1 || d.size > 5242880 || !['image/jpeg','image/png','image/webp'].includes(d.mime) || !/^[a-f0-9]{64}$/.test(d.sha256)) throw new AccessError(503, 'INVALID_MOFA_PHOTO');
  let bytes: Uint8Array;
  if (d.storage === 'inline') bytes = decodeTakamolInlineFile(d);
  else {
    if (d.storage !== 'private' || !isUuid(d.id) || !isUuid(d.actorId) || d.bucket !== 'passport-reader-private' || d.path !== `alislah/${d.actorId}/${d.id}`) throw new AccessError(503, 'INVALID_MOFA_PHOTO');
    const stored = await passportReaderService().storage.from(d.bucket).download(d.path);
    if (stored.error || !stored.data || stored.data.size !== d.size) throw new AccessError(503, 'MOFA_PHOTO_UNAVAILABLE');
    bytes = new Uint8Array(await stored.data.arrayBuffer());
    if (createHash('sha256').update(bytes).digest('hex') !== d.sha256) throw new AccessError(409, 'MOFA_PHOTO_CHANGED');
  }
  await validatePassportReaderBytes(bytes, {mime_type:d.mime, byte_size:bytes.length});
  const fresh = await requireMedicalPaymentActor('alislah', request);
  if (fresh.user.id !== actor.user.id) throw new AccessError(403, 'MEDICAL_PAYMENT_ACCESS_DENIED');
  const check = await mofaCall(fresh, 'app_mofa_passenger_photo', {p_id:id, p_country:country});
  if (!check || ['workflowId', 'passportId', 'company', 'country', 'kind', 'id', 'sha256', 'storage', 'mime', 'size', 'path', 'actorId', 'bucket'].some(key => check[key] !== d[key])) throw new AccessError(409, 'MOFA_PHOTO_CHANGED');
  if (d.storage === 'private') {
    const ext = d.mime === 'image/png' ? 'png' : d.mime === 'image/webp' ? 'webp' : 'jpg';
    const signed = await passportReaderService().storage.from(d.bucket).createSignedUrl(d.path,60,download ? {download:`passenger-photo.${ext}`} : undefined);
    if (signed.error || !signed.data) throw new AccessError(503,'MOFA_PHOTO_UNAVAILABLE');
    let url:URL; try {url=new URL(signed.data.signedUrl);} catch {throw new AccessError(503,'INVALID_MOFA_PHOTO');}
    if (url.origin !== ownerPilotOrigin || url.protocol !== 'https:' || url.pathname !== `/storage/v1/object/sign/passport-reader-private/${d.path}` || url.username || url.password || url.hash || !url.searchParams.get('token') || url.searchParams.getAll('token').length !== 1 || [...url.searchParams.keys()].some(k=>!['token','download'].includes(k))) throw new AccessError(503,'INVALID_MOFA_PHOTO');
    return {url:url.toString()};
  }
  let mime = d.mime as string;
  if (bytes.length > 4 * 1024 * 1024) {
    // Legacy inline originals remain unchanged. Bound only this rendered copy so
    // it fits the hosted response limit; private stored files redirect unchanged.
    const sharp = (await import('sharp')).default;
    bytes = new Uint8Array(await sharp(bytes,{limitInputPixels:16000000}).rotate().resize({width:2400,height:2400,fit:'inside',withoutEnlargement:true}).jpeg({quality:90}).toBuffer());
    mime = 'image/jpeg';
    if (bytes.length > 4 * 1024 * 1024) throw new AccessError(503,'MOFA_PHOTO_UNAVAILABLE');
  }
  return {bytes, mime};
}
