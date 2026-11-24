import type { DocumentSlot, DocumentTaskView } from '@/lib/medical/document-types';
import type { DocumentKind } from '@/lib/medical/task';
import { PartnerApiError, errorText, request } from '../partner-api';

export const slotLabels: Record<DocumentSlot['status'],string> = {
  missing:'এখনও জমা হয়নি',uploading:'জমা হচ্ছে',uploaded:'জমা হয়েছে',quarantined:'নিরাপত্তা পর্যালোচনায় আলাদা রাখা হয়েছে',
  validation_pending:'ফাইল পরীক্ষা চলছে',verification_pending:'ম্যানেজারের যাচাইয়ের অপেক্ষায়',verified:'বর্তমান সংস্করণ যাচাইকৃত',
  rejected:'গ্রহণ করা হয়নি',replacement_required:'সংশোধিত নথি প্রয়োজন',superseded:'নতুন সংস্করণ জমা হয়েছে',
};
export const taskLabels: Record<DocumentTaskView['state'],string> = {
  collecting:'নথি সংগ্রহ চলছে',review_pending:'নথির যাচাই বাকি',correction_required:'সংশোধন প্রয়োজন',
  complete:'নথি সংগ্রহ সম্পন্ন',adjustment_review:'সম্পন্ন কাজের সংশোধন পর্যালোচনায়',unavailable:'এই কাজে প্রবেশাধিকার নেই',
};
const reasons:Record<string,string> = {
  document_file_malformed:'ফাইলটি সম্পূর্ণ ও খোলা যায় এমন করে আবার জমা দিন',document_type_invalid:'জমার ঘরের অনুমোদিত ফাইলের ধরন বাছুন',
  document_file_invalid:'খালি ফাইলের বদলে উপযুক্ত নমুনা দিন',document_file_too_large:'৬ MiB-এর মধ্যে একটি নমুনা ফাইল দিন',
  fixture_checks_completed:'নমুনা নথি দেখে প্রযোজ্য শর্ত মিলেছে',wrong_document:'এই ঘরে নির্ধারিত নথিটি দিন',
  unreadable:'আরও আলোতে পরিষ্কার ও ফোকাস করা ছবি দিন',wrong_page:'প্রয়োজনীয় পাতাটি সম্পূর্ণ ফ্রেমে রাখুন',
  face_not_visible:'মুখ স্পষ্ট রেখে আবার ছবি তুলুন',invalid_capture:'নির্দেশিত ক্যামেরা দিয়ে আবার ছবি তুলুন',
  correction_requested:'এই নথির সংশোধিত সংস্করণ দিন',security_concern:'ফাইলের নিরাপত্তা পর্যালোচনা প্রয়োজন',
  consistency_uncertain:'নথির তথ্য কাজের সঙ্গে মিলিয়ে দেখা প্রয়োজন',repeated_failure:'একাধিকবার সমস্যা হওয়ায় ম্যানেজারের সহায়তা প্রয়োজন',
};
export function reasonText(code:string|null) {return code ? reasons[code] ?? 'ম্যানেজারের পর্যালোচনা প্রয়োজন।' : '';}
export function documentError(error:unknown) {
  if (error instanceof PartnerApiError) {
    if (error.code === 'capture_expired') return 'ক্যামেরার সেশনের মেয়াদ শেষ। আবার ক্যামেরা চালু করে নতুন ছবি তুলুন।';
    if (error.code === 'access_expired' || error.status === 410) return 'প্রিভিউর মেয়াদ শেষ। বর্তমান নথি আবার খুলুন।';
    if (reasons[error.code]) return reasons[error.code]+'।';
    if (error.status === 409) return 'নথির সংস্করণ বা কাজের অনুমতি বদলেছে। সর্বশেষ অবস্থা দেখে আবার চেষ্টা করুন।';
    if ([400,413,415,422].includes(error.status)) return 'ফাইলের ধরন, আকার ও স্পষ্টতা যাচাই করুন। নির্ধারিত ঘরের উপযুক্ত নমুনা দিয়ে আবার চেষ্টা করুন।';
    if (error.status === 404) return 'এই কাজ বা নথিতে আপনার বর্তমান প্রবেশাধিকার পাওয়া যায়নি।';
  }
  return errorText(error);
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
