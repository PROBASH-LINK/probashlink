import type {CompanyId} from '@/lib/companies/catalog';
import {currencyTotal, reportCurrency, type ReportCurrency} from '@/lib/company-finance/report-amounts';
import type {DailyAssignmentReportData} from '@/lib/reports/daily-assignment';
import type {CompanySnapshot} from './model';

export type Availability = 'loading'|'available'|'empty'|'denied'|'unavailable';
export type WorkFilter = 'all'|'overdue'|'today'|'new'|'unknown';
export const executivePageSize = 10;

export function exactCount(value:unknown):value is number {
  return typeof value==='number' && Number.isSafeInteger(value) && value>=0;
}

export function reportAvailability(row:CompanySnapshot|undefined, loading:boolean):Availability {
  if(loading)return 'loading';
  if(row?.reason==='access'||row?.reason==='session')return 'denied';
  if(row?.status!=='available'||!row.metrics||!Object.values(row.metrics).every(exactCount))return 'unavailable';
  const {metrics,moneyReceipts,interviews}=row;
  return Object.values(metrics).every(value=>value===0) && moneyReceipts===0 && interviews===0 ? 'empty' : 'available';
}

export function matchesExecutiveWork(row:CompanySnapshot|undefined, filter:WorkFilter, loading:boolean) {
  if(filter==='all')return true;
  const state=reportAvailability(row,loading);
  if(filter==='unknown')return state==='denied'||state==='unavailable';
  if(loading)return true;
  const metric=filter==='overdue'?'followupsOverdue':filter==='today'?'followupsToday':'newLeads';
  return (state==='available'||state==='empty') && (row?.metrics?.[metric]??0)>0;
}

export function responseAvailability(status:number):Availability {
  return status===401||status===403?'denied':'unavailable';
}

export function executivePage<T>(rows:readonly T[], page:number) {
  const pages=Math.max(1,Math.ceil(rows.length/executivePageSize));
  const current=Math.min(Math.max(0,page),pages-1);
  const start=current*executivePageSize;
  return {current,pages,items:rows.slice(start,start+executivePageSize)};
}

export type AssignmentCounts = {id:CompanyId;leadAssignments:number|null;chatAssignments:number|null;unansweredChats:number|null};
export type ExecutiveAssignments = {date:string;companies:AssignmentCounts[]};

// The daily report covers its enabled staff roster. Partial or missing
// coverage is unknown, including when an incomplete roster happens to be empty.
export function executiveAssignments(report:DailyAssignmentReportData):ExecutiveAssignments {
  return {date:report.window.date,companies:report.companies.map(({id,coverage,staff})=>{
    function sum(metric:'leadAssignments'|'chatAssignments'|'unansweredChats', complete:boolean) {
      if(!complete)return null;
      let total=0;
      for(const {totals} of staff){
        if(!exactCount(totals[metric]))return null;
        total+=totals[metric];
      }
      return exactCount(total)?total:null;
    }
    return {id,leadAssignments:sum('leadAssignments',coverage.leadAssignments==='complete'),
      chatAssignments:sum('chatAssignments',coverage.chatAssignments==='complete'),
      unansweredChats:sum('unansweredChats',coverage.unanswered==='complete')};
  })};
}

export type ExecutiveFinance = ReportCurrency & {company:CompanyId;country:string;passports:number;amountMinor:string|null;paidMinor:string|null;dueMinor:string|null};

export function executiveFinance(input:unknown,company:CompanyId,country:string):ExecutiveFinance|null {
  if(!input||typeof input!=='object')return null;
  const snapshot=input as Record<string,unknown>;
  if(snapshot.company!==company||snapshot.country!==country||!Array.isArray(snapshot.passports)||
    !Array.isArray(snapshot.commissions)||!Array.isArray(snapshot.transactions))return null;
  const passportIds=new Set<string>();
  for(const passport of snapshot.passports){
    if(!passport||typeof passport!=='object'||
      (typeof passport.id!=='string'&&!exactCount(passport.id))||!/^\d{1,19}$/.test(String(passport.id)))return null;
    const id=String(passport.id);
    if(passportIds.has(id))return null;
    passportIds.add(id);
  }
  const denomination=reportCurrency(snapshot,snapshot.passports);
  const base={company,country,...denomination,passports:passportIds.size};
  if (!denomination.currency) return {...base,amountMinor:null,paidMinor:null,dueMinor:null};
  const amount=currencyTotal(snapshot.passports,'amount',denomination.currency);
  const paid=currencyTotal(snapshot.passports,'paid',denomination.currency);
  const due=currencyTotal(snapshot.passports,'due',denomination.currency);
  if (amount===null || paid===null || due===null) return null;
  return {...base,amountMinor:amount.toString(),paidMinor:paid.toString(),dueMinor:due.toString()};
}
