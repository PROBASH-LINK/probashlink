import {isCompanyId, hasCompanyFinance, type CompanyId} from '@/lib/companies/catalog';
import type {NavigationCounts} from '@/components/command-center/ManagementNavigation';

export type CompanyAdminPage = 'today' | 'leads' | 'passports' | 'workflow' | 'receipts' | 'services'
  | 'clearance' | 'lead-list' | 'followups' | 'lead-reports' | 'reports' | 'finance' | 'tools' | 'profile'
  | 'categories' | 'staff' | 'office' | 'settlements' | 'commissions' | 'central' | 'operations' | 'all-tools';
export type CompanyAdminIcon = 'overview' | 'leads' | 'passports' | 'workflow' | 'receipts' | 'services'
  | 'reports' | 'staff' | 'categories' | 'office' | 'tools' | 'profile' | 'followups';
export type CompanyAdminEntry = {id:CompanyAdminPage; href:string; bn:string; en:string; icon:CompanyAdminIcon};
type Definition = Omit<CompanyAdminEntry,'href'>;

const core:Definition[] = [
  {id:'today',bn:'আজকের কাজ',en:'Today',icon:'overview'},
  {id:'leads',bn:'লিড সেন্টার',en:'Lead Center',icon:'leads'},
  {id:'passports',bn:'পাসপোর্ট তালিকা',en:'Passport List',icon:'passports'},
  {id:'workflow',bn:'ওয়ার্কফ্লো',en:'Workflow',icon:'workflow'},
  {id:'receipts',bn:'মানি রিসিপ্ট',en:'Money Receipts',icon:'receipts'},
  {id:'clearance',bn:'ক্লিয়ারেন্সে জমা',en:'SEND TO CLEARANCE',icon:'receipts'},
  {id:'services',bn:'পেইড সার্ভিস',en:'Paid Services',icon:'services'},
];
const extra:Definition[] = [
  {id:'all-tools',bn:'সব সুবিধা',en:'All tools',icon:'tools'},
  {id:'operations',bn:'আইটি ও অপারেশনস',en:'IT & Operations',icon:'tools'},
  {id:'lead-list',bn:'লিড তালিকা',en:'Lead list',icon:'leads'},
  {id:'followups',bn:'ফলো-আপ',en:'Follow-ups',icon:'followups'},
  {id:'lead-reports',bn:'লিড কাজের রিপোর্ট',en:'Lead work reports',icon:'reports'},
  {id:'reports',bn:'রিপোর্ট',en:'Reports',icon:'reports'},
  {id:'central',bn:'কেন্দ্রীয় সার্ভিস ও ফি',en:'Central services & fees',icon:'services'},
  {id:'categories',bn:'কাজের ক্যাটাগরি',en:'Work Categories',icon:'categories'},
  {id:'staff',bn:'স্টাফ তালিকা',en:'Staff directory',icon:'staff'},
  {id:'office',bn:'অফিসের হিসাব',en:'Office accounts',icon:'office'},
  {id:'settlements',bn:'অফিসের পরিশোধযোগ্য হিসাব',en:'Office dues & settlements',icon:'receipts'},
  {id:'commissions',bn:'স্টাফ কমিশন',en:'Staff commissions',icon:'staff'},
  {id:'finance',bn:'ফাইন্যান্স সেন্টার',en:'Finance Center',icon:'office'},
  {id:'tools',bn:'সহায়ক টুলস',en:'Tools',icon:'tools'},
  {id:'profile',bn:'আমার প্রোফাইল',en:'My profile',icon:'profile'},
];
const legacy:Partial<Record<CompanyAdminPage,string>> = {
  today:'',leads:'/whatsapp-chat',passports:'/passports',workflow:'/passports/workflow',receipts:'/money-receipt',
  clearance:'/send-to-clearance',services:'/paid-services',reports:'/reports',finance:'/finance-center',tools:'/tools',profile:'/profile',
};
const isolated:Partial<Record<CompanyAdminPage,string>> = {
  today:'',leads:'leads',passports:'passports',workflow:'workflow',receipts:'receipts',services:'paid-services',
  'all-tools':'tools',profile:'account',reports:'reports',categories:'categories',staff:'staff',office:'expenses',settlements:'settlements',commissions:'commissions',
};
const financeOnly = new Set<CompanyAdminPage>(['categories','office','settlements','commissions']);

/** Navigation only. Existing server/session checks still authorize every destination. */
export function companyAdminHref(company:CompanyId, page:CompanyAdminPage):string|null {
  if(!isCompanyId(company)||company==='alislah'&&page==='workflow')return null;
  if(page==='operations')return `${company==='alislah'?'/management/dashboard':`/management/companies/${company}`}?view=operations`;
  const advanced=hasCompanyFinance(company);
  if(financeOnly.has(page)&&!advanced)return null;
  if(page==='central')return advanced?null:`/management/central-services/${company}`;
  if(page==='lead-list'||page==='followups'||page==='lead-reports'){
    const base=companyAdminHref(company,'leads');
    const view=page==='lead-list'?'leads':page==='followups'?'followups':'reports';
    return `${base}${company==='alislah'?'?':'&'}view=${view}`;
  }
  const mapping=company==='alislah'?legacy:isolated;
  if(!Object.hasOwn(mapping,page))return null;
  const suffix=mapping[page];
  return company==='alislah'?`/management/dashboard${suffix}`:`/management/companies/${company}${suffix?`?module=${suffix}`:''}`;
}

export function companyAdminNavigation(company:CompanyId, role?:string):{core:CompanyAdminEntry[];extra:CompanyAdminEntry[]} {
  if(role!=='Admin'||!isCompanyId(company))return {core:[],extra:[]};
  const entries=(definitions:Definition[])=>definitions.flatMap(definition=>{
    const href=companyAdminHref(company,definition.id);
    if(!href)return [];
    const labels=definition.id==='reports'&&hasCompanyFinance(company)?{bn:'পাসপোর্টের আর্থিক রিপোর্ট',en:'Passport financial report'}:definition.id==='reports'&&company!=='alislah'?{bn:'CRM ও অপারেশনস রিপোর্ট',en:'CRM & operations report'}:{};
    return [{...definition,...labels,href}];
  });
  return {core:entries(core),extra:entries(extra)};
}

export function activeCompanyAdminPage(company:CompanyId, pathname:string, params:Pick<URLSearchParams,'get'>):CompanyAdminPage|null {
  if(!isCompanyId(company))return null;
  if(pathname===`/management/central-services/${company}`)return 'central';
  if(company==='alislah'){
    const base='/management/dashboard';
    if(pathname===`${base}/passports/workflow`||pathname.startsWith(`${base}/passports/workflow/`))return null;
    if(pathname===base)return 'today';
    // Longest path first prevents Workflow being mistaken for Passport List.
    const candidates=Object.entries(legacy).filter(([,suffix])=>suffix).sort((a,b)=>b[1]!.length-a[1]!.length);
    return (candidates.find(([,suffix])=>pathname===base+suffix||pathname.startsWith(base+suffix+'/'))?.[0] as CompanyAdminPage|undefined)??null;
  }
  if(pathname!==`/management/companies/${company}`)return null;
  const section=params.get('module');
  if(!section||section==='overview')return 'today';
  if(hasCompanyFinance(company)){
    if(section==='work-center')return 'services';
    if(section==='transactions')return 'settlements';
    if(section==='costs')return 'office';
  }
  return (Object.entries(isolated).find(([id,value])=>value===section&&companyAdminHref(company,id as CompanyAdminPage))?.[0] as CompanyAdminPage|undefined)??null;
}

export function companyAdminBadge(page:CompanyAdminPage, counts:NavigationCounts):number|null {
  const value=page==='leads'?counts.total:page==='passports'?counts.passportsThisMonth:page==='receipts'?counts.receiptsPending:null;
  return typeof value==='number'&&Number.isSafeInteger(value)&&value>=0?value:null;
}
