import {companies,isCompanyId,type CompanyId} from './companies';
import {masterModules,masterModuleHref,type MasterModuleId} from './menu-routes';

/** Navigation labels and destinations only; access is still checked by each page. */
export const masterNavigation = [
 {id:'overview',label:'Overview',group:'Master management',keywords:['dashboard','home','summary','ড্যাশবোর্ড','সারাংশ']},
 {id:'companies',label:'Agencies',group:'Master management',keywords:['agency','company','offices','এজেন্সি','কোম্পানি','অফিস']},
 {id:'staff',label:'Staff Access',group:'Master management',keywords:['staff','team','permissions','HR','Admin','স্টাফ','কর্মী','অনুমতি']},
 {id:'menus',label:'Agency menus',group:'Agency operations',keywords:['agency','company','menu','directory','কোম্পানি','মেনু']},
 {id:'operations',label:'Operations',group:'Master management',keywords:['work','follow-up','followups','leads','কাজ','লিড','ফলোআপ']},
 {id:'reports',label:'Portfolio report',group:'Master management',keywords:['reports','portfolio','comparison','export','রিপোর্ট','তুলনা']},
 {id:'settings',label:'Access & settings',group:'Account & settings',keywords:['settings','access','permissions','account','সেটিংস','অনুমতি']},
] as const;
export type MasterNavigationId = typeof masterNavigation[number]['id'];
export type MenuSearchItem = {
 id:string;
 label:string;
 group:string;
 href:string;
 keywords:readonly string[];
 kind:'master'|'ai'|'module'|'workspace';
};
export const MENU_SEARCH_QUERY_LENGTH=120;

const moduleKeywords:Record<MasterModuleId,readonly string[]> = {
 crm:['crm','inbox','conversation','WhatsApp','কথোপকথন','ইনবক্স'],
 followups:['follow-up','followups','ফলো-আপ'],
 workflow:['workflow','medical','takamol','takamul','mofa','finger','okala','visa','manpower','ওয়ার্কফ্লো','মেডিকেল','তাকামুল','মফা','ফিঙ্গার','ওকালা','ভিসা','ম্যানপাওয়ার'],
 'paid-services':['paid','services','payment','সার্ভিস','পেমেন্ট'],
 visa:['visa','workflow','application','ভিসা','আবেদন','প্রক্রিয়া'],
 finance:['finance','accounts','money','হিসাব','টাকা','অর্থ'],
 ksa:['Saudi','expenses','finance','খরচ','সৌদি','হিসাব'],
 rider:['rider','tasks','team','রাইডার','কাজ'],
 work:['work','operations','team','কাজ'],
 offices:['office','categories','company','অফিস','ক্যাটাগরি','কোম্পানি'],
 'work-categories':['work','category','categories','trade','Normal','B2B','কাজ','ক্যাটাগরি','পেশা'],
 tools:['tools','utility','টুলস'],
 'fit-card':['fit','medical','summary','ফিট','মেডিকেল'],
 reports:['report','reports','company','রিপোর্ট','কোম্পানি'],
 profile:['profile','account','প্রোফাইল'],
};

export function menuSearchItems(company:CompanyId):MenuSearchItem[] {
 if(!isCompanyId(company))return [];
 const companyKeywords=[company,companies[company].name];
 return [
  {id:'master:hourly-assignments',label:'Daily staff assignments',group:'Master reports',href:`/admin/reports/hourly?company=${company}`,keywords:['daily','24 hours','দিন','দৈনিক','hourly','assignments','staff','chats','replies','awaiting','ঘণ্টা','ঘণ্টাভিত্তিক','বরাদ্দ','স্টাফ','চ্যাট','উত্তর','বাকি','রিপোর্ট',...companyKeywords],kind:'master'},
  ...masterNavigation.map(item=>({
   id:`master:${item.id}`,label:item.label,group:item.group,
   href:item.id==='staff'?`/admin/staff?company=${company}`:`/admin?view=${item.id}&company=${company}`,
   keywords:[...item.keywords,...companyKeywords],kind:'master' as const,
  })),
  {id:'central:services',label:'কেন্দ্রীয় সার্ভিস ও ফি',group:'Central services',href:`/admin/central-services?company=${company}`,keywords:['medical','takamul','manpower','fees','payment','মেডিকেল','তাকামুল','মানপাওয়ার','সার্ভিস','ফি',...companyKeywords],kind:'workspace'},
  ...(company==='alislah'?[{id:'medical:payments',label:'মেডিক্যাল পেমেন্ট যাচাই',group:'Agency operations · finance',href:'/admin/medical-payments',keywords:['medical','payment','verification','bank','qr','proof','receipt','মেডিক্যাল','মেডিকেল','পেমেন্ট','যাচাই','ব্যাংক','স্ক্রিনশট','রসিদ',...companyKeywords],kind:'workspace' as const}]:[]),
  ...(company==='alislah'&&process.env.NEXT_PUBLIC_TAKAMOL_WORKFLOW_ENABLED==='true'?[{id:'takamol:payments',label:'তাকামুল পেমেন্ট যাচাই',group:'Agency operations · finance',href:'/admin/takamol-payments',keywords:['takamol','takamul','payment','verification','bank','proof','তাকামুল','তাকামোল','পেমেন্ট','যাচাই','ব্যাংক','প্রমাণ',...companyKeywords],kind:'workspace' as const}]:[]),
  ...(company==='alislah'?[{id:'ai:marketing',label:'Marketing Agent',group:'AI & learning',href:'/admin/marketing?company=alislah',keywords:['marketing','ads','content','মার্কেটিং','বিজ্ঞাপন','কনটেন্ট','এজেন্ট',...companyKeywords],kind:'ai' as const}]:[]),
  {id:'ai:workspace',label:'AI Workspace',group:'AI & learning',href:`/admin/ai/workspace?company=${company}`,keywords:['AI','agent','marketing','এআই','মার্কেটিং',...companyKeywords],kind:'ai'},
  {id:'ai:learning',label:'Learning Studio',group:'AI & learning',href:`/admin/ai/control?company=${company}`,keywords:['AI','learning','lesson','শেখা','শিক্ষা','লেসন',...companyKeywords],kind:'ai'},
  ...masterModules.filter(item=>item[company]!==null).map(item=>({
   id:`module:${item.id}`,label:item.label,group:`Agency operations · ${item.group}`,
   href:masterModuleHref(company,item.id),keywords:[...moduleKeywords[item.id],...companyKeywords],kind:'module' as const,
  })),
  {id:'workspace:company',label:`${companies[company].name} workspace`,group:'Agency workspace',href:company==='alislah'?'/management/dashboard':`/management/agencies/${company}`,keywords:['workspace','company','office','এজেন্সি','কোম্পানি','অফিস',...companyKeywords],kind:'workspace'},
 ];
}

function normalized(value:string):string {
 return value.normalize('NFKC').toLowerCase().trim().replace(/\s+/gu,' ');
}

/** AND matching prevents an unrelated menu from matching only one query word. */
export function searchMenus(company:CompanyId,query:string):MenuSearchItem[] {
 if(!isCompanyId(company)||typeof query!=='string'||query.length>MENU_SEARCH_QUERY_LENGTH)return [];
 const wanted=normalized(query);
 if(!wanted)return [];
 const tokens=[...new Set(wanted.split(' '))];
 return menuSearchItems(company).map((item,index)=>{
  const label=normalized(item.label),keywords=item.keywords.map(normalized);
  const searchable=[label,normalized(item.group),...keywords].join(' ');
  if(!tokens.every(token=>searchable.includes(token)))return null;
  let score=label===wanted?1000:label.startsWith(wanted)?700:label.includes(wanted)?500:0;
  for(const token of tokens){
   score+=label.split(' ').includes(token)?100:label.includes(token)?60:
    keywords.some(keyword=>keyword===token)?40:keywords.some(keyword=>keyword.startsWith(token))?20:0;
  }
  return {item,index,score};
 }).filter((result):result is {item:MenuSearchItem;index:number;score:number}=>result!==null)
  .sort((a,b)=>b.score-a.score||a.index-b.index).map(result=>result.item);
}
