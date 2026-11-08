import {hasCompanyFinance,isIsolatedCompanyId,type IsolatedCompanyId} from '@/lib/companies/catalog';

/** Destination presentation uses the same existing role allowance as the server page.
 * This is not a substitute for the RPC/API tenant and record-level authorization. */
export function canOpenCompanySection(company:IsolatedCompanyId,role:string|undefined,section:string):boolean {
 if(!isIsolatedCompanyId(company))return false;
 if(!['overview','leads','followups','passports','workflow','staff','receipts','expenses','costs','commissions','transactions','settlements','rider','categories','work-center','office-categories','paid-services','reports','connections','account','tools'].includes(section))return false;
 if(!['owner','admin','hr','staff','operations','Admin','HR','Staff','Operations'].includes(role??''))return false;
 const normalized=role?.toLowerCase();
 if(normalized==='operations'&&section==='commissions')return hasCompanyFinance(company);
 if(normalized==='operations')return ['overview','leads','followups','passports','workflow','work-center','paid-services','account','tools'].includes(section);
 if(normalized==='owner'||normalized==='admin')return true;
 if(['overview','leads','followups','passports','paid-services','account','tools'].includes(section))return true;
 if(normalized==='hr'&&section==='workflow')return true;
 return hasCompanyFinance(company)&&['commissions','work-center',...(normalized==='hr'?['receipts','staff','reports','settlements','transactions','expenses','costs']:[])].includes(section);
}

export function companyAccountHref(company:import('./catalog').CompanyId){return company==='alislah'?'/management/dashboard/profile':`/management/companies/${company}?module=account`;}

export type CompanyTool={section:string;label:string;group:string;capability:string;detail:string};
export function companyTools(company:IsolatedCompanyId,role:string|undefined):CompanyTool[]{
 const finance=hasCompanyFinance(company),staff=['staff','operations'].includes(role?.toLowerCase()??''),restrictedOps=role?.toLowerCase()==='operations',operations=company!=='thawabet';
 const rows:CompanyTool[]=[
  {section:'leads',label:'Lead Center',group:'CRM',capability:'Live workspace',detail:staff?'নিজের দায়িত্বপ্রাপ্ত লিড ও কথোপকথন। পাঠানোর অনুমতি ও channel status ইনবক্সে দেখা যাবে।':'কোম্পানির লিড, কথোপকথন ও কাজের রিপোর্ট। পাঠানোর অনুমতি ও channel status ইনবক্সে দেখা যাবে।'},
  {section:'followups',label:'Follow-ups',group:'CRM',capability:'View',detail:'নির্ধারিত যোগাযোগের তালিকা; লিড খুলে কাজ করুন।'},
  {section:'passports',label:'Passport list',group:'Operations',capability:operations?'Manage permitted records':'Read only',detail:staff?'নিজের দায়িত্বপ্রাপ্ত পাসপোর্ট; অনুমোদিত কাজ রেকর্ডের ভেতরে।':operations?'পাসপোর্ট ও প্রয়োজনীয় তথ্য পরিচালনা।':'বর্তমান রেকর্ড দেখা যায়; এই workspace-এ তৈরি বা সম্পাদনা চালু নেই।'},
  {section:'workflow',label:'Processing workflow',group:'Operations',capability:operations?'Manage permitted stages':'Read only',detail:'পাসপোর্টের ধাপভিত্তিক অবস্থা।'},
  {section:'paid-services',label:'Paid services',group:'Finance',capability:'Role based actions',detail:'সেবা, বুকিং ও পেমেন্ট; অনুমোদনের ক্ষমতা আপনার ভূমিকা অনুযায়ী।'},
  {section:'receipts',label:'Money receipts',group:'Finance',capability:operations?'Role based actions':'Read only',detail:operations?'রসিদ তৈরি বা অনুমোদনের জন্য রসিদের অনুমোদিত controls ব্যবহার করুন।':'রসিদ দেখা যায়; তৈরি বা অনুমোদন এখানে চালু নেই।'},
  {section:'expenses',label:finance?'Office accounts':'Savings & debt',group:'Finance',capability:finance?'Role based actions':'Read only',detail:finance?'অফিসের হিসাব; ব্যক্তিগত actual cost/profit এই তালিকার অংশ নয়।':'সঞ্চয় ও দেনার বর্তমান রেকর্ড দেখা যায়; পরিশোধ রেকর্ড করা এখানে চালু নেই।'},
  {section:'commissions',label:staff?'My commissions':'Staff commissions',group:'Finance',capability:finance?'Role based actions':'Read only',detail:staff?'শুধু নিজের কমিশনের হিসাব।':'কমিশন ও পরিশোধের তথ্য।'},
  {section:'settlements',label:'Office dues & settlements',group:'Finance',capability:finance?'Role based actions':'Read only',detail:'পাওনা ও পরিশোধের রেকর্ড।'},
  {section:'reports',label:finance?'Passport financial report':'CRM & operations report',group:'Reports',capability:'View',detail:finance?'পাসপোর্টের বুকিং, সংগ্রহ ও পাওনার হিসাব। Lead কাজের রিপোর্ট Lead Center-এর Reports-এ।':'লিডের বর্তমান অবস্থা, পাসপোর্ট ও রসিদের সারাংশ; এটি সব কোম্পানির একত্র হিসাব নয়।'},
  {section:'work-center',label:restrictedOps?'Processing workflow':finance?'Service workspace':'Work Center',group:'Operations',capability:restrictedOps?'Company passports':finance?'Role based actions':'Read only',detail:restrictedOps?'নিজ কোম্পানির সব পাসপোর্ট ও workflow; লিড ও মেসেজ নিজের বরাদ্দের।':finance?'পেইড সার্ভিসের একই workspace।':'Medical, Takamol ও BMET-এর বর্তমান তালিকা দেখা যায়।'},
  {section:'office-categories',label:'Office & categories',group:'Administration',capability:'Read only',detail:'বর্তমান অফিস ও কাজের ক্যাটাগরি দেখা যায়।'},
  {section:'staff',label:'Staff directory',group:'Administration',capability:'Read only',detail:'কর্মীদের তালিকা; login ও role পরিবর্তন Master-এর Staff Access থেকে হয়।'},
  {section:'account',label:'My account',group:'Account',capability:'Own account only',detail:'নিজের যোগাযোগের তথ্য, password ও sign-out।'},
 ];
 rows.push({section:'categories',label:'Work categories',group:'Administration',capability:finance?'Role based actions':'Read only',detail:'কোম্পানির প্রকাশিত কাজের ক্যাটাগরি।'});
 return rows.filter(row=>canOpenCompanySection(company,role,row.section));
}
