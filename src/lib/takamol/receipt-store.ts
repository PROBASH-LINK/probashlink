import 'server-only';
import {createHash} from 'node:crypto';
import type {SupabaseClient} from '@supabase/supabase-js';
import {generateTakamolPaymentReceiptPdf} from '@/lib/medical-payments/pdf';
import {isUuid} from '@/lib/security/policy';

/** Trusted worker only. No recipient send and no payment approval are performed here. */
export async function persistTakamolReceipt(service:SupabaseClient,jobId:string){
 if(!isUuid(jobId))throw new Error('INVALID_RECEIPT_JOB');
 const prepared=await service.rpc('app_takamol_receipt_prepare',{p_job:jobId});
 if(prepared.error)throw new Error('RECEIPT_PREPARE_FAILED');
 const d=prepared.data,s=d?.snapshot;
 if(d?.jobId!==jobId||!isUuid(d.documentId)||d.path!==`alislah/${jobId}/${d.documentId}`||!s||s.paymentReference!==jobId||!/^TR-[0-9]{1,12}$/.test(s.receiptNumber)||s.amountMinor!==2500000||(d.sha256!==null&&!/^[a-f0-9]{64}$/.test(d.sha256)))throw new Error('INVALID_RECEIPT_CONTEXT');
 const bucket=service.storage.from('takamol-documents');
 const read=async()=>{
  const f=await bucket.download(d.path);
  if(f.error||!f.data)return null;
  if(f.data.size>3*1024*1024)throw new Error('RECEIPT_TOO_LARGE');
  return Buffer.from(await f.data.arrayBuffer());
 };
 let bytes=await read();
 if(!bytes){
  if(d.sha256)throw new Error('RECEIPT_FILE_MISSING');
  const generated=await generateTakamolPaymentReceiptPdf({language:'en',company:{nameEn:'AL ISLAH INTERNATIONAL',nameBn:'আল ইসলাহ ইন্টারন্যাশনাল',rl:'1628'},passenger:{name:s.name,passportNo:s.passportNo,dob:null,sex:null,nationality:null,photoBytes:null},document:{reference:jobId,displayReference:s.receiptNumber,issuedAt:s.approvedAt},receipt:{status:'completed',amountMinor:s.amountMinor,currency:'BDT',transactionReference:jobId,completedAt:s.approvedAt}});
  const uploaded=await bucket.upload(d.path,generated,{contentType:'application/pdf',upsert:false});
  // A concurrent worker may win the immutable object creation. Read the winner.
  bytes=await read();
  if(!bytes)throw new Error(uploaded.error?'RECEIPT_UPLOAD_FAILED':'RECEIPT_VERIFY_FAILED');
  if(!uploaded.error&&!generated.equals(bytes))throw new Error('RECEIPT_UPLOAD_CHANGED');
 }
 if(bytes.subarray(0,5).toString()!=='%PDF-')throw new Error('RECEIPT_INVALID_PDF');
 const sha=createHash('sha256').update(bytes).digest('hex');
 if(d.sha256&&d.sha256!==sha)throw new Error('RECEIPT_FILE_CHANGED');
 const done=await service.rpc('app_takamol_receipt_finish',{p_job:jobId,p_document:d.documentId,p_sha256:sha});
 if(done.error||done.data?.documentId!==d.documentId||done.data?.sha256!==sha)throw new Error('RECEIPT_FINALIZE_FAILED');
 return {documentId:d.documentId,path:d.path,sha256:sha,receiptNumber:s.receiptNumber};
}
