import {companies, type CompanyId} from './companies';
import {controlLinks, scopeRows, type CompanyScope, type ControlLink} from './control-center';
import {combinedMetrics, type CompanyMetrics, type MasterSnapshot} from './model';

export type SectionCompany = {id:CompanyId; name:string; metrics:CompanyMetrics|null; checkedAt:string|null; links:ControlLink[]};
export type SectionMetric = keyof CompanyMetrics;
export function sectionCompanies(snapshot:MasterSnapshot|null, scope:CompanyScope, query=''):SectionCompany[]{
 const rows=scopeRows(snapshot,scope), needle=query.trim().toLocaleLowerCase();
 return Object.values(companies).filter(company=>scope==='all'||company.id===scope).map(company=>{
  const row=rows.find(item=>item.id===company.id);
  return {id:company.id,name:company.name,metrics:row?.status==='available'?row.metrics:null,checkedAt:row?.checkedAt??null,links:controlLinks(company.id).filter(link=>link.id!=='export')};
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
