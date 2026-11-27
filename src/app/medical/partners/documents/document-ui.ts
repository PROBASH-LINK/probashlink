import type { DocumentSlot, DocumentTaskView } from '@/lib/medical/document-types';
import type { DocumentKind } from '@/lib/medical/task';
import { medicalText, type MedicalLanguage } from '@/lib/medical/ui-preferences';
import { PartnerApiError, errorTextFor, request } from '../partner-api';

type Pair = readonly [string, string];
const bnOnly = <K extends string>(pairs: Record<K, Pair>) => Object.fromEntries(Object.entries<Pair>(pairs).map(([key, pair]) => [key, pair[1]])) as Record<K, string>;

export const slotLabelPairs: Record<DocumentSlot['status'],Pair> = {
  missing:['Not submitted yet', 'এখনও জমা হয়নি'],uploading:['Submitting', 'জমা হচ্ছে'],uploaded:['Submitted', 'জমা হয়েছে'],quarantined:['Kept aside for security review', 'নিরাপত্তা পর্যালোচনায় আলাদা রাখা হয়েছে'],
  validation_pending:['File check in progress', 'ফাইল পরীক্ষা চলছে'],verification_pending:['Waiting for manager verification', 'ম্যানেজারের যাচাইয়ের অপেক্ষায়'],verified:['Current version verified', 'বর্তমান সংস্করণ যাচাইকৃত'],
  rejected:['Not accepted', 'গ্রহণ করা হয়নি'],replacement_required:['Corrected document needed', 'সংশোধিত নথি প্রয়োজন'],superseded:['New version submitted', 'নতুন সংস্করণ জমা হয়েছে'],
};
export const slotLabels = bnOnly(slotLabelPairs);
export const taskLabelPairs: Record<DocumentTaskView['state'],Pair> = {
  collecting:['Document collection in progress', 'নথি সংগ্রহ চলছে'],review_pending:['Document review pending', 'নথির যাচাই বাকি'],correction_required:['Correction needed', 'সংশোধন প্রয়োজন'],
  complete:['Document collection complete', 'নথি সংগ্রহ সম্পন্ন'],adjustment_review:['Correction to completed job under review', 'সম্পন্ন কাজের সংশোধন পর্যালোচনায়'],unavailable:['No access to this job', 'এই কাজে প্রবেশাধিকার নেই'],
};
export const taskLabels = bnOnly(taskLabelPairs);
const reasonPairs:Record<string,Pair> = {
  document_file_malformed:['Submit the file again, complete and able to open', 'ফাইলটি সম্পূর্ণ ও খোলা যায় এমন করে আবার জমা দিন'],document_type_invalid:['Choose an allowed file type for this upload box', 'জমার ঘরের অনুমোদিত ফাইলের ধরন বাছুন'],
  document_file_invalid:['Provide a proper sample instead of an empty file', 'খালি ফাইলের বদলে উপযুক্ত নমুনা দিন'],document_file_too_large:['Provide a sample file under 6 MiB', '৬ MiB-এর মধ্যে একটি নমুনা ফাইল দিন'],
  fixture_checks_completed:['Sample document checked and the applicable conditions are met', 'নমুনা নথি দেখে প্রযোজ্য শর্ত মিলেছে'],wrong_document:['Provide the document assigned to this box', 'এই ঘরে নির্ধারিত নথিটি দিন'],
  unreadable:['Provide a clear, focused photo with more light', 'আরও আলোতে পরিষ্কার ও ফোকাস করা ছবি দিন'],wrong_page:['Keep the required page fully inside the frame', 'প্রয়োজনীয় পাতাটি সম্পূর্ণ ফ্রেমে রাখুন'],
  face_not_visible:['Take the photo again with the face clearly visible', 'মুখ স্পষ্ট রেখে আবার ছবি তুলুন'],invalid_capture:['Take the photo again using the guided camera', 'নির্দেশিত ক্যামেরা দিয়ে আবার ছবি তুলুন'],
  correction_requested:['Provide a corrected version of this document', 'এই নথির সংশোধিত সংস্করণ দিন'],security_concern:['The file needs a security review', 'ফাইলের নিরাপত্তা পর্যালোচনা প্রয়োজন'],
  consistency_uncertain:['The document details need to be checked against the job', 'নথির তথ্য কাজের সঙ্গে মিলিয়ে দেখা প্রয়োজন'],repeated_failure:['Manager support is needed because of repeated problems', 'একাধিকবার সমস্যা হওয়ায় ম্যানেজারের সহায়তা প্রয়োজন'],
};
export function reasonText(code:string|null, lang:MedicalLanguage='bn') {
  const t = medicalText(lang);
  const known = code ? reasonPairs[code] : undefined;
  return code ? (known ? known[lang === 'en' ? 0 : 1] : t('Manager review is needed.', 'ম্যানেজারের পর্যালোচনা প্রয়োজন।')) : '';
}
export function documentError(error:unknown, lang:MedicalLanguage='bn') {
  const t = medicalText(lang);
  if (error instanceof PartnerApiError) {
    if (error.code === 'capture_expired') return t('The camera session has expired. Turn the camera on again and take a new photo.', 'ক্যামেরার সেশনের মেয়াদ শেষ। আবার ক্যামেরা চালু করে নতুন ছবি তুলুন।');
    if (error.code === 'access_expired' || error.status === 410) return t('The preview has expired. Please open the current document again.', 'প্রিভিউর মেয়াদ শেষ। বর্তমান নথি আবার খুলুন।');
    if (reasonPairs[error.code]) return reasonPairs[error.code][lang === 'en' ? 0 : 1]+(lang === 'en' ? '.' : '।');
    if (error.status === 409) return t('The document version or job permission has changed. Check the latest status and try again.', 'নথির সংস্করণ বা কাজের অনুমতি বদলেছে। সর্বশেষ অবস্থা দেখে আবার চেষ্টা করুন।');
    if ([400,413,415,422].includes(error.status)) return t('Check the file type, size and clarity. Provide a suitable sample for the right box and try again.', 'ফাইলের ধরন, আকার ও স্পষ্টতা যাচাই করুন। নির্ধারিত ঘরের উপযুক্ত নমুনা দিয়ে আবার চেষ্টা করুন।');
    if (error.status === 404) return t('Your current access to this job or document could not be found.', 'এই কাজ বা নথিতে আপনার বর্তমান প্রবেশাধিকার পাওয়া যায়নি।');
  }
  return errorTextFor(error, t);
}
export type UploadSelection = {file:File; key:string; captureToken?:string};
export const documentAction = <T,>(body:Record<string,unknown>) => request<T>(body,'documents');
export function sendFile(offerId:string,kind:DocumentKind,revision:number,selection:UploadSelection,signal:AbortSignal,onProgress:(percent:number|null)=>void) {
  return new Promise<DocumentTaskView>((resolve,reject) => {
    if (signal.aborted) {reject(new DOMException('Cancelled','AbortError'));return;}
    const data = new FormData();
    data.set('action','upload');data.set('offerId',offerId);data.set('kind',kind);
    data.set('expectedRevision',String(revision));data.set('idempotencyKey',selection.key);
    if (selection.captureToken) data.set('captureToken',selection.captureToken);
    data.set('file',selection.file);
    const xhr = new XMLHttpRequest();
    const abort = () => xhr.abort();
    signal.addEventListener('abort',abort,{once:true});
    xhr.open('POST','/api/medical/documents');
    xhr.responseType = 'json';xhr.timeout = 120000;
    xhr.upload.onprogress = event => onProgress(event.lengthComputable ? Math.round(event.loaded*100/event.total) : null);
    xhr.onload = () => {
      const response = xhr.response;
      if (xhr.status >= 200 && xhr.status < 300 && response?.task) resolve(response.task);
      else reject(new PartnerApiError(xhr.status,typeof response?.error === 'string' ? response.error : ''));
    };
    xhr.onerror = xhr.ontimeout = () => reject(new Error('upload_unavailable'));
    xhr.onabort = () => reject(new DOMException('Cancelled','AbortError'));
    xhr.onloadend = () => signal.removeEventListener('abort',abort);
    xhr.send(data);
  });
}
