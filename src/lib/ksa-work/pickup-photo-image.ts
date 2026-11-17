import sharp from 'sharp';
import { AccessError } from '@/lib/security/access';

export const pickupInputLimit = 3 * 1024 * 1024;
export const pickupSpoolLimit = 1024 * 1024;
const supportedTypes: Record<string, string> = { jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };

// Decode only supported raster types. Strip EXIF (including GPS), embedded thumbnails and other metadata.
export async function preparePickupImage(file: Blob): Promise<Buffer> {
  if (file.size === 0 || file.size > pickupInputLimit) throw new AccessError(413, 'PHOTO_SIZE');
  if (!Object.values(supportedTypes).includes(file.type)) throw new AccessError(415, 'PHOTO_TYPE');
  const bytes = Buffer.from(await file.arrayBuffer());
  const signature = bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])) ? 'jpeg'
    : bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) ? 'png'
    : bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP' ? 'webp' : '';
  if (supportedTypes[signature] !== file.type) throw new AccessError(415, 'PHOTO_TYPE');
  try {
    const raster = sharp(bytes, { failOn: 'warning', limitInputPixels: 40_000_000 });
    const meta = await raster.metadata();
    if (meta.format !== signature || (meta.pages ?? 1) !== 1) throw new AccessError(415, 'SINGLE_PHOTO_REQUIRED');
    const jpeg = await raster.rotate().resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
      .flatten({ background: '#ffffff' }).jpeg({ quality: 78 }).toBuffer();
    if (jpeg.length <= pickupSpoolLimit) return jpeg;
    const smaller = await sharp(jpeg).resize({ width: 1200, height: 1200, fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 66 }).toBuffer();
    if (smaller.length > pickupSpoolLimit) throw new AccessError(413, 'PHOTO_SIZE');
    return smaller;
  } catch (error) {
    if (error instanceof AccessError) throw error;
    throw new AccessError(415, 'INVALID_PHOTO');
  }
}
