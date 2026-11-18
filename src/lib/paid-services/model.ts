import {isCompanyId, type CompanyId} from '@/lib/companies/catalog';

export const paidServices = {
  medical: {enTitle:'Contact medical',enDescription:'Apply with the passport number and passport copy.',title:'কন্টাক্ট মেডিকেল', amount:15000, description:'পাসপোর্ট নম্বর ও পাসপোর্ট কপি দিয়ে আবেদন করুন।'},
  takamul: {enTitle:'Contact Takamol',enDescription:'Select a passport from your authorized Passport List.',title:'কন্টাক্ট তাকামুল', amount:25000, description:'আপনার অনুমোদিত Passport List থেকে পাসপোর্ট নির্বাচন করুন।'},
  manpower: {enTitle:'Contact manpower',enDescription:'Select a passport from your authorized Passport List.',title:'কন্টাক্ট ম্যানপাওয়ার', amount:7356, description:'আপনার অনুমোদিত Passport List থেকে পাসপোর্ট নির্বাচন করুন।'},
  mofa_finger: {title:'মোফা ও ফিঙ্গার',enTitle:'MOFA & Fingerprint',amount:5000,description:'অনুমোদিত Passport List থেকে পাসপোর্ট নির্বাচন করুন।',enDescription:'Select a passport from your authorized Passport List.'},
} as const;
export type PaidService = keyof typeof paidServices;
/** New quotes only. Persisted requests retain their original amount. */
export function paidServiceAmount(company:CompanyId,service:PaidService):number {return company==='alislah'&&service==='medical'?20000:paidServices[service].amount;}
export type PassportOption = {id:string; name:string; passport_no:string; staff:string};
export type ServiceRequest = {id:string; company:CompanyId; service:PaidService; amount:number; candidate_name:string; passport_no:string; passport_id:string|null; has_document:boolean; payment_state:string; work_state:'waiting'|'queued'|'in_progress'|'completed'; created_at:string; invoice_id:string|null};
export type PaidServicesSnapshot = {company:CompanyId; role:'Staff'|'HR'|'Admin'|'Operations'; requests:ServiceRequest[];paymentOrigin?:string|null};
export const passportCopyMaxBytes = 4 * 1024 * 1024;
export const paidServiceBucket = 'paid-service-passports';
export function isPaidService(value:unknown):value is PaidService {return typeof value==='string' && Object.hasOwn(paidServices,value);}
export function validRequestId(value:unknown):value is string {return typeof value==='string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);}
export function passportNumber(value:unknown):string {if(typeof value!=='string')throw Error('PASSPORT_NUMBER_REQUIRED');const normalized=value.trim().toUpperCase();if(!/^[A-Z0-9-]{4,24}$/.test(normalized))throw Error('INVALID_PASSPORT_NUMBER');return normalized;}
export function serviceInput(value:unknown) {
  if(!value||typeof value!=='object'||Array.isArray(value))throw Error('INVALID_SERVICE_REQUEST');
  const v=value as Record<string,unknown>;
  if(!isCompanyId(v.company)||!isPaidService(v.service)||!validRequestId(v.requestId))throw Error('INVALID_SERVICE_REQUEST');
  if(v.service==='medical') {
    if(typeof v.name!=='string'||v.name.trim().length<2||v.name.trim().length>160||/[\u0000-\u001f]/.test(v.name))throw Error('CANDIDATE_NAME_REQUIRED');
    return {company:v.company,service:v.service,requestId:v.requestId,passportId:null,name:v.name.trim(),passportNo:passportNumber(v.passportNo)};
  }
  if(typeof v.passportId!=='string'||!/^\d{1,18}$/.test(v.passportId))throw Error('SELECT_PASSPORT');
  return {company:v.company,service:v.service,requestId:v.requestId,passportId:v.passportId,name:null,passportNo:null};
}
export function serviceHref(company:CompanyId){return company==='alislah'?'/management/dashboard/paid-services':`/management/companies/${company}?module=paid-services`;}
export const paymentLabels:Record<string,string>={awaiting_payment:'পেমেন্ট বাকি',checkout_creating:'পেমেন্ট লিংক প্রস্তুত হচ্ছে',checkout_ready:'পেমেন্ট বাকি',payment_pending:'পেমেন্ট যাচাইয়ের অপেক্ষায়',payment_review:'পেমেন্টের অবস্থা যাচাই প্রয়োজন',paid:'পেমেন্ট সম্পন্ন'};
export const workLabels:Record<ServiceRequest['work_state'],string>={waiting:'পেমেন্টের অপেক্ষায়',queued:'কাজ শুরুর অপেক্ষায়',in_progress:'কাজ চলছে',completed:'কাজ সম্পন্ন'};
