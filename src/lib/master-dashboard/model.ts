import type {CompanyId} from '@/lib/companies/catalog';
export type CompanyMetrics = {leads:number; newLeads:number; passports:number; staff:number; conversations:number; followupsToday:number; followupsOverdue:number};
export type CompanyReadFailure = 'configuration'|'access'|'session'|'unavailable';
export type CompanySnapshot = {id:CompanyId; metrics:CompanyMetrics|null; status:'available'|'unavailable'; checkedAt:string;
  moneyReceipts?:number; interviews?:number; reason?:CompanyReadFailure; source?:'central-company-gateway'};
export type MasterSnapshot = {checkedAt:string; companies:CompanySnapshot[]};
export function combinedMetrics(rows:CompanySnapshot[]):CompanyMetrics|null {
  if (!rows.length || rows.some(row => !row.metrics || row.status !== 'available')) return null;
  const totals:CompanyMetrics={leads:0,newLeads:0,passports:0,staff:0,conversations:0,followupsToday:0,followupsOverdue:0};
  for(const row of rows) for(const key of Object.keys(totals) as (keyof CompanyMetrics)[]) {
    const value=row.metrics![key];
    if(!Number.isSafeInteger(value)||value<0) return null;
    totals[key]+=value;
    if(!Number.isSafeInteger(totals[key]))return null;
  }
  return totals;
}
