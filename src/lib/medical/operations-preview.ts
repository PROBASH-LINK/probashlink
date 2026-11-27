import {medicalMarketingEnabled} from './marketing-preview';

export const operationsApi='/api/medical/operations';
export const managerOperationsPath='/medical/operations';
export const masterOperationsPath='/admin/medical';

export function isMasterOperationsPath(pathname:string){
  return pathname===masterOperationsPath||pathname===masterOperationsPath+'/configuration';
}

export function medicalOperationsEnabled(host:string){
  // Use the same explicitly opt-in, fixture-only local launch conditions.
  return medicalMarketingEnabled(host);
}
export const operationsViews={
  today:'আজকের কাজ',orders:'অর্ডার ও পার্টনার',review:'যাচাই ও অনুমোদন',exceptions:'সমস্যা ও অভিযোগ',finance:'হিসাব ও রিপোর্ট',
  complaints:'অভিযোগ ব্যবস্থাপনা',partners:'পার্টনার পারফরম্যান্স',marketing:'মার্কেটিং পর্যালোচনা',
  automation:'অটোমেশন নিয়ন্ত্রণ',audit:'পরিবর্তনের ইতিহাস',executive:'মাস্টারের মেডিকেল সারসংক্ষেপ',configuration:'লোকাল নীতি ও ব্যাকআপ',
} as const;
export type OperationsPageView=keyof typeof operationsViews;
export function isOperationsView(view:unknown):view is OperationsPageView{
  return typeof view==='string'&&Object.hasOwn(operationsViews,view);
}
export const masterOperationsView=(view:OperationsPageView)=>view==='executive'||view==='configuration';
export const operationalActions=[
  'sync','simulate','claim','escalate','resolve','automation','policy','delegate','revoke','preferences','summary',
] as const;
