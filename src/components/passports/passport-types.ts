import type {CompanyId} from '@/lib/companies/catalog';

export type PassportRecord = {
  id: number; name: string; passport_no: string;
  amount?: number | null; paid?: number | null; due?: number | null;
  category?: string | null; date?: string | null; staff?: string | null; status?: string | null;
  unique_id?: string | null; is_free_medical?: boolean | null;
  mobile?: string | null; whatsapp_no?: string | null; medical_fee?: string | number | null;
  passport_scan?: string | null; scanRef?: string | null; editVersion?: string;
  [key: string]: unknown;
};
export type WorkCategory = {trade: string; type?: string; rate?: number | string};
export type StaffIdentity = {id?: string | number; name: string; username?: string; phone?: string};
export type PassportReference = {id?: number; passport_no?: string; name?: string; staff?: string; unique_id?: string};
export type PassportUser = {id?: string | number; role?: string; name?: string; username?: string};
export type PassportWorkspace = {company: CompanyId; operationsPassport?: boolean; operationsScanReady?: boolean; upload: (file: File, kind: 'scan', id?: number, signal?: AbortSignal, reservation?: string) => Promise<string>; save: (action: string, input: Record<string, unknown>, signal?: AbortSignal) => Promise<unknown>};

/** Normalize the scalar fields shared by legacy and tenant passport endpoints. */
export function passportRecord(value: Record<string, unknown>): PassportRecord {
  const id=Number(value.id);
  if (!Number.isSafeInteger(id)||id<1) throw Error('Could not verify passport identity.');
  const text=(key:string)=>value[key]==null?null:String(value[key]);
  const amount=(key:string)=>value[key]==null?null:Number(value[key]);
  return {...value,id,name:String(value.name??''),passport_no:String(value.passport_no??''),amount:amount('amount'),paid:amount('paid'),due:amount('due'),category:text('category'),date:text('date'),staff:text('staff'),status:text('status'),unique_id:text('unique_id'),mobile:text('mobile'),whatsapp_no:text('whatsapp_no'),medical_fee:typeof value.medical_fee==='number'||typeof value.medical_fee==='string'?value.medical_fee:null,passport_scan:text('passport_scan'),scanRef:text('scanRef'),editVersion:typeof value.editVersion==='string'?value.editVersion:undefined,is_free_medical:typeof value.is_free_medical==='boolean'?value.is_free_medical:null};
}
export function workCategory(value: Record<string, unknown>): WorkCategory {
  return {trade:String(value.trade??''),type:typeof value.type==='string'?value.type:undefined,rate:typeof value.rate==='string'||typeof value.rate==='number'?value.rate:undefined};
}
