import {isCompanyId,type CompanyId} from '@/lib/companies/catalog';
import {isUuid} from '@/lib/security/policy';
import {medicalFieldKeys,type MedicalCheckState,type MedicalEnqueueResult,type MedicalJobClaim,type MedicalReportFields,type MedicalSaveResult} from './types';

export function medicalPassport(value:unknown):string {
 if(typeof value!=='string'||!/^[A-Za-z0-9]{5,20}$/.test(value.trim()))throw Error('MEDICAL_INVALID_PASSPORT');
 return value.trim().toUpperCase();
}
export function medicalCalendarDate(value:string):string {
 const clean=value.trim();let year:number,month:number,day:number;
 let parts=clean.match(/^(\d{4})-(\d{2})-(\d{2})$/);
 if(parts){year=Number(parts[1]);month=Number(parts[2]);day=Number(parts[3]);}
 else {parts=clean.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);if(!parts)throw Error('MEDICAL_INVALID_DATE');day=Number(parts[1]);month=Number(parts[2]);year=Number(parts[3]);}
 const d=new Date(Date.UTC(year,month-1,day));
 if(year<1900||year>2200||d.getUTCFullYear()!==year||d.getUTCMonth()!==month-1||d.getUTCDate()!==day)throw Error('MEDICAL_INVALID_DATE');
 return `${String(year).padStart(4,'0')}-${String(month).padStart(2,'0')}-${String(day).padStart(2,'0')}`;
}
export function reportFields(value:unknown):value is MedicalReportFields {
 if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).length!==7)return false;
 const row=value as Record<string,unknown>;
 return medicalFieldKeys.every(k=>Object.hasOwn(row,k)&&(row[k]===null||(typeof row[k]==='string'&&row[k].length>0&&row[k].length<=300&&!/[\u0000-\u001f\u007f]/.test(row[k]))))&&
  (row.examination_date===null||(()=>{try{return medicalCalendarDate(row.examination_date as string)===row.examination_date;}catch{return false;}})());
}
const decimalId=(v:unknown)=>typeof v==='string'&&/^[1-9]\d{0,18}$/.test(v);
const instant=(v:unknown)=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?(Z|[+-]\d{2}:\d{2})$/.test(v)&&Number.isFinite(Date.parse(v));
export function validMedicalReceipt(v:unknown,company:CompanyId,jobId?:string):v is MedicalSaveResult {
 const r=v as MedicalSaveResult;
 // Stored values may predate this feature. Preserve them exactly, including an
 // old empty value; strict source limits apply to newly observed fields only.
 const storedFields=(f:unknown):f is MedicalReportFields=>Boolean(f&&typeof f==='object'&&!Array.isArray(f)&&Object.keys(f).length===7&&medicalFieldKeys.every(k=>Object.hasOwn(f,k)&&((f as MedicalReportFields)[k]===null||typeof (f as MedicalReportFields)[k]==='string')));
 return Boolean(r&&r.success===true&&['saved','already_saved'].includes(r.status)&&r.company===company&&isUuid(r.jobId)&&(!jobId||r.jobId===jobId)&&decimalId(r.passportId)&&
  typeof r.passportNumber==='string'&&/^[A-Z0-9]{5,20}$/.test(r.passportNumber)&&r.medicalStatus==='FIT'&&instant(r.savedAt)&&storedFields(r.fields)&&r.method==='wafid_local_chrome'&&r.independentVerification===false&&
  [r.observedFields,r.missingFields,r.preservedFields].every(a=>Array.isArray(a)&&new Set(a).size===a.length&&a.every(k=>medicalFieldKeys.includes(k)))&&
  r.observedFields.length+r.missingFields.length===7&&r.observedFields.every(k=>!r.missingFields.includes(k)&&r.fields[k]!==null)&&r.preservedFields.every(k=>r.missingFields.includes(k)&&r.fields[k]!==null)&&
  r.missingFields.every(k=>(r.fields[k]!==null)===r.preservedFields.includes(k))&&reportFields(Object.fromEntries(medicalFieldKeys.map(k=>[k,r.observedFields.includes(k)?r.fields[k]:null]))));
}
export function validMedicalState(v:unknown,company:CompanyId):v is MedicalCheckState {
 const s=v as MedicalCheckState,states=['queued','running','saved','not_fit','not_found','blocked','failed','conflict'];
 return Boolean(s&&s.company===company&&typeof s.enabled==='boolean'&&s.nationality==='Bangladeshi'&&s.schedule==='12h'&&s.intervalHours===12&&s.runtime==='local_chrome'&&(s.lastRunAt===null||instant(s.lastRunAt))&&(s.nextRunAt===null||instant(s.nextRunAt))&&s.timezone==='Asia/Dhaka'&&s.counts&&states.every(k=>Number.isSafeInteger(s.counts[k as keyof typeof s.counts])&&s.counts[k as keyof typeof s.counts]>=0)&&
  Array.isArray(s.jobs)&&s.jobs.length<=20&&s.jobs.every(j=>j&&typeof j==='object'&&isUuid(j.id)&&decimalId(j.passportId)&&typeof j.passportNumber==='string'&&j.passportNumber.length<=30&&states.includes(j.status)&&(j.checkedAt===null||instant(j.checkedAt))&&(j.reason===null||typeof j.reason==='string'&&j.reason.length<=120)&&
   (j.status==='saved'?validMedicalReceipt(j.receipt,company,j.id)&&j.receipt.passportId===j.passportId&&j.receipt.passportNumber===j.passportNumber:!j.receipt))&&
  s.worker&&typeof s.worker.running==='boolean'&&(s.worker.lastHeartbeat===null||instant(s.worker.lastHeartbeat)));
}
export function validMedicalEnqueue(v:unknown,company:CompanyId,requestId:string):v is MedicalEnqueueResult {
 const e=v as MedicalEnqueueResult;
 return Boolean(e&&e.company===company&&e.requestId===requestId&&['queued','idle'].includes(e.status)&&Number.isSafeInteger(e.queued)&&e.queued>=0&&(e.status==='queued')===(e.queued>0));
}
export function validMedicalClaim(v:unknown):v is MedicalJobClaim {
 const c=v as MedicalJobClaim;
 return Boolean(c&&isUuid(c.id)&&isUuid(c.claimId)&&isCompanyId(c.company)&&decimalId(c.passportId)&&typeof c.passportNumber==='string'&&/^[A-Z0-9]{5,20}$/.test(c.passportNumber)&&c.nationality==='Bangladeshi'&&instant(c.leaseExpiresAt));
}
