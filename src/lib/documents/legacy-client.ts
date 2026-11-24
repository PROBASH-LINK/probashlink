import {parseLegacyDocument,legacyReadReference,legacyGatewayUrl,legacyDocumentMaxBytes,type LegacyBucket} from './legacy-reference';
export {isLegacyDocumentGateway,parseLegacyDocument} from './legacy-reference';
export type {LegacyBucket} from './legacy-reference';

/** This is reference adaptation, not an arbitrary external-URL sanitizer. */
export function legacyDocumentUrl(value:string|null|undefined):string {
 if(!value)return '';
 const ref=legacyReadReference(value);
 if(ref==='invalid')return '';
 return ref?legacyGatewayUrl(ref):value;
}
export type LegacyUploadOptions={bucket:LegacyBucket;recordType:string;recordId?:string|number;purpose?:string};
export function withdrawalProofLink(value: string): string {
 const ref = legacyReadReference(value);
 return ref && ref !== 'invalid' && ref.bucket === 'payment_proofs' ? legacyGatewayUrl(ref) : '';
}

export async function attachWithdrawalProof(file: File, recordId: number, current: string | null, requestId: string) {
 if (file.size < 8 || file.size > legacyDocumentMaxBytes) throw Error('Choose a PDF, JPG or PNG file up to 4 MB.');
 const version = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(current ?? ''));
 const body = new FormData();
 body.set('expected', Array.from(new Uint8Array(version), byte => byte.toString(16).padStart(2, '0')).join(''));
 body.set('file', file);
 body.set('recordId', String(recordId));
 body.set('requestId', requestId);
 const response = await fetch('/api/remote-staff/withdrawal-proof', {method:'POST', credentials:'same-origin', cache:'no-store', body});
 const result = await response.json().catch(() => null);
 if (response.ok && result?.success === true && typeof result.url === 'string' && withdrawalProofLink(result.url)) return;
 const messages: Record<string, string> = {
   DOCUMENT_RECORD_CONFLICT:'This record changed. Close this form and reload the withdrawal before replacing its proof.',
   DOCUMENT_ACCESS_DENIED:'You do not have permission to change the proof for this withdrawal.',
   DOCUMENT_FORMAT_INVALID:'Choose a valid PDF, JPG or PNG file.',
   LEGACY_DOCUMENT_SETUP_PENDING:'Private withdrawal proof storage is awaiting activation.',
   DOCUMENT_UPLOAD_RATE_LIMITED:'Too many upload attempts. Please try again later.',
 };
 throw Error(messages[result?.error] || 'The proof could not be confirmed. Retry with the same file.');
}

export async function uploadLegacyDocument(file:File,options:LegacyUploadOptions):Promise<string> {
 if(file.size<8||file.size>legacyDocumentMaxBytes)throw Error('PDF/JPG/PNG ফাইলের আকার সর্বোচ্চ ৪ MB হতে হবে।');
 const body=new FormData();body.set('file',file);body.set('bucket',options.bucket);body.set('recordType',options.recordType);
 if(options.recordId!==undefined)body.set('recordId',String(options.recordId));
 if(options.purpose)body.set('purpose',options.purpose);
 const response=await fetch('/api/legacy-documents',{method:'POST',body,credentials:'same-origin',cache:'no-store'});
 const result=await response.json().catch(()=>null);
 if(!response.ok||typeof result?.url!=='string'||!parseLegacyDocument(result.url)){
  const code=result?.error;
  throw Error(code==='SIGN_IN_REQUIRED'?'আবার সাইন ইন করে চেষ্টা করুন।':code==='DOCUMENT_TOO_LARGE'?'ফাইলের আকার সর্বোচ্চ ৪ MB হতে হবে।':code==='DOCUMENT_FORMAT_INVALID'?'সঠিক PDF, JPG বা PNG ফাইল দিন।':code==='LEGACY_DOCUMENT_SETUP_PENDING'?'নিরাপদ ফাইল ব্যবস্থার সেটআপ এখনো সম্পূর্ণ হয়নি।':code==='DOCUMENT_ACCESS_DENIED'?'এই নথি আপলোড করার অনুমতি নেই।':'নথি আপলোড নিশ্চিত হয়নি। আবার চেষ্টা করুন।');
 }
 return legacyGatewayUrl(parseLegacyDocument(result.url)!,true);
}
