import 'server-only';
import {createHash} from 'node:crypto';
import {AccessError} from '@/lib/security/access';
import {isUuid} from '@/lib/security/policy';
import {passportReaderService} from '@/lib/passport-reader/server';
import {generateMedicalPaymentReceiptPdf,type MedicalPaymentDocumentData} from './pdf';

/** First successful private write wins. Browser and WhatsApp read the same bytes. */
export async function savedMedicalReceipt(id:string,language:'en',source:()=>Promise<MedicalPaymentDocumentData>){
 if(!isUuid(id)||language!=='en')throw new AccessError(400,'INVALID_DOCUMENT_KIND');
 const storage=passportReaderService().storage.from('medical-receipt-pdfs'),path=`alislah/${id}/${language}.pdf`;
 const read=async()=>{
  const result=await storage.download(path);if(result.error||!result.data)return null;
  const bytes=Buffer.from(await result.data.arrayBuffer());
  if(bytes.length<100||bytes.length>5242880||bytes.subarray(0,5).toString()!=='%PDF-')throw new AccessError(503,'INVALID_DOCUMENT_RESPONSE');
  return {bytes,sha256:createHash('sha256').update(bytes).digest('hex')};
 };
 const existing=await read();if(existing)return existing;
 const data=await source();if(language!=='en'||data.language!=='en'||data.receipt?.status!=='completed')throw new AccessError(503,'INVALID_DOCUMENT_RESPONSE');
 const bytes=await generateMedicalPaymentReceiptPdf({...data,receipt:data.receipt!});
 const upload=await storage.upload(path,bytes,{contentType:'application/pdf',upsert:false});
 if(upload.error&&String(upload.error.statusCode)!=='409'&&!/already exists|duplicate/i.test(upload.error.message))throw new AccessError(503,'RECEIPT_STORAGE_UNAVAILABLE');
 const saved=await read();if(!saved)throw new AccessError(503,'RECEIPT_STORAGE_UNAVAILABLE');return saved;
}
