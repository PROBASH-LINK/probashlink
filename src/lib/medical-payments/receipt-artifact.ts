import 'server-only';
import type {CompanyId} from '@/lib/companies/catalog';
import type {MedicalPaymentDocumentData} from './pdf';
import {medicalDocumentArtifact} from './document-artifact';

export function savedMedicalReceipt(company:CompanyId,id:string,language:'en',source:()=>Promise<MedicalPaymentDocumentData>){
 return medicalDocumentArtifact(company,id,language,'receipt',source);
}
