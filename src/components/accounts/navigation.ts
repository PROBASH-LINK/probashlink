import {hasCompanyFinance,isCompanyId,type CompanyId} from '@/lib/companies/catalog';
import {allowedManagementModules} from '@/lib/security/management-access';

export type AccountsIcon = 'today'|'receipts'|'services'|'passports'|'followups'|'reports'|'expenses'|'settlements'|'tools';
export type AccountsEntry = {id:string;bn:string;en:string;href:string;icon:AccountsIcon};
type Definition = Omit<AccountsEntry,'href'> & {legacy?:string;isolated?:string;financeOnly?:boolean};

const entries:readonly Definition[] = [
  {id:'today',bn:'আজকের হিসাব',en:'Today',icon:'today',legacy:'',isolated:'overview'},
  {id:'profile',bn:'আমার অ্যাকাউন্ট',en:'My account',icon:'tools',legacy:'/profile',isolated:'account'},
  {id:'receipts',bn:'মানি রিসিপ্ট',en:'Money receipts',icon:'receipts',legacy:'/money-receipt',isolated:'receipts'},
  {id:'clearance',bn:'ক্লিয়ারেন্সে জমা',en:'SEND TO CLEARANCE',icon:'settlements',legacy:'/send-to-clearance'},
  {id:'services',bn:'সেবা ও পেমেন্ট',en:'Service payments',icon:'services',legacy:'/paid-services',isolated:'paid-services'},
  {id:'expenses',bn:'অফিসের হিসাব',en:'Office accounts',icon:'expenses',isolated:'expenses',financeOnly:true},
  {id:'settlements',bn:'অফিসের পাওনা ও পরিশোধ',en:'Office dues & settlements',icon:'settlements',isolated:'settlements',financeOnly:true},
  {id:'commissions',bn:'স্টাফের কমিশন',en:'Staff commissions',icon:'settlements',isolated:'commissions',financeOnly:true},
  {id:'reports',bn:'পাসপোর্টের হিসাব',en:'Passport accounts',icon:'reports',isolated:'reports',financeOnly:true},
  {id:'passports',bn:'পাসপোর্ট তালিকা',en:'Passport list',icon:'passports',legacy:'/passports',isolated:'passports'},
  {id:'followups',bn:'ফলো-আপ',en:'Follow-ups',icon:'followups',legacy:'/follow-ups',isolated:'followups'},
  {id:'tools',bn:'সহায়ক টুলস',en:'Tools',icon:'tools',legacy:'/tools',isolated:'tools'},
];

// Destination capabilities mirror the existing isolated company page's HR gate.
// These links are presentation only; every destination retains its server checks.
const isolatedHr = new Set(['overview','leads','followups','passports','paid-services','workflow','account','tools']);
const isolatedFinanceHr = new Set(['commissions','work-center','receipts','staff','reports','settlements','transactions','expenses','costs']);

/** Accounts is the presentation for the existing verified HR role, not a new grant. */
export function accountsNavigation(company:CompanyId,role?:string):AccountsEntry[] {
  if(role!=='HR'||!isCompanyId(company))return [];
  const legacyAllowed=allowedManagementModules(role);
  const advanced=hasCompanyFinance(company);
  return entries.flatMap(({legacy,isolated,financeOnly,...entry})=>{
    if(company==='alislah'){
      if(legacy===undefined||!legacyAllowed?.has(legacy))return [];
      return [{...entry,href:`/management/dashboard${legacy}`}];
    }
    if(!isolated||financeOnly&&!advanced)return [];
    if(!isolatedHr.has(isolated)&&!(advanced&&isolatedFinanceHr.has(isolated)))return [];
    return [{...entry,href:`/management/companies/${company}${isolated==='overview'?'':`?module=${isolated}`}`}];
  });
}

export function accountsCanReadReceipts(company:CompanyId,role?:string):boolean {
  return accountsNavigation(company,role).some(entry=>entry.id==='receipts');
}
