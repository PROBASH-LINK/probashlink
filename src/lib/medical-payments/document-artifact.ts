import 'server-only';
import {createHash} from 'node:crypto';
import {AccessError} from '@/lib/security/access';
import {isUuid} from '@/lib/security/policy';
import {companyBusinessService} from '@/lib/companies/business-service';
import type {CompanyId} from '@/lib/companies/catalog';
import {medicalDocumentBrand} from './document-brand';
import {generateMedicalSlipPdf,generateMedicalPaymentReceiptPdf,type MedicalPaymentDocumentData} from './pdf';

/** The caller has already authorized this exact record or worker claim. First verified write wins. */
export async function medicalDocumentArtifact(company:CompanyId,id:string,language:'bn'|'en',kind:'receipt'|'slip',source:()=>Promise<MedicalPaymentDocumentData>){
 if(!isUuid(id)||!['bn','en'].includes(language)||(kind==='receipt'&&language!=='en'))throw new AccessError(400,'INVALID_DOCUMENT_KIND');
 const brand=medicalDocumentBrand(company),bucket=kind==='slip'?'medical-slip-pdfs':'medical-receipt-pdfs',path=company+'/'+id+'/'+language+'.pdf';
 const store=companyBusinessService(company,false).storage.from(bucket);
 const read=async()=>{
  const {data,error}=await store.download(path);
  if(error){if(String(error.statusCode)==='404'||/not found|does not exist/i.test(error.message))return null;throw new AccessError(503,'MEDICAL_DOCUMENT_STORAGE_UNAVAILABLE');}
  if(!data||data.size<100||data.size>5242880)throw new AccessError(503,'INVALID_DOCUMENT_RESPONSE');
  const bytes=Buffer.from(await data.arrayBuffer());
  if(bytes.length!==data.size||bytes.subarray(0,5).toString()!=='%PDF-')throw new AccessError(503,'INVALID_DOCUMENT_RESPONSE');
  return {bytes,sha256:createHash('sha256').update(bytes).digest('hex')};
 };
 const existing=await read();if(existing)return existing;
 const data=await source();
 if(data.language!==language||data.company?.nameEn!==brand.nameEn||data.company.nameBn!==brand.nameBn||data.company.rl!==brand.rl)throw new AccessError(409,'MEDICAL_DOCUMENT_BRANDING_MISMATCH');
 let bytes:Buffer;
 if(kind==='receipt'){
  if(data.receipt?.status!=='completed')throw new AccessError(409,'DOCUMENT_NOT_READY');
  bytes=await generateMedicalPaymentReceiptPdf({...data,receipt:data.receipt});
 }else{
  if(data.receipt)throw new AccessError(503,'INVALID_DOCUMENT_RESPONSE');
  bytes=await generateMedicalSlipPdf(data);
 }
 const writer=companyBusinessService(company,true).storage.from(bucket);
 const {error}=await writer.upload(path,bytes,{contentType:'application/pdf',upsert:false});
 if(error&&String(error.statusCode)!=='409'&&!/already exists|duplicate/i.test(error.message))throw new AccessError(503,'MEDICAL_DOCUMENT_STORAGE_UNAVAILABLE');
 const saved=await read();if(!saved)throw new AccessError(503,'MEDICAL_DOCUMENT_STORAGE_UNAVAILABLE');
 return saved;
}
