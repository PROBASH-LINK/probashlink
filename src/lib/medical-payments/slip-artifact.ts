import 'server-only';
import type {CompanyId} from '@/lib/companies/catalog';
import type {MedicalPaymentDocumentData} from './pdf';
import {medicalDocumentArtifact} from './document-artifact';

export function savedMedicalSlip(company:CompanyId,id:string,language:'bn'|'en',source:()=>Promise<MedicalPaymentDocumentData>){
 return medicalDocumentArtifact(company,id,language,'slip',source);
}
