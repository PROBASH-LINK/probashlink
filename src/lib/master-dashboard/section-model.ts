import {companies, type CompanyId} from './companies';
import {controlLinks, scopeRows, type CompanyScope, type ControlLink} from './control-center';
import {combinedMetrics, type CompanyMetrics, type CompanyReadFailure, type MasterSnapshot} from './model';

export type SectionCompany = {id:CompanyId; name:string; metrics:CompanyMetrics|null; moneyReceipts?:number; checkedAt:string|null; reason?:CompanyReadFailure; links:ControlLink[]};
export type SectionMetric = keyof CompanyMetrics;
const statusLabels = {
 loading: ['আসছে…','Loading…'],
 empty: ['কোনো রেকর্ড নেই','No records'],
 available: ['তথ্য পাওয়া গেছে','Available'],
 configuration: ['রিপোর্টের উৎস কনফিগার করা নেই','Report source is not configured'],
 access: ['রিপোর্টের অনুমতি নেই','Report access denied'],
 session: ['সেশন যাচাই প্রয়োজন','Report session needs verification'],
 unavailable: ['রিপোর্টের উৎস সাড়া দিচ্ছে না','Report source not responding'],
} as const;

export function sectionCompanyStatus(row: Pick<SectionCompany,'metrics'|'moneyReceipts'|'reason'>, loading: boolean) {
 if(loading)return statusLabels.loading;
 if(row.metrics)return row.moneyReceipts===0&&Object.values(row.metrics).every(value=>value===0)?statusLabels.empty:statusLabels.available;
 return row.reason&&Object.hasOwn(statusLabels,row.reason)?statusLabels[row.reason]:statusLabels.unavailable;
}


const reportStatusLabels = {
 loading:['তথ্য হালনাগাদ হচ্ছে','Updating report'],
 available:['রিপোর্ট পাওয়া গেছে','Report available'],
 pending:['রিপোর্ট এখনও লোড হয়নি','Report not loaded'],
 configuration:['রিপোর্টের উৎস কনফিগার করা নেই','Report source not configured'],
 access:['রিপোর্ট দেখার অনুমতি নেই','Report access denied'],
 session:['সেশন যাচাই প্রয়োজন','Report session needs verification'],
 unavailable:['রিপোর্ট পাওয়া যায়নি','Report unavailable'],
} as const;

export function reportStatus(row:Pick<SectionCompany,'metrics'|'checkedAt'|'reason'>|undefined,loading:boolean) {
 if(loading)return reportStatusLabels.loading;
 if(row?.metrics)return reportStatusLabels.available;
 if(!row?.checkedAt)return reportStatusLabels.pending;
 return row.reason&&Object.hasOwn(reportStatusLabels,row.reason)?reportStatusLabels[row.reason]:reportStatusLabels.unavailable;
}
export function sectionCompanies(snapshot:MasterSnapshot|null, scope:CompanyScope, query=''):SectionCompany[]{
 const rows=scopeRows(snapshot,scope), needle=query.trim().toLocaleLowerCase();
 return Object.values(companies).filter(company=>scope==='all'||company.id===scope).map(company=>{
  const row=rows.find(item=>item.id===company.id);
  return {id:company.id,name:company.name,metrics:row?.status==='available'?row.metrics:null,moneyReceipts:row?.moneyReceipts,checkedAt:row?.checkedAt??null,reason:row?.reason,links:controlLinks(company.id).filter(link=>link.id!=='export')};
 }).filter(company=>!needle||[company.name,...company.links.flatMap(link=>[link.bn,link.en,link.descriptionBn,link.descriptionEn])].join(' ').toLocaleLowerCase().includes(needle));
}
export function sectionSummary(snapshot:MasterSnapshot|null,scope:CompanyScope){
 const rows=scopeRows(snapshot,scope),expected=scope==='all'?Object.keys(companies).length:1;
 const available=rows.filter(row=>row.status==='available'&&row.metrics);
 return {total:combinedMetrics(available),available:available.length,expected,complete:available.length===expected};
}
/** Unknown counts sort last and remain unknown. No inferred financial or delivery states. */
export function sortSectionCompanies(rows:SectionCompany[],metric:SectionMetric|'name'){
 return [...rows].sort((a,b)=>metric==='name'?a.name.localeCompare(b.name):
  (b.metrics?.[metric]??-1)-(a.metrics?.[metric]??-1)||a.name.localeCompare(b.name));
}
export function groupedSectionLinks(rows:SectionCompany[],query=''){
 const needle=query.trim().toLocaleLowerCase();
 const groups=new Map<string,{link:ControlLink;destinations:{company:CompanyId;name:string;href:string}[]}>();
 for(const company of rows)for(const link of company.links){
  if(needle&&![company.name,link.bn,link.en,link.descriptionBn,link.descriptionEn].join(' ').toLocaleLowerCase().includes(needle))continue;
  const entry=groups.get(link.id)??{link,destinations:[]};
  entry.destinations.push({company:company.id,name:company.name,href:link.href});groups.set(link.id,entry);
 }
 return [...groups.values()];
}
