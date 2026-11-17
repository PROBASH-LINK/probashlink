import 'server-only';
import { AccessError } from '@/lib/security/access';
import { readBody } from '@/lib/security/http';
import { TEACHING_UPLOAD_MAX_BYTES, TEACHING_UPLOAD_MAX_PDF_PAGES, type TeachingUploadExtraction, type TeachingUploadMime } from './teaching-upload';
import { teachingUploadPdfPages } from './teaching-upload-pdf';

export type TeachingUploadFile = { bytes: Uint8Array; source: TeachingUploadExtraction['source'] };
const maxPixels = 16_000_000;
const maxDimension = 8192;
const invalid = () => new AccessError(422, 'TEACHING_UPLOAD_INVALID_FILE');
const same = (bytes: Uint8Array, offset: number, expected: number[]) => expected.every((value, index) => bytes[offset + index] === value);
const u32 = (bytes: Uint8Array, offset: number) => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(offset);
const u16 = (bytes: Uint8Array, offset: number) => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint16(offset);
function dimensions(width: number, height: number) {
  if (!width || !height || width > maxDimension || height > maxDimension || width * height > maxPixels) throw new AccessError(422, 'TEACHING_UPLOAD_IMAGE_DIMENSIONS');
}
const crcTable = Array.from({ length: 256 }, (_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit++) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  return value >>> 0;
});
function crc32(bytes: Uint8Array, start: number, end: number) {
  let value = 0xffffffff;
  for (let index = start; index < end; index++) value = crcTable[(value ^ bytes[index]) & 255] ^ (value >>> 8);
  return (value ^ 0xffffffff) >>> 0;
}
function validatePng(bytes: Uint8Array) {
  if (bytes.length < 57 || !same(bytes, 0, [137, 80, 78, 71, 13, 10, 26, 10])) throw invalid();
  let offset = 8; let chunks = 0; let imageData = false; let ended = false;
  while (offset + 12 <= bytes.length && ++chunks <= 4096) {
    const size = u32(bytes, offset); const end = offset + 12 + size;
    if (end > bytes.length) throw invalid();
    const type = String.fromCharCode(...bytes.subarray(offset + 4, offset + 8));
    if (!/^[A-Za-z]{4}$/.test(type) || crc32(bytes, offset + 4, end - 4) !== u32(bytes, end - 4)) throw invalid();
    if (chunks === 1) {
      if (type !== 'IHDR' || size !== 13) throw invalid();
      dimensions(u32(bytes, offset + 8), u32(bytes, offset + 12));
      const depths: Record<number, number[]> = { 0: [1, 2, 4, 8, 16], 2: [8, 16], 3: [1, 2, 4, 8], 4: [8, 16], 6: [8, 16] };
      if (!depths[bytes[offset + 17]]?.includes(bytes[offset + 16]) || bytes[offset + 18] !== 0 || bytes[offset + 19] !== 0 || bytes[offset + 20] > 1) throw invalid();
    } else if (type === 'IHDR') throw invalid();
    if (type === 'IDAT' && size > 0) imageData = true;
    if (type === 'IEND') { if (size !== 0 || end !== bytes.length || !imageData) throw invalid(); ended = true; break; }
    offset = end;
  }
  if (!ended) throw invalid();
}
function validateJpeg(bytes: Uint8Array) {
  if (bytes.length < 32 || !same(bytes, 0, [255, 216, 255]) || !same(bytes, bytes.length - 2, [255, 217])) throw invalid();
  let offset = 2; let segments = 0; let frame = false;
  while (offset + 4 <= bytes.length && ++segments <= 4096) {
    if (bytes[offset++] !== 255) throw invalid();
    while (bytes[offset] === 255) offset++;
    const marker = bytes[offset++];
    if (!marker || marker === 216 || marker === 217 || (marker >= 208 && marker <= 215) || offset + 2 > bytes.length) throw invalid();
    const size = u16(bytes, offset);
    if (size < 2 || offset + size > bytes.length - 2) throw invalid();
    if ([192, 193, 194].includes(marker)) {
      if (frame || size < 11 || bytes[offset + 2] !== 8) throw invalid();
      const components = bytes[offset + 7];
      if (![1, 3, 4].includes(components) || size !== 8 + 3 * components) throw invalid();
      dimensions(u16(bytes, offset + 5), u16(bytes, offset + 3)); frame = true;
    } else if (marker >= 192 && marker <= 207 && ![196, 200, 204].includes(marker)) throw invalid();
    if (marker === 218) {
      const components = bytes[offset + 2];
      if (!frame || ![1, 2, 3, 4].includes(components) || size !== 6 + 2 * components || offset + size >= bytes.length - 2) throw invalid();
      return;
    }
    offset += size;
  }
  throw invalid();
}

export async function validateTeachingUpload(bytes: Uint8Array, mime: string, name: string): Promise<TeachingUploadFile> {
  if (!bytes.length) throw invalid();
  if (bytes.length > TEACHING_UPLOAD_MAX_BYTES) throw new AccessError(413, 'TEACHING_UPLOAD_TOO_LARGE');
  const extension = name.split('.').pop()?.toLowerCase();
  if (!mime || mime === 'application/octet-stream') mime = extension === 'pdf' ? 'application/pdf' : extension === 'png' ? 'image/png' : extension === 'jpg' || extension === 'jpeg' ? 'image/jpeg' : '';
  let pageCount = 1;
  if (mime === 'image/png' && extension === 'png') validatePng(bytes);
  else if (mime === 'image/jpeg' && (extension === 'jpg' || extension === 'jpeg')) validateJpeg(bytes);
  else if (mime === 'application/pdf' && extension === 'pdf') {
    const header = new TextDecoder('ascii').decode(bytes.subarray(0, 9));
    const tail = new TextDecoder('ascii').decode(bytes.subarray(Math.max(0, bytes.length - 1024)));
    if (!/^%PDF-(?:1\.[0-7]|2\.0)[\r\n]/.test(header) || !/%%EOF[\x00\t\n\f\r ]*$/.test(tail)) throw invalid();
    pageCount = await teachingUploadPdfPages(bytes);
    if (pageCount < 1 || pageCount > TEACHING_UPLOAD_MAX_PDF_PAGES) throw new AccessError(422, 'TEACHING_UPLOAD_PAGE_LIMIT');
  } else throw new AccessError(415, 'TEACHING_UPLOAD_FORMAT');
  const safeName = name.split(/[\\/]/).pop()?.replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 160) || 'uploaded-file';
  return { bytes, source: { name: safeName, mimeType: mime as TeachingUploadMime, pageCount } };
}

/** Must only be called after owner auth and entering the shared rate limiter. */
export async function readTeachingUpload(request: Request): Promise<TeachingUploadFile> {
  const contentType = request.headers.get('content-type') || '';
  if (!/^multipart\/form-data\s*;/i.test(contentType) || contentType.length > 256) throw new AccessError(415, 'TEACHING_UPLOAD_MULTIPART_REQUIRED');
  let form: FormData;
  try {
    const body = await readBody(request, TEACHING_UPLOAD_MAX_BYTES + 16_384);
    form = await new Response(new Uint8Array(body), { headers: { 'Content-Type': contentType } }).formData();
  } catch (error) {
    if (error instanceof AccessError) throw error;
    throw new AccessError(400, 'TEACHING_UPLOAD_INVALID_REQUEST');
  }
  const entries = [...form.entries()];
  if (entries.length !== 1 || entries[0][0] !== 'file' || typeof entries[0][1] === 'string') throw new AccessError(400, 'TEACHING_UPLOAD_ONE_FILE_REQUIRED');
  const file = entries[0][1];
  if (file.size > TEACHING_UPLOAD_MAX_BYTES) throw new AccessError(413, 'TEACHING_UPLOAD_TOO_LARGE');
  return validateTeachingUpload(new Uint8Array(await file.arrayBuffer()), file.type, file.name);
}
