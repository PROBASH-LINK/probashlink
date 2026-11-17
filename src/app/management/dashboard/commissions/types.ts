import type {StaffIdentity} from '@/lib/finance/staff-identity';
export type CommissionUser={id?:string|number;name?:string;username?:string;role:string}|null;
export type CommissionStaff=StaffIdentity&{advances:number};
export type CommissionRow={id:number;passport_id:number;staff_name:string|null;amount:number|string;status:string|null;is_paid_to_staff:boolean|null;created_at:string;passport_list?:{name?:string|null;staff?:string|null;passport_no?:string|null;category?:string|null;country:string;status?:string|null}|null};
export type CommissionPassport={id:number;name:string|null;passport_no:string|null;staff:string|null;category:string|null;amount:number|null;paid:number|null;due:number|null;status:string|null;is_pp_received:boolean|null;is_delivered:boolean|null;iqama_no:string|null;country:string;date:string|null};
export type EligibleCommission=CommissionPassport&{commId:number|null;commissionAmount:number;isPaid:boolean;isOver200k:boolean;isDeliveryReady:boolean;isIqamaPending:boolean;paidAmount:number|null};

const record=(value:unknown):value is Record<string,unknown>=>typeof value==='object'&&value!==null&&!Array.isArray(value);
const identity=(value:unknown)=>{const id=Number(value);if(!Number.isSafeInteger(id)||id<1)throw Error('Commission identity could not be verified.');return id;};
const nullableText=(value:unknown)=>{if(value==null)return null;if(typeof value!=='string')throw Error('Commission text could not be verified.');return value;};
const money=(value:unknown)=>{if(value==null)return null;if((typeof value!=='number'&&typeof value!=='string')||String(value).trim()===''||!Number.isFinite(Number(value)))throw Error('Commission amount could not be verified.');return Number(value);};
const nullableFlag=(value:unknown)=>{if(value==null)return null;if(typeof value!=='boolean')throw Error('Commission status could not be verified.');return value;};
export function commissionPassport(row:Record<string,unknown>):CommissionPassport {
  const country=nullableText(row.country);if(!country)throw Error('Commission country could not be verified.');
  return {...row,id:identity(row.id),name:nullableText(row.name),passport_no:nullableText(row.passport_no),staff:nullableText(row.staff),category:nullableText(row.category),amount:money(row.amount),paid:money(row.paid),due:money(row.due),status:nullableText(row.status),is_pp_received:nullableFlag(row.is_pp_received),is_delivered:nullableFlag(row.is_delivered),iqama_no:nullableText(row.iqama_no),country,date:nullableText(row.date)};
}
export function commissionRow(row:Record<string,unknown>):CommissionRow {
  const amount=money(row.amount);if(amount===null)throw Error('Commission amount is missing.');
  const passport=row.passport_list;
  let passport_list:CommissionRow['passport_list']=null;
  if(passport!=null){
    if(!record(passport)||typeof passport.country!=='string'||!passport.country)throw Error('Commission passport could not be verified.');
    passport_list={name:nullableText(passport.name),staff:nullableText(passport.staff),passport_no:nullableText(passport.passport_no),category:nullableText(passport.category),country:passport.country,status:nullableText(passport.status)};
  }
  return {...row,id:identity(row.id),passport_id:identity(row.passport_id),staff_name:nullableText(row.staff_name),amount,status:nullableText(row.status),is_paid_to_staff:nullableFlag(row.is_paid_to_staff),created_at:nullableText(row.created_at)??'',passport_list};
}
