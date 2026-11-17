import {passportRecord, type PassportRecord} from '@/components/passports/passport-types';
import type {OperationDocument} from '@/lib/companies/srp-operations';

export const workflowSource: unique symbol = Symbol('workflow-source');
const workflowTextFields = ["country", "medical_status", "takamol_ticket_status", "takamol_status", "takamol_type", "medical_date", "visa_issued_date", "flight_date", "processing_office", "police_status", "visa_status", "bmet_training_status", "bmet_status", "ticket_status", "tasheer_status", "fit_card_status", "ksa_status", "ksa_status_note", "in_room_date", "in_work_date", "iqama_no", "mobile"] as const;
export type WorkflowPassport = PassportRecord & {[K in typeof workflowTextFields[number]]: string} & {takamol_fee: string; manpower_fee: string; documents: OperationDocument[]; [workflowSource]: {id: number; [key: string]: unknown}};
export function workflowPassport(value: Record<string, unknown>): WorkflowPassport {
  const record = passportRecord(value);
  const textFields = Object.fromEntries(workflowTextFields.map(field => [field, String(value[field] ?? '')])) as {[K in typeof workflowTextFields[number]]: string};
  const documents = Array.isArray(value.documents) ? value.documents.filter((document): document is OperationDocument => typeof document === 'object' && document !== null && typeof document.id === 'string' && typeof document.url === 'string' && typeof document.purpose === 'string' && typeof document.mime === 'string') : [];
  const previous=value as Record<string | symbol, unknown>;
  const source=previous[workflowSource];
  const sourceRecord=typeof source==='object'&&source!==null&&'id' in source&&source.id===record.id ? source as {id: number; [key: string]: unknown} : {...value,id:record.id};
  return {...record,...textFields,[workflowSource]:sourceRecord,takamol_fee:String(value.takamol_fee??''),manpower_fee:String(value.manpower_fee??''),documents};
}
