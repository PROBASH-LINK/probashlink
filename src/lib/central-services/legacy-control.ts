import {centralCompany,type CentralConfig,type CentralOrderRecord} from './contracts';

/** Presentation preflight only. Database triggers independently enforce every write. */
export function medicalEntryReady(config:CentralConfig,orders:CentralOrderRecord[],passportNo:string):boolean {
 return config.featureEnabled&&orders.some(o=>o.company===config.company&&o.service==='medical'&&o.passportNo===passportNo&&o.isCurrent!==false&&o.passportId===null&&
  !['rejected','refunded'].includes(o.fee.state)&&(['submitted','approved'].includes(o.fee.state)||o.exceptions.some(e=>e.action==='passport_entry'&&!e.revokedAt&&Date.parse(e.expiresAt)>Date.now()))&&!o.work.held&&o.documents.some(d=>d.kind==='passport_copy'));
}
export const protectedWorkflowFields=new Set([
 'medical_status','medical_date','medical_progress','fit_card_status','is_medical_done',
 'takamol_ticket_status','takamol_status','takamol_progress','takamol_pdf','is_takamol_done',
 'processing_office','mofa_status','tasheer_status','visa_submission_status','is_in_visa_excel','visa_status','visa_issued_date','visa_pdf',
 'bmet_training_status','bmet_status','bmet_progress','manpower_date','training_pdf','finger_pdf','manpower_pdf',
 'ticket_status','flight_date','in_room_date','in_work_date','iqama_no',
]);
export function centralWorkspacePath(company:unknown){if(!centralCompany(company))throw Error('INVALID_COMPANY');return `/management/central-services/${company}`;}
