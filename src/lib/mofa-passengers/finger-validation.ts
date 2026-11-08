import 'server-only';
import {AccessError} from '@/lib/security/access';
import {teachingUploadPdfPages} from '@/lib/ai-center/teaching-upload-pdf';
export const FINGER_SCHEDULE_MAX_BYTES = 4 * 1024 * 1024;
/** The approved Finger-only 4 MiB cap does not change passport upload limits.
 * Actual PDF parsing, resource limits and the 20-page bound remain in force. */
export async function validateFingerScheduleBytes(bytes:Uint8Array,expectedSize:number):Promise<void>{
  if(!Number.isSafeInteger(expectedSize)||expectedSize<1||expectedSize>FINGER_SCHEDULE_MAX_BYTES||bytes.length!==expectedSize)throw new AccessError(422,'INVALID_FINGER_PDF');
  try{
    const header=new TextDecoder('ascii').decode(bytes.subarray(0,9));
    const tail=new TextDecoder('ascii').decode(bytes.subarray(Math.max(0,bytes.length-1024)));
    if(!/^%PDF-(?:1\.[0-7]|2\.0)[\r\n]/.test(header)||!/%%EOF[\x00\t\n\f\r ]*$/.test(tail))throw Error();
    const pages=await teachingUploadPdfPages(bytes);
    if(pages<1||pages>20)throw Error();
  }catch{throw new AccessError(422,'INVALID_FINGER_PDF');}
}
