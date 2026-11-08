import {supabase} from '@/lib/supabase';
import {createMahmudaOperations} from '@/lib/companies/mahmuda-operations';
import {createAymanOperations} from '@/lib/companies/ayman-operations';
import type {CompanyId} from '@/lib/companies/catalog';
import type {ManagementProfile} from '@/components/command-center/ManagementNavigation';
import type {AccountReceipt} from './model';
import {accountsCanReadReceipts} from './navigation';

export const accountsReceiptPageSize=20;
export type AccountsReceiptPage={rows:AccountReceipt[];total:number|null;pageSize:number};
export type AccountsReceiptRequest={company:CompanyId;profile:ManagementProfile;country:string;page:number;query:string;signal:AbortSignal};
const columns='id,voucher_no,passport_id,passport_name,passport_no,date,amount,method,status,attachment_url,country';
const object=(value:unknown):value is Record<string,unknown>=>typeof value==='object'&&value!==null&&!Array.isArray(value);
const invalid=()=>new Error('ACCOUNTS_DATA_UNVERIFIED');

function id(value:unknown):string {
 if(typeof value==='number'){
  if(!Number.isSafeInteger(value)||value<=0)throw invalid();
  return String(value);
 }
 if(typeof value!=='string'||!(/^[1-9]\d{0,17}$/).test(value))throw invalid();
 return value;
}
function text(value:unknown):string {
 if(value===null||value===undefined)return '';
 if(typeof value!=='string')throw invalid();
 return value;
}
function amount(value:unknown):number {
 if((typeof value!=='number'&&typeof value!=='string')||!(/^-?(?:0|[1-9]\d{0,12})(?:\.\d{1,2})?$/).test(String(value)))throw invalid();
 const parsed=Number(value);
 if(!Number.isFinite(parsed)||Math.abs(parsed)*100>Number.MAX_SAFE_INTEGER)throw invalid();
 return parsed;
}
function attachment(value:unknown):string|null {
 if(value===null||value===undefined||value==='')return null;
 if(typeof value!=='string')throw invalid();
 try{const url=new URL(value);return url.protocol==='https:'&&!url.username&&!url.password?url.href:null;}catch{return null;}
}

/** Null/legacy status is deliberately unknown, never silently approved. */
export function parseAccountReceipt(value:unknown):AccountReceipt {
 if(!object(value))throw invalid();
 const date=text(value.date);
 if(date&&!Number.isFinite(Date.parse(date)))throw invalid();
 const status=value.status==='Pending'?'pending':value.status==='Approved'?'approved':value.status==='Rejected'?'rejected':'unknown';
 if(value.status!==null&&value.status!==undefined&&typeof value.status!=='string')throw invalid();
 return {id:id(value.id),voucher:text(value.voucher_no),passportId:value.passport_id===null||value.passport_id===undefined?null:id(value.passport_id),customer:text(value.passport_name),passportNo:text(value.passport_no),date,amount:amount(value.amount),method:text(value.method),status,attachmentUrl:attachment(value.attachment_url)};
}
function totalCount(value:unknown):number|null {
 if(value===null||value===undefined)return null;
 if(typeof value!=='number'||!Number.isSafeInteger(value)||value<0)throw invalid();
 return value;
}
function parseRows(value:unknown,total:unknown,page:number,pageSize:number,check:(row:Record<string,unknown>)=>boolean):AccountsReceiptPage {
 if(!Array.isArray(value)||value.length>pageSize)throw invalid();
 const rows=value.map(row=>{if(!object(row)||!check(row))throw invalid();return parseAccountReceipt(row);});
 if(new Set(rows.map(row=>row.id)).size!==rows.length)throw invalid();
 const count=totalCount(total);
 if(count!==null&&rows.length>0&&page*pageSize+rows.length>count)throw invalid();
 if(count!==null&&rows.length===0&&page*pageSize<count)throw invalid();
 return {rows,total:count,pageSize};
}
export function parseAlAccountsReceipts(value:unknown,total:unknown,country:string,page:number):AccountsReceiptPage {
 if(!country.trim()||!Number.isSafeInteger(page)||page<0)throw invalid();
 return parseRows(value,total,page,accountsReceiptPageSize,row=>row.country===country);
}
export function parseCompanyAccountsReceipts(value:unknown,company:'mahmuda'|'ayman',page:number):AccountsReceiptPage {
 if(!object(value)||value.company!==company||value.page!==page||!Number.isSafeInteger(page)||page<0)throw invalid();
 const pageSize=value.pageSize===undefined?accountsReceiptPageSize:value.pageSize;
 if(typeof pageSize!=='number'||!Number.isSafeInteger(pageSize)||pageSize<1||pageSize>100)throw invalid();
 return parseRows(value.rows,value.total,page,pageSize,row=>row.company===undefined||row.company===company);
}
export function accountsReceiptIdentity(company:CompanyId,profile:ManagementProfile,country:string):string {
 return JSON.stringify([company,String(profile.id),profile.username??'',profile.role??'',country]);
}
export function accountsReceiptRequestKey(identity:string,page:number,query:string,revision=0):string {
 return JSON.stringify([identity,page,query,revision]);
}
export function accountsReceiptSearch(query:string):string {
 const value=query.trim();
 if(value.length>80||/[\u0000-\u001f\u007f]/.test(value))throw new Error('ACCOUNTS_SEARCH_INVALID');
 return value;
}
/** Quoting keeps commas/quotes in user input inside each PostgREST value. */
export function accountsReceiptSearchFilter(query:string):string {
 const value=accountsReceiptSearch(query).replace(/[\\%_]/g,'\\$&');
 const pattern=JSON.stringify(`%${value}%`);
 return ['voucher_no','passport_name','passport_no'].map(field=>`${field}.ilike.${pattern}`).join(',');
}

export async function loadAccountsReceipts(request:AccountsReceiptRequest):Promise<AccountsReceiptPage> {
 const {company,profile,country,page,signal}=request;
 if(!accountsCanReadReceipts(company,profile.role)||(typeof profile.id!=='string'&&typeof profile.id!=='number')||!String(profile.id).trim())throw new Error('ACCOUNTS_ACCESS_UNAVAILABLE');
 if(!Number.isSafeInteger(page)||page<0||page>100000||!country.trim())throw invalid();
 const query=accountsReceiptSearch(request.query);
 if(signal.aborted)throw new DOMException('Aborted','AbortError');
 if(company==='alislah'){
  let read=supabase.from('money_receipts').select(columns,{count:'exact'}).eq('country',country);
  if(query)read=read.or(accountsReceiptSearchFilter(query));
  const response=await read.order('id',{ascending:false}).range(page*accountsReceiptPageSize,(page+1)*accountsReceiptPageSize-1).abortSignal(signal);
  if(response.error)throw new Error('ACCOUNTS_READ_FAILED');
  return parseAlAccountsReceipts(response.data,response.count,country,page);
 }
 // Receipt capability above excludes Staff/Admin and the other isolated companies.
 if(company!=='mahmuda'&&company!=='ayman')throw new Error('ACCOUNTS_ACCESS_UNAVAILABLE');
 const actor={name:profile.name,username:profile.username,role:profile.role!};
 const operations=company==='mahmuda'?createMahmudaOperations(actor):createAymanOperations(actor);
 const value=await operations.read('receipts',undefined,query,page);
 if(signal.aborted)throw new DOMException('Aborted','AbortError');
 return parseCompanyAccountsReceipts(value,company,page);
}
