import {fromMinorUnits,toMinorUnits} from '@/lib/finance/money';

export const scopes=['customer','partner','manager','master','operations'] as const;
export type FinanceScope=typeof scopes[number];
export const isFinanceScope=(value:string):value is FinanceScope=>scopes.some(scope=>scope===value);
export const titles:Record<FinanceScope,string>={customer:'আমার পেমেন্ট ও রসিদ',partner:'পার্টনারের প্রাপ্য',manager:'মেডিকেল ম্যানেজারের অর্থ পর্যালোচনা',master:'মাস্টারের মেডিকেল অর্থ প্রতিবেদন',operations:'মেডিকেল অর্থ কার্যক্রম'};
export const roles = {customer:'গ্রাহক',partner:'পার্টনার',manager:'মেডিকেল ম্যানেজার',master:'মাস্টার',maker:'প্রস্তাবকারী',checker:'অনুমোদনকারী',poster:'হিসাব লিপিবদ্ধকারী'};
export const numeric = new Intl.NumberFormat('bn-BD',{maximumFractionDigits:2});
export function taka(value:number) {
  return numeric.format(Number(fromMinorUnits(BigInt(value))))+' টাকা';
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
export function errorLabel(error:unknown) {
  if (!(error instanceof FinanceHttpError)) return 'সংযোগ পাওয়া যাচ্ছে না। সংযোগ ফিরলে একই অনুরোধ আবার চেষ্টা করুন।';
  if (error.status===401 || error.status===403) return 'এই হিসাবে বর্তমান সেশনের প্রবেশাধিকার নেই।';
  if (error.status===409) return 'হিসাব বা অনুমোদনের অবস্থা বদলেছে। সর্বশেষ তথ্য মিলিয়ে নিন।';
  if (error.status===404) return 'এই হিসাব বা রেফারেন্স বর্তমান সেশনে পাওয়া যায়নি।';
  if (error.status===429) return 'পরপর একাধিক চেষ্টা হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।';
  if (error.status===400 || error.status===422) return 'অর্ডার, পরিমাণ, কারণ ও রেফারেন্স মিলিয়ে দেখুন।';
  return 'হিসাব আনা যায়নি। আবার চেষ্টা করুন।';
}
