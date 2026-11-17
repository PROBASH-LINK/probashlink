import type {CompanyId} from '@/lib/companies/catalog';

export const medicalFieldKeys = ['medical_center','examination_date','blood_group','height','weight','bmi','marital_status'] as const;
export type MedicalFieldKey = typeof medicalFieldKeys[number];
export type MedicalReportFields = Record<MedicalFieldKey,string|null>;
export const medicalFieldLabels:Record<MedicalFieldKey,string> = {
 medical_center:'Medical Center',examination_date:'Medical Examination Date',blood_group:'Blood Group',
 height:'Height',weight:'Weight',bmi:'BMI',marital_status:'Marital Status',
};
export type MedicalSaveResult = {
 success:true;status:'saved'|'already_saved';company:CompanyId;jobId:string;passportId:string;
 passportNumber:string;medicalStatus:'FIT';savedAt:string;fields:MedicalReportFields;
 observedFields:MedicalFieldKey[];missingFields:MedicalFieldKey[];preservedFields:MedicalFieldKey[];
 method:'wafid_local_chrome';independentVerification:false;
};
export type MedicalJobStatus = 'queued'|'running'|'saved'|'not_fit'|'not_found'|'blocked'|'failed'|'conflict';
export type MedicalCheckState = {
 company:CompanyId;enabled:boolean;nationality:'Bangladeshi';schedule:'12h';intervalHours:12;runtime:'local_chrome';lastRunAt:string|null;nextRunAt:string|null;timezone:'Asia/Dhaka';
 counts:Record<MedicalJobStatus,number>;
 jobs:Array<{id:string;passportId:string;passportNumber:string;status:MedicalJobStatus;checkedAt:string|null;reason:string|null;receipt?:MedicalSaveResult|null}>;
 worker:{lastHeartbeat:string|null;running:boolean};
};
export type MedicalEnqueueResult = {company:CompanyId;status:'queued'|'idle';queued:number;requestId:string};
export type MedicalJobClaim = {id:string;claimId:string;company:CompanyId;passportId:string;passportNumber:string;nationality:'Bangladeshi';leaseExpiresAt:string};
export type MedicalObservation = {
 passportNumber:string;nationality:'Bangladeshi';result:'FIT'|'UNFIT'|'PENDING';fields:MedicalReportFields;
 sourceUrl:'https://wafid.com/en/medical-status-search/';observedAt:string;sourceHash:string;
};
export type MedicalLookupOutcome = {outcome:'FIT'|'UNFIT'|'PENDING'|'NOT_FOUND'|'BLOCKED'|'FAILED';reason:string|null;observation?:MedicalObservation};
