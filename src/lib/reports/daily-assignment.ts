import {isCompanyId, type CompanyId} from '@/lib/companies/catalog';

export const DAILY_COMPANIES: readonly CompanyId[] = ['alislah','thawabet','srp','mahmuda','ayman'];
export type DailyAssignmentFilters = {date:string;company:CompanyId|'all'};
export type DailyCoverageStatus = 'complete'|'partial'|'unavailable';
export type DailyAssignmentBucket = {
  leadAssignments:number;
  chatAssignments:number;
  uniqueNumbers:number|null;
  staffReplies:number|null;
  unansweredChats:number|null;
};
export type DailyAssignmentStaff = {key:string;name:string;active:boolean;totals:DailyAssignmentBucket};
export type DailyAssignmentCompany = {
  id:CompanyId;
  name:string;
  coverageFrom:string|null;
  coverage:{leadAssignments:DailyCoverageStatus;chatAssignments:DailyCoverageStatus;replies:DailyCoverageStatus;numbers:DailyCoverageStatus;unanswered:DailyCoverageStatus;notes:string[]};
  staff:DailyAssignmentStaff[];
};
export type DailyAssignmentReportData = {
  complete:true;
  period:'day';
  window:{date:string;start:string;end:string;asOf:string;timezone:'Asia/Dhaka'};
  companies:DailyAssignmentCompany[];
};

export function dailyReportToday(now=new Date()):string {
  return new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Dhaka',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
}
function validDate(value:string):boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;
}
export function parseDailyAssignmentRequest(params:URLSearchParams,now=new Date()):DailyAssignmentFilters {
  const date=params.get('date')||dailyReportToday(now),company=params.get('company')||'all';
  if([...params.keys()].some(key=>!['date','company'].includes(key)||params.getAll(key).length!==1)||
    !validDate(date)||date<'2000-01-01'||date>dailyReportToday(now)||(company!=='all'&&!isCompanyId(company)))throw Error('INVALID_REPORT_FILTER');
  return {date,company};
}
export function dailyAssignmentBounds(date:string) {
  if(!validDate(date))throw Error('INVALID_REPORT_FILTER');
  const start=Date.parse(`${date}T00:00:00+06:00`);
  return {start:new Date(start).toISOString(),end:new Date(start+86400000).toISOString()};
}
const object=(value:unknown):value is Record<string,unknown>=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const count=(value:unknown):value is number=>typeof value==='number'&&Number.isSafeInteger(value)&&value>=0;
const timestamp=(value:unknown):value is string=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}T/.test(value)&&Number.isFinite(Date.parse(value));
const coverageStatus=(value:unknown):value is DailyCoverageStatus=>value==='complete'||value==='partial'||value==='unavailable';

/** Missing companies, staff buckets or measurements must never silently become zero. */
export function validateDailyAssignmentReport(value:unknown,filters?:DailyAssignmentFilters):value is DailyAssignmentReportData {
  if(!object(value)||value.complete!==true||value.period!=='day'||!object(value.window)||!Array.isArray(value.companies))return false;
  const w=value.window;
  if(typeof w.date!=='string'||!validDate(w.date)||w.timezone!=='Asia/Dhaka'||!timestamp(w.start)||!timestamp(w.end)||!timestamp(w.asOf))return false;
  const bounds=dailyAssignmentBounds(w.date);
  if(Date.parse(w.start)!==Date.parse(bounds.start)||Date.parse(w.end)!==Date.parse(bounds.end)||
    Date.parse(w.asOf)<Date.parse(w.start)||Date.parse(w.asOf)>Date.now()+60000||
    (filters&&w.date!==filters.date))return false;
  const required=filters&&filters.company!=='all'?[filters.company]:DAILY_COMPANIES;
  if(value.companies.length!==required.length)return false;
  const seen=new Set<string>();
  for(const company of value.companies){
    if(!object(company)||!isCompanyId(company.id)||!required.includes(company.id)||seen.has(company.id)||
      typeof company.name!=='string'||!company.name.trim()||company.name.length>200||
      !(company.coverageFrom===null||timestamp(company.coverageFrom))||!object(company.coverage)||!Array.isArray(company.staff))return false;
    seen.add(company.id);
    const coverage=company.coverage;
    if(!['leadAssignments','chatAssignments','replies','numbers','unanswered'].every(key=>coverageStatus(coverage[key]))||
      !Array.isArray(coverage.notes)||coverage.notes.length>30||coverage.notes.some(note=>typeof note!=='string'||note.length>240))return false;
    const staffSeen=new Set<string>();
    for(const row of company.staff){
      if(!object(row)||typeof row.key!=='string'||!row.key.trim()||row.key.length>250||staffSeen.has(row.key)||
        typeof row.name!=='string'||!row.name.trim()||row.name.length>250||typeof row.active!=='boolean'||!object(row.totals))return false;
      staffSeen.add(row.key);
      const bucket=row.totals;
      if(!count(bucket.leadAssignments)||!count(bucket.chatAssignments)||
         !(bucket.uniqueNumbers===null||count(bucket.uniqueNumbers))||!(bucket.staffReplies===null||count(bucket.staffReplies))||
         !(bucket.unansweredChats===null||count(bucket.unansweredChats)))return false;
        if(bucket.uniqueNumbers!==null&&bucket.uniqueNumbers>bucket.leadAssignments+bucket.chatAssignments)return false;
        if(bucket.unansweredChats!==null&&bucket.unansweredChats>bucket.chatAssignments)return false;
        if(coverage.numbers==='unavailable'&&bucket.uniqueNumbers!==null)return false;
        if(coverage.replies==='unavailable'&&bucket.staffReplies!==null)return false;
        if(coverage.unanswered==='unavailable'&&bucket.unansweredChats!==null)return false;
    }
  }
  return true;
}
