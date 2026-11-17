import type {LegacyCharge} from '@/lib/alislah-ksa-work/legacy';
export type ExpenseRow = Record<string, unknown>;
const id = (value: unknown) => {const result=Number(value);if(!Number.isSafeInteger(result)||result<1)throw Error('Expense record identity could not be verified.');return result;};
const text = (value: unknown) => {if(value==null)return '';if(typeof value!=='string')throw Error('Expense record text could not be verified.');return value;};
const amount = (value: unknown) => {if((typeof value!=='string'&&typeof value!=='number')||String(value).trim()===''||!Number.isFinite(Number(value)))throw Error('Expense amount could not be verified.');return Number(value);};
export const visaLedgerSource: unique symbol=Symbol('visa-ledger-source');
export type VisaLedgerRow=ExpenseRow&{[visaLedgerSource]:ExpenseRow;id:number;party:string;date:string;subject:string;send_by:string;received_by:string;amount:number;note:string};
export function visaLedgerRow(row:ExpenseRow):VisaLedgerRow{return {...row,[visaLedgerSource]:row,id:id(row.id),party:text(row.party),date:text(row.date),subject:text(row.subject),send_by:text(row.send_by),received_by:text(row.received_by),amount:amount(row.amount),note:text(row.note)};}
export type KsaCandidate=ExpenseRow&{id:number;name:string;passport_no:string;category:string;status:string;ksa_status:string;ksa_status_note:string;flight_date:string;iqama_no:string;staff:string;date:string;processing_office:string;office:string;admin:string;canonicalCharge?:LegacyCharge};
export function ksaCandidate(row:ExpenseRow):KsaCandidate{return {...row,id:id(row.id),name:text(row.name),passport_no:text(row.passport_no),category:text(row.category),status:text(row.status),ksa_status:text(row.ksa_status),ksa_status_note:text(row.ksa_status_note),flight_date:text(row.flight_date),iqama_no:text(row.iqama_no),staff:text(row.staff),date:text(row.date),processing_office:text(row.processing_office),office:text(row.office),admin:text(row.admin)};}
export type AssigneeRate={id?:number;assignee_name:string;work_amount:number;kafala_amount:number};
export function assigneeRate(row:ExpenseRow):AssigneeRate{return {...(row.id==null?{}:{id:id(row.id)}),assignee_name:text(row.assignee_name),work_amount:amount(row.work_amount),kafala_amount:amount(row.kafala_amount)};}
export type PaymentRecord={id:number;assignee_name:string;amount:number;payment_method:string;date:string;note?:string;created_at:string};
export function paymentRecord(row:ExpenseRow):PaymentRecord{return {id:id(row.id),assignee_name:text(row.assignee_name),amount:amount(row.amount),payment_method:text(row.payment_method),date:text(row.date),note:text(row.note),created_at:text(row.created_at)};}
