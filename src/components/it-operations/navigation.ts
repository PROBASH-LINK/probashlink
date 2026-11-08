import {hasCompanyFinance,isCompanyId,type CompanyId} from '@/lib/companies/catalog';
import type {OperationDestination,OperationsSection} from './model';

export type OperationsLink={id:OperationDestination;bn:string;en:string;href:string;icon:string};
type Definition=Omit<OperationsLink,'href'>;
const definitions:readonly Definition[]=[
 {id:'passports',bn:'পাসপোর্ট তালিকা',en:'Passport list',icon:'passports'},
 {id:'workflow',bn:'পিপি ওয়ার্কফ্লো',en:'PP workflow',icon:'workflow'},
 {id:'medical',bn:'মেডিকেল সেন্টার',en:'Medical center',icon:'medical'},
 {id:'takamol',bn:'তাকামল সেন্টার',en:'Takamol center',icon:'takamol'},
 {id:'bmet',bn:'বিএমইটি সেন্টার',en:'BMET center',icon:'bmet'},
 {id:'services',bn:'পেইড সার্ভিস',en:'Paid services',icon:'services'},
 {id:'inbox',bn:'কোম্পানির ইনবক্স',en:'My assigned inbox',icon:'inbox'},
 {id:'followups',bn:'ফলো-আপ',en:'Follow-ups',icon:'followups'},
 {id:'tools',bn:'সহায়ক টুলস',en:'Tools',icon:'tools'},
 {id:'fit-card',bn:'ফিট কার্ড সারাংশ',en:'Fit Card summary',icon:'fit-card'},
 {id:'tracking',bn:'পাসপোর্টের অগ্রগতি',en:'Passport progress',icon:'tracking'},
 {id:'reports',bn:'কাজের রিপোর্ট',en:'Work reports',icon:'reports'},
];
const legacy:Partial<Record<OperationDestination,string>>={
 passports:'/passports',workflow:'/passports/workflow',medical:'/work-center?tab=medical',
 takamol:'/work-center?tab=takamol',bmet:'/work-center?tab=bmet',services:'/paid-services',
 inbox:'/whatsapp-chat',followups:'/follow-ups',tools:'/tools','fit-card':'/tools/fit-card',reports:'/reports',
};
const isolated:Partial<Record<OperationDestination,string>>={
 passports:'passports',workflow:'workflow',services:'paid-services',inbox:'leads',followups:'followups',reports:'reports',
};
function companyHome(company:CompanyId){return company==='alislah'?'/management/dashboard':`/management/companies/${company}`;}

/** Presentation follows the verified role; destination APIs still enforce record authorization. */
export function operationsHref(company:CompanyId,destination:OperationDestination,role?:string):string|null {
 if(!['Admin','Operations'].includes(role??'')||!isCompanyId(company))return null;
 if(company==='alislah'&&destination==='workflow')return null;
 const base=companyHome(company);
 if(role==='Operations'){
  if(destination==='home')return base;
  if(['company','reports','tracking','medical','takamol','bmet'].includes(destination))return null;
  if(destination==='tools'&&company!=='alislah')return `${base}?module=tools`;
 }
 if(destination==='home')return `${base}?view=operations`;
 if(destination==='company')return base;
 if(company==='alislah'){
  if(destination==='tracking')return '/smart-tracking';
  return Object.hasOwn(legacy,destination)?`${base}${legacy[destination]}`:null;
 }
 if(destination==='medical'||destination==='takamol'||destination==='bmet'){
  // Mahmuda/Ayman use one Services workspace; their work-center ignores these tabs.
  return hasCompanyFinance(company)?null:`${base}?module=work-center&tab=${destination}`;
 }
 return Object.hasOwn(isolated,destination)?`${base}?module=${isolated[destination]}`:null;
}

/** Reject duplicate selectors so nested or ambiguous URLs never opt into this workspace. */
export function operationsWorkspaceSelected(company:CompanyId,role:string|undefined,pathname:string,params:Pick<URLSearchParams,'get'|'getAll'>):boolean {
 if(!['Admin','Operations'].includes(role??'')||!isCompanyId(company)||pathname!==companyHome(company))return false;
 const views=params.getAll('view'),modules=params.getAll('module');
 if(role==='Operations')return views.length<=1&&modules.length<=1&&(modules.length===0||modules[0]==='overview');
 return views.length===1&&views[0]==='operations'&&(company==='alislah'?modules.length===0:modules.length===0||modules.length===1&&modules[0]==='overview');
}

export function operationsSectionHref(company:CompanyId,section:OperationsSection,preview=false,scenario='normal'):string {
 if(!isCompanyId(company))return '#';
 const selected=['today','processing','channels','automation','tools','reports'].includes(section)?section:'today';
 const query=new URLSearchParams(preview?{company,ops:selected,scenario}:{view:'operations',ops:selected});
 return `${preview?'/upgrade-preview/it-operations':companyHome(company)}?${query}`;
}

export function operationsLinks(company:CompanyId,role?:string):OperationsLink[] {
 return definitions.flatMap(entry=>{
  const href=operationsHref(company,entry.id,role);
  if(!href)return [];
  const labels=entry.id==='reports'&&hasCompanyFinance(company)?{bn:'পাসপোর্টের হিসাব',en:'Passport accounts'}:{};
  return [{...entry,...labels,href}];
 });
}
