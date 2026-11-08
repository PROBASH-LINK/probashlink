import 'server-only';
import {teachingUploadPdfPages} from '@/lib/ai-center/teaching-upload-pdf';
export const VISA_PDF_MAX_BYTES = 10 * 1024 * 1024;
/** Separate VISA limit; existing Finger/passport validators are unchanged. */
export async function validateVisaPdfBytes(bytes: Uint8Array, expectedSize: number): Promise<void> {
  if (!Number.isSafeInteger(expectedSize) || expectedSize < 1 || expectedSize > VISA_PDF_MAX_BYTES || bytes.length !== expectedSize) throw Error('INVALID_VISA_PDF');
  const header = new TextDecoder('ascii').decode(bytes.subarray(0, 9));
  const tail = new TextDecoder('ascii').decode(bytes.subarray(Math.max(0, bytes.length - 1024)));
  if (!/^%PDF-(?:1\.[0-7]|2\.0)[\r\n]/.test(header) || !/%%EOF[\x00\t\n\f\r ]*$/.test(tail)) throw Error('INVALID_VISA_PDF');
  try {const pages = await teachingUploadPdfPages(bytes); if (pages < 1 || pages > 20) throw Error();}
  catch {throw Error('INVALID_VISA_PDF');}
}
