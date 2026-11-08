import type {CompanyId} from '@/lib/companies/catalog';
export const MEDICAL_PROOF_BUCKET='medical-payment-proofs';
export const MEDICAL_PROOF_MAX_BYTES=4*1024*1024;
export const MEDICAL_PROOF_MIMES=['image/jpeg','image/png','image/webp'] as const;
export type MedicalPaymentState='awaiting_proof'|'pending'|'completed';
export type MedicalPayment={registeredByName?:string|null;submittedByName?:string|null;slipLanguage?:'bn'|'en';id:string;company:CompanyId;passportId:number;amountMinor:number;currency:'BDT';state:MedicalPaymentState;revision:number;reference:string|null;receiptNumber:string|null;createdAt:string;submittedAt:string|null;completedAt:string|null;candidateName:string;passportNo:string;phone:string;proofUrl:string|null;photoUrl:string|null};
export type MedicalPaymentConfiguration={enabled:boolean;qrImageUrl:string|null;qrDocumentUrl:string|null;merchantName:string|null;clinic:{nameBn:string;nameEn:string;addressBn:string;addressEn:string;landmarkBn:string;landmarkEn:string;code:string}|null};
/** Decimal text -> integer minor units, without floating point multiplication. */
export function medicalFeeMinor(value:unknown):number {
 if(typeof value!=='string'||!/^\d{1,7}(?:\.\d{1,2})?$/.test(value))throw Error('INVALID_MEDICAL_FEE');
 const [whole,fraction='']=value.split('.');const minor=Number(whole)*100+Number(fraction.padEnd(2,'0'));
 if(!Number.isSafeInteger(minor)||minor<1||minor>100000000)throw Error('INVALID_MEDICAL_FEE');return minor;
}
export function paymentReference(value:unknown):string{
 if(typeof value!=='string')throw Error('INVALID_PAYMENT_REFERENCE');
 const result=value.replace(/\s/g,'').toUpperCase();if(!/^[A-Z0-9][A-Z0-9.:/_-]{2,99}$/.test(result))throw Error('INVALID_PAYMENT_REFERENCE');return result;
}
