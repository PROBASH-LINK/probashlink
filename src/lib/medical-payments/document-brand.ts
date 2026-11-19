import {AccessError} from '@/lib/security/access';
import type {CompanyId} from '@/lib/companies/catalog';
import type {MedicalPaymentDocumentData} from './pdf';

export function medicalDocumentBrand(company:CompanyId):MedicalPaymentDocumentData['company']{
 if(company!=='alislah')throw new AccessError(409,'MEDICAL_DOCUMENT_BRANDING_NOT_CONFIGURED');
 return {nameEn:'AL ISLAH INTERNATIONAL',nameBn:'আল ইসলাহ ইন্টারন্যাশনাল',rl:'1628'};
}
