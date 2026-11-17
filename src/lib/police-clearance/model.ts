export const POLICE_FEE_MINOR = 1_000_000 as const;
export const POLICE_COMPANY = 'alislah' as const;
export const POLICE_PROOF_BUCKET = 'police-clearance-private';
export const POLICE_PROOF_MAX_BYTES = 4 * 1024 * 1024;
export const POLICE_REQUIRED_DOCUMENTS = ['national_id','citizenship_certificate','electricity_bill'] as const;
export const POLICE_DOCUMENT_MAX_BYTES=4*1024*1024;
/** Existing registered source documents are read separately from new multipart uploads. */
export const POLICE_CANONICAL_MAX_BYTES=10*1024*1024;
export const POLICE_DOCUMENT_MIMES=['application/pdf','image/jpeg','image/png','image/webp'] as const;
export type PoliceNoticeState = 'template_pending'|'missing_recipient'|'accepted'|'uncertain';
export type PoliceRow = {
 id:string; passportId:number; name:string; passportNo:string; staff:string|null; country:string;
 amountMinor:typeof POLICE_FEE_MINOR; currency:'BDT'; state:'awaiting_proof'|'pending'|'paid'; revision:number;
 createdAt:string; submittedAt:string|null; paidAt:string|null; reference:string|null; proofId:string|null; receiptNumber:string|null;
 requests:{passenger:PoliceNoticeState;staff:PoliceNoticeState}; receiptState:'not_ready'|'template_pending'|'ready';
 receiptAcceptedAt:string|null; documentsRequestAt:string|null;
 documentsRequests:{passenger:'not_scheduled'|'scheduled'|PoliceNoticeState;staff:'not_scheduled'|'scheduled'|PoliceNoticeState};
 workflowState:'documents'|'group_queue'|'processing'|'completed';groupState:'not_queued'|'queued'|'attention'|'accepted';documentsCount:number;
 completedAt:string|null;finalDocumentId:string|null;completionRequests:{passenger:'not_ready'|PoliceNoticeState;staff:'not_ready'|PoliceNoticeState};
};
export type PoliceDocument={id:string;kind:typeof POLICE_REQUIRED_DOCUMENTS[number]|'clearance';name:string;mime:string;size:number;uploadedAt:string};
export type PoliceDocumentContext={payment:PoliceRow;documents:PoliceDocument[];existingFiles:{passport:boolean;photo:boolean};permissions:{canUpload:boolean;canStart:boolean;canComplete:boolean};missing:string[]};
export type PoliceSnapshot = {company:'alislah';country:string;feeMinor:typeof POLICE_FEE_MINOR;currency:'BDT';canAdd:boolean;canApprove:boolean;rows:PoliceRow[]};
export type PolicePassport = {passportId:number;name:string;passportNo:string;staff:string|null;country:string;alreadyAdded:boolean;jobId:string|null};
export type PolicePaymentContext = {payment:PoliceRow;configuration:{qrImageUrl:string;qrDocumentUrl:string;merchantName:string};photoAvailable:boolean};
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v);
const text=(v:unknown,max=200):v is string=>typeof v==='string'&&v.length>0&&v.length<=max&&!/[\u0000-\u001f\u007f]/.test(v);
const time=(v:unknown)=>typeof v==='string'&&Number.isFinite(Date.parse(v));
const fail=():never=>{throw Error('INVALID_POLICE_RESPONSE');};
export function checkedPoliceRow(value:unknown):PoliceRow {
 const p=value as PoliceRow|null;
 if(!p||!uuid(p.id)||!Number.isSafeInteger(p.passportId)||p.passportId<1||!text(p.name)||!text(p.passportNo,24)||!(p.staff===null||text(p.staff))||!text(p.country,100)||p.amountMinor!==POLICE_FEE_MINOR||p.currency!=='BDT'||!['awaiting_proof','pending','paid'].includes(p.state)||!Number.isSafeInteger(p.revision)||p.revision<1||!time(p.createdAt)||!(p.submittedAt===null||time(p.submittedAt))||!(p.paidAt===null||time(p.paidAt))||!(p.reference===null||text(p.reference,120))||!(p.proofId===null||uuid(p.proofId))||!(p.receiptNumber===null||/^PC-[0-9]+$/.test(p.receiptNumber))||!p.requests||!['passenger','staff'].every(k=>['template_pending','missing_recipient','accepted','uncertain'].includes(p.requests[k as keyof typeof p.requests]))||!['not_ready','template_pending','ready'].includes(p.receiptState))return fail();
 if(p.state==='paid'&&(!p.paidAt||!p.proofId||!p.receiptNumber)||p.state==='pending'&&(!p.proofId||!p.submittedAt)||p.state!=='paid'&&(p.paidAt!==null||p.receiptNumber!==null||p.receiptState!=='not_ready'))return fail();
 if(!(p.receiptAcceptedAt===null||time(p.receiptAcceptedAt))||!(p.documentsRequestAt===null||time(p.documentsRequestAt))||!p.documentsRequests||!['passenger','staff'].every(k=>['not_scheduled','scheduled','template_pending','missing_recipient','accepted','uncertain'].includes(p.documentsRequests[k as keyof typeof p.documentsRequests])))return fail();
 if((p.receiptAcceptedAt===null)!==(p.documentsRequestAt===null)||p.receiptAcceptedAt&&Date.parse(p.documentsRequestAt!)!==Date.parse(p.receiptAcceptedAt))return fail();
 if(!['documents','group_queue','processing','completed'].includes(p.workflowState)||!['not_queued','queued','attention','accepted'].includes(p.groupState)||!Number.isSafeInteger(p.documentsCount)||p.documentsCount<0||p.documentsCount>3||!(p.completedAt===null||time(p.completedAt))||!(p.finalDocumentId===null||uuid(p.finalDocumentId))||!p.completionRequests||!['passenger','staff'].every(k=>['not_ready','template_pending','missing_recipient','accepted','uncertain'].includes(p.completionRequests[k as keyof typeof p.completionRequests])))return fail();
 if(p.workflowState==='completed'&&(!p.completedAt||!p.finalDocumentId||p.state!=='paid')||['processing','completed'].includes(p.workflowState)&&p.groupState!=='accepted')return fail();
 return p;
}
export function checkedPoliceSnapshot(value:unknown):PoliceSnapshot {
 const s=value as PoliceSnapshot|null;
 if(!s||s.company!=='alislah'||!text(s.country,100)||s.feeMinor!==POLICE_FEE_MINOR||s.currency!=='BDT'||typeof s.canAdd!=='boolean'||typeof s.canApprove!=='boolean'||!Array.isArray(s.rows))return fail();
 s.rows.forEach(checkedPoliceRow);if(new Set(s.rows.map(r=>r.id)).size!==s.rows.length)return fail();return s;
}
export function checkedPolicePaymentContext(value:unknown):PolicePaymentContext {
 const p=value as PolicePaymentContext|null;if(!p||typeof p.photoAvailable!=='boolean'||p.configuration?.qrImageUrl!=='/payment-assets/alislah-bangla-qr.png'||p.configuration.qrDocumentUrl!=='/payment-assets/alislah-bangla-qr.pdf'||p.configuration.merchantName!=='AL ISLAH INTERNATIONAL')return fail();checkedPoliceRow(p.payment);return p;
}
export function checkedPoliceDocumentContext(value:unknown):PoliceDocumentContext {
 const c=value as PoliceDocumentContext|null;if(!c||!Array.isArray(c.documents)||!c.existingFiles||typeof c.existingFiles.passport!=='boolean'||typeof c.existingFiles.photo!=='boolean'||!c.permissions||!['canUpload','canStart','canComplete'].every(k=>typeof c.permissions[k as keyof typeof c.permissions]==='boolean')||!Array.isArray(c.missing)||c.missing.some(k=>![...POLICE_REQUIRED_DOCUMENTS,'passport','photo','payment'].includes(k as typeof POLICE_REQUIRED_DOCUMENTS[number])))return fail();
 checkedPoliceRow(c.payment);
 if(c.documents.some(d=>!d||!uuid(d.id)||![...POLICE_REQUIRED_DOCUMENTS,'clearance'].includes(d.kind)||!text(d.name,150)||!POLICE_DOCUMENT_MIMES.includes(d.mime as typeof POLICE_DOCUMENT_MIMES[number])||!Number.isSafeInteger(d.size)||d.size<1||d.size>POLICE_DOCUMENT_MAX_BYTES||!time(d.uploadedAt))||new Set(c.documents.map(d=>d.kind)).size!==c.documents.length)return fail();return c;
}
