import {createHash} from 'node:crypto';
import {AccessError, accessFailure} from '@/lib/security/access';
import {privateHeaders, readJson} from '@/lib/security/http';
import {isUuid} from '@/lib/security/policy';
import {paymentLinkService, tokenValid, linkFailure} from '@/lib/takamol/payment-link-server';
import {decodeTakamolInlineFile} from '@/lib/takamol/inline-file';
import {validatePassportReaderBytes} from '@/lib/passport-reader/file-validation';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const maxDisplayBytes = 4 * 1024 * 1024;

export async function POST(request: Request) {
  try {
    const service = paymentLinkService(request), body = await readJson(request, 1024);
    if (Object.keys(body).length !== 1 || !tokenValid(body.token)) throw new AccessError(404, 'PAYMENT_LINK_UNAVAILABLE');
    // The token resolves the job and exact passenger photo on the server.
    // No caller-supplied passport, file ID, path or external URL is accepted.
    const {data: photo, error} = await service.rpc('app_takamol_payment_link_photo', {p_token: body.token});
    if (error) linkFailure(error);
    if (!photo) throw new AccessError(404, 'PAYMENT_PHOTO_UNAVAILABLE');
    if (photo.company !== 'alislah' || photo.kind !== 'photo' || !isUuid(photo.id) || !isUuid(photo.jobId) ||
        !Number.isSafeInteger(photo.passportId) || photo.passportId < 1 ||
        !['image/jpeg', 'image/png', 'image/webp'].includes(photo.mime) ||
        !Number.isSafeInteger(photo.size) || photo.size < 1 || photo.size > 5 * 1024 * 1024 ||
        typeof photo.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(photo.sha256)) throw new AccessError(503, 'INVALID_PAYMENT_PHOTO');
    let bytes: Uint8Array;
    if (photo.storage === 'inline') {
      if (photo.id !== photo.jobId) throw new AccessError(503, 'INVALID_PAYMENT_PHOTO');
      bytes = decodeTakamolInlineFile(photo);
    } else {
      if (photo.storage !== 'private' || photo.bucket !== 'passport-reader-private' || !isUuid(photo.actorId) ||
          photo.path !== `alislah/${photo.actorId}/${photo.id}`) throw new AccessError(503, 'INVALID_PAYMENT_PHOTO');
      const file = await service.storage.from(photo.bucket).download(photo.path);
      if (file.error || !file.data || file.data.size !== photo.size) throw new AccessError(503, 'PAYMENT_PHOTO_UNAVAILABLE');
      bytes = new Uint8Array(await file.data.arrayBuffer());
    }
    if (bytes.length !== photo.size || createHash('sha256').update(bytes).digest('hex') !== photo.sha256) throw new AccessError(409, 'PAYMENT_PHOTO_CHANGED');
    await validatePassportReaderBytes(bytes, {mime_type: photo.mime, byte_size: photo.size});
    let displayBytes = bytes, displayMime = photo.mime;
    if (bytes.length > maxDisplayBytes) {
      // Bound only the display response; hash verification and stored originals stay intact.
      try {
        const sharp = (await import('sharp')).default;
        displayBytes = new Uint8Array(await sharp(bytes, {limitInputPixels: 16000000, failOn: 'error'})
          .rotate().resize({width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true})
          .flatten({background: '#ffffff'}).jpeg({quality: 85, mozjpeg: true}).toBuffer());
        displayMime = 'image/jpeg';
      } catch { throw new AccessError(503, 'PAYMENT_PHOTO_UNAVAILABLE'); }
      if (!displayBytes.length || displayBytes.length > maxDisplayBytes) throw new AccessError(503, 'PAYMENT_PHOTO_UNAVAILABLE');
    }
    // Expiry/revocation and passenger-file binding must still hold after the read.
    const fresh = await service.rpc('app_takamol_payment_link_photo', {p_token: body.token});
    if (fresh.error) linkFailure(fresh.error);
    const fields = ['company', 'kind', 'id', 'jobId', 'passportId', 'storage', 'actorId', 'bucket', 'path', 'mime', 'size', 'sha256'];
    if (!fresh.data || fields.some(key => fresh.data[key] !== photo[key])) throw new AccessError(409, 'PAYMENT_PHOTO_CHANGED');
    return new Response(new Uint8Array(displayBytes), {headers: {
      ...privateHeaders, 'Content-Type': displayMime, 'Content-Disposition': 'inline',
      'Cross-Origin-Resource-Policy': 'same-origin', 'Content-Security-Policy': "sandbox; default-src 'none'",
    }});
  } catch (error) { return accessFailure(error); }
}
