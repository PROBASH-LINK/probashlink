import {fromMinorUnits,toMinorUnits} from '@/lib/finance/money';
import type {MedicalLanguage,MedicalText} from '@/lib/medical/ui-preferences';

export type Pair=readonly [english:string,bengali:string];

export const scopes=['customer','partner','manager','master','operations'] as const;
export type FinanceScope=typeof scopes[number];
export const isFinanceScope=(value:string):value is FinanceScope=>scopes.some(scope=>scope===value);
export const titles:Record<FinanceScope,Pair>={customer:['My payments and receipts','আমার পেমেন্ট ও রসিদ'],partner:['Partner payables','পার্টনারের প্রাপ্য'],manager:['Medical manager finance review','মেডিকেল ম্যানেজারের অর্থ পর্যালোচনা'],master:['Master medical finance report','মাস্টারের মেডিকেল অর্থ প্রতিবেদন'],operations:['Medical finance operations','মেডিকেল অর্থ কার্যক্রম']};
export const roles:Record<'customer'|'partner'|'manager'|'master'|'maker'|'checker'|'poster',Pair> = {customer:['Customer','গ্রাহক'],partner:['Partner','পার্টনার'],manager:['Medical manager','মেডিকেল ম্যানেজার'],master:['Master','মাস্টার'],maker:['Proposer','প্রস্তাবকারী'],checker:['Approver','অনুমোদনকারী'],poster:['Ledger poster','হিসাব লিপিবদ্ধকারী']};
export const numeric = new Intl.NumberFormat('bn-BD',{maximumFractionDigits:2});
export const numericEn = new Intl.NumberFormat('en-GB',{maximumFractionDigits:2});
export function taka(value:number,lang:MedicalLanguage='bn') {
  const amount=Number(fromMinorUnits(BigInt(value)));
  return lang==='en'?'BDT '+numericEn.format(amount):numeric.format(amount)+' টাকা';
}
export function financeDate(iso:string,lang:MedicalLanguage='bn') {
  return new Intl.DateTimeFormat(lang==='en'?'en-GB':'bn-BD',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Dhaka'}).format(new Date(iso));
}
export function asMinor(amount:string) {
  const normalized=amount.trim().replace(/[০-৯]/g,char=>String('০১২৩৪৫৬৭৮৯'.indexOf(char)));
  try {const minor=Number(toMinorUnits(normalized));return Number.isSafeInteger(minor)&&minor>0?minor:null;} catch {return null;}
}
export class FinanceHttpError extends Error {constructor(readonly status:number,readonly code:string){super(code);}}
export async function api<T>(resource:'finance'|'partner'|'customer',query:string|Record<string,unknown>):Promise<T> {
  const get=typeof query==='string';
  const response=await fetch('/api/medical/'+resource+(get?'?view='+encodeURIComponent(query):''),{credentials:'same-origin',cache:'no-store',
    method:get?'GET':'POST',...(get?{}:{headers:{'Content-Type':'application/json'},body:JSON.stringify(query)})});
  const data=await response.json().catch(()=>null);
  if (!response.ok||!data) throw new FinanceHttpError(response.status,data?.error??'invalid_response');
  return data;
}
export function errorLabel(error:unknown,t:MedicalText=(_en,bn)=>bn) {
  if (!(error instanceof FinanceHttpError)) return t('Connection unavailable. When the connection returns, try the same request again.','সংযোগ পাওয়া যাচ্ছে না। সংযোগ ফিরলে একই অনুরোধ আবার চেষ্টা করুন।');
  if (error.status===401 || error.status===403) return t('The current session does not have access to this finance workspace.','এই হিসাবে বর্তমান সেশনের প্রবেশাধিকার নেই।');
  if (error.status===409) return t('The ledger or approval status has changed. Check the latest information.','হিসাব বা অনুমোদনের অবস্থা বদলেছে। সর্বশেষ তথ্য মিলিয়ে নিন।');
  if (error.status===404) return t('This ledger or reference was not found in the current session.','এই হিসাব বা রেফারেন্স বর্তমান সেশনে পাওয়া যায়নি।');
  if (error.status===429) return t('Too many attempts in a row. Please try again shortly.','পরপর একাধিক চেষ্টা হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।');
  if (error.status===400 || error.status===422) return t('Check the order, amount, reason and reference.','অর্ডার, পরিমাণ, কারণ ও রেফারেন্স মিলিয়ে দেখুন।');
  return t('The finance records could not be loaded. Please try again.','হিসাব আনা যায়নি। আবার চেষ্টা করুন।');
}
