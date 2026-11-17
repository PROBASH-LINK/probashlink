'use client';
import {useCallback,useRef} from 'react';
import {checkedSupplierSnapshot,VISA_SUPPLIER_COUNTRY,type VisaSupplierAction,type VisaSupplierSnapshot} from './model';
export * from './model';
export const VISA_SUPPLIERS_UPDATED='probashlink:visa-suppliers-updated';
export class VisaSupplierError extends Error {constructor(public code:string){super(code);}}
async function responseData(response:Response):Promise<VisaSupplierSnapshot>{
  let body:unknown;
  try{body=await response.json();}catch{throw new VisaSupplierError('VISA_SUPPLIER_UNAVAILABLE');}
  if(!response.ok)throw new VisaSupplierError(body&&typeof body==='object'&&'error' in body&&typeof body.error==='string'?body.error:'VISA_SUPPLIER_UNAVAILABLE');
  try{return checkedSupplierSnapshot(body);}catch{throw new VisaSupplierError('VISA_SUPPLIER_UNAVAILABLE');}
}
export async function readVisaSuppliers(){
  return responseData(await fetch('/api/visa-suppliers?country='+encodeURIComponent(VISA_SUPPLIER_COUNTRY),{credentials:'same-origin',cache:'no-store'}));
}
export async function saveVisaSupplier(requestId:string,action:VisaSupplierAction,data:Record<string,unknown>){
  const result=await responseData(await fetch('/api/visa-suppliers',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({country:VISA_SUPPLIER_COUNTRY,requestId,action,data})}));
  window.dispatchEvent(new Event(VISA_SUPPLIERS_UPDATED));return result;
}
/** A network retry reuses its request identity, while a later intentional payment is a new operation. */
export function useVisaSupplierCommand(){
  const ids=useRef(new Map<string,string>());
  return useCallback(async(action:VisaSupplierAction,data:Record<string,unknown>)=>{
    const signature=JSON.stringify([action,data]);
    const requestId=ids.current.get(signature)??crypto.randomUUID();ids.current.set(signature,requestId);
    const result=await saveVisaSupplier(requestId,action,data);ids.current.delete(signature);return result;
  },[]);
}
export function visaSupplierError(error:unknown,bn:boolean){
  const code=error instanceof VisaSupplierError?error.code:'';
  const t=(en:string,bengali:string)=>bn?bengali:en;
  if(/PREVIEW/.test(code))return t('This preview is read only.','এই প্রিভিউতে সংরক্ষণ করা যাবে না।');
  if(/ACCESS|SIGN_IN|SESSION|ORGANIZATION/.test(code))return t('Sign in with Master access.','Master অনুমতি নিয়ে প্রবেশ করুন।');
  if(/DUPLICATE|ALREADY_EXISTS/.test(code))return t('This supplier already exists.','এই সরবরাহকারী আগে থেকেই আছেন।');
  if(/CHANGED|CONFLICT|ALREADY_ZERO/.test(code))return t('This record changed. Refresh the ledger.','তথ্য বদলেছে। হিসাব রিফ্রেশ করুন।');
  if(/INVALID|REQUIRED|NOT_FOUND/.test(code))return t('Check the fields and selected record.','ঘরের তথ্য ও বাছাই করা রেকর্ড মিলিয়ে দেখুন।');
  return t('The ledger could not confirm this request. Retry with the same details.','অনুরোধটি নিশ্চিত হয়নি। একই তথ্য রেখে আবার চেষ্টা করুন।');
}
