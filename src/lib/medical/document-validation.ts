import 'server-only';
import { createHash } from 'node:crypto';
import { AccessError } from '@/lib/security/access';
import { teachingUploadPdfPages } from '@/lib/ai-center/teaching-upload-pdf';
import { type DocumentKind, requiredDocumentKinds } from './task';

export const maxMedicalDocumentBytes = 6 * 1024 * 1024;
const maxDecodedPixels = 16_000_000;
const maxDimension = 8192;
export type MedicalDocumentMime = 'image/jpeg' | 'image/png' | 'image/webp' | 'application/pdf';

export interface ValidatedMedicalDocument {
  bytes: Uint8Array;
  mimeType: MedicalDocumentMime;
  extension: string;
  sha256: string;
  disposition: 'verification_pending' | 'quarantined';
  evidence: {
    width?: number;
    height?: number;
    pages?: number;
    qualityFlags: string[];
    scan: 'local_rules_only';
  };
}

const formats = {
  'image/jpeg': { decoder: 'jpeg', extensions: ['jpg', 'jpeg'] },
  'image/png': { decoder: 'png', extensions: ['png'] },
  'image/webp': { decoder: 'webp', extensions: ['webp'] },
  'application/pdf': { decoder: null, extensions: ['pdf'] },
} as const;

function identify(bytes: Buffer): MedicalDocumentMime | undefined {
  if (bytes.subarray(0, 5).toString('ascii') === '%PDF-') return 'application/pdf';
  if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return 'image/jpeg';
  if (bytes.subarray(0, 8).toString('hex') === '89504e470d0a1a0a') return 'image/png';
  if (bytes.subarray(0, 4).toString('ascii') === 'RIFF' && bytes.subarray(8, 12).toString('ascii') === 'WEBP')
    return 'image/webp';
}

export interface MedicalImageReviewThresholds {
  minimumPassportEdge: number;
  minimumPhotoEdge: number;
  minimumLight: number;
  maximumLight: number;
  minimumContrast: number;
  minimumEdgeVariation: number;
}

// Technical preview thresholds only. The reviewer still verifies the passport
// page, face, hands and framing under the business and applicable formal rules.
export const localMedicalImageThresholds: MedicalImageReviewThresholds = {
  minimumPassportEdge: 500,
  minimumPhotoEdge: 240,
  minimumLight: 40,
  maximumLight: 230,
  minimumContrast: 14,
  minimumEdgeVariation: 2,
};

export async function validateMedicalDocument(
  kind: DocumentKind,
  bytes: Uint8Array,
  file: { name: string; mimeType: string; guidedSource?: 'gallery' | 'camera' },
  thresholds = localMedicalImageThresholds,
): Promise<ValidatedMedicalDocument> {
  if (!requiredDocumentKinds.includes(kind) || !bytes.byteLength)
    throw new AccessError(422, 'DOCUMENT_FILE_INVALID');
  if (bytes.byteLength > maxMedicalDocumentBytes) throw new AccessError(413, 'DOCUMENT_FILE_TOO_LARGE');

  const contents = Buffer.from(bytes);
  const mimeType = identify(contents);
  const extension = file.name.slice(file.name.lastIndexOf('.') + 1).toLowerCase();
  if (
    !mimeType ||
    !file.name.includes('.') ||
    mimeType !== file.mimeType.toLowerCase() ||
    !(formats[mimeType].extensions as readonly string[]).includes(extension) ||
    (kind !== 'passport_scan' && mimeType === 'application/pdf') ||
    (kind === 'guided_camera_photo' && file.guidedSource !== 'gallery' && mimeType !== 'image/jpeg')
  ) {
    throw new AccessError(415, 'DOCUMENT_TYPE_INVALID');
  }

  const evidence: ValidatedMedicalDocument['evidence'] = { qualityFlags: [], scan: 'local_rules_only' };
  let disposition: ValidatedMedicalDocument['disposition'] = 'verification_pending';
  try {
    if (mimeType === 'application/pdf') {
      const source = contents.toString('latin1');
      if (!/^%PDF-(?:1\.[0-7]|2\.0)[\r\n]/.test(source) || !/%%EOF[\x00\t\n\f\r ]*$/.test(source))
        throw Error();
      // This observable signal routes files out of normal reviewer reads.
      // It is not a malware clearance or a substitute for an approved scanner.
      if (/\/(?:JavaScript|JS|Launch|EmbeddedFile|RichMedia|OpenAction)\b/i.test(source)) {
        evidence.qualityFlags.push('active_pdf_content');
        disposition = 'quarantined';
      } else {
        const pages = await teachingUploadPdfPages(bytes);
        if (pages < 1 || pages > 20) throw Error();
        evidence.pages = pages;
        evidence.qualityFlags.push('passport_page_requires_review');
      }
    } else {
      const sharp = (await import('sharp')).default;
      const image = sharp(contents, { limitInputPixels: maxDecodedPixels, failOn: 'warning' });
      const info = await image.metadata();
      const width = info.autoOrient?.width ?? info.width;
      const height = info.autoOrient?.height ?? info.height;
      if (
        info.format !== formats[mimeType].decoder ||
        !width ||
        !height ||
        width > maxDimension ||
        height > maxDimension ||
        (info.pages && info.pages !== 1)
      )
        throw Error();
      const sample = await image
        .autoOrient()
        .flatten({ background: '#fff' })
        .resize(48, 48, { fit: 'fill' })
        .toColourspace('b-w')
        .raw()
        .toBuffer();
      const mean = sample.reduce((sum, channel) => sum + channel, 0) / sample.length;
      const deviation = Math.sqrt(
        sample.reduce((sum, channel) => sum + (channel - mean) ** 2, 0) / sample.length,
      );
      let variation = 0;
      for (let i = 1; i < sample.length; i++) {
        if (i % 48 !== 0) variation += Math.abs(sample[i] - sample[i - 1]);
      }
      const minimumEdge =
        kind === 'passport_scan' ? thresholds.minimumPassportEdge : thresholds.minimumPhotoEdge;
      evidence.width = width;
      evidence.height = height;
      if (Math.min(width, height) < minimumEdge) evidence.qualityFlags.push('small_dimensions');
      if (mean < thresholds.minimumLight || mean > thresholds.maximumLight)
        evidence.qualityFlags.push('lighting_check');
      if (
        deviation < thresholds.minimumContrast ||
        variation / sample.length < thresholds.minimumEdgeVariation
      )
        evidence.qualityFlags.push('clarity_check');
    }
  } catch {
    throw new AccessError(422, 'DOCUMENT_FILE_MALFORMED');
  }
  return {
    bytes,
    mimeType,
    extension: formats[mimeType].extensions[0],
    sha256: createHash('sha256').update(contents).digest('hex'),
    disposition,
    evidence,
  };
}
