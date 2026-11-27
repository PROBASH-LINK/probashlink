import type {CompanyId} from './companies';

const moduleDefinitions = [
 {id:'crm',label:'CRM inbox',group:'CRM',alislah:'/whatsapp-chat',thawabet:'leads'},
 {id:'followups',label:'Follow-ups',group:'CRM',alislah:null,thawabet:'followups'},
 {id:'workflow',label:'Workflow',group:'Visa & Workflow',alislah:'/passports/workflow',thawabet:'workflow'},
 {id:'paid-services',label:'Paid Services',group:'Finance',alislah:'/paid-services',thawabet:'paid-services'},
 {id:'visa',label:'Visa Center',group:'Visa & Workflow',alislah:'/visa-apply',thawabet:null},
 {id:'finance',label:'Finance Center',group:'Finance',alislah:'/finance-center',thawabet:'expenses'},
 {id:'ksa',label:'KSA Expenses',group:'Finance',alislah:'/ksa-expenses',thawabet:'costs'},
 {id:'rider',label:'Rider Tasks',group:'Team & Operations',alislah:'/rider-tasks',thawabet:'rider'},
 {id:'work',label:'Work Center',group:'Team & Operations',alislah:'/work-center',thawabet:'work-center'},
 {id:'offices',label:'Office & Categories',group:'Team & Operations',alislah:'/office-categories',thawabet:'office-categories'},
 {id:'work-categories',label:'Work Categories',group:'Team & Operations',alislah:null,thawabet:null,mahmuda:'categories'},
 {id:'tools',label:'Tools',group:'Tools',alislah:'/tools',thawabet:'tools'},
 {id:'fit-card',label:'Fit Card Summary',group:'Tools',alislah:'/tools/fit-card',thawabet:'fit-card'},
 {id:'reports',label:'Reports',group:'Reports & Settings',alislah:'/reports',thawabet:'reports'},
 {id:'profile',label:'My Profile',group:'Reports & Settings',alislah:'/profile',thawabet:'account'},
] as const;
export const masterModules=moduleDefinitions.map(module=>({...module,srp:module.thawabet,mahmuda:'mahmuda' in module?module.mahmuda:module.thawabet,ayman:'mahmuda' in module?module.mahmuda:module.thawabet}));
export type MasterModuleId = typeof masterModules[number]['id'];
export const masterModuleHref=(company:CompanyId,module:string)=>`/admin/companies/${company}/${module}`;
export function masterDestination(href:string,company:CompanyId):string {
 const url=new URL(href,'https://workspace.invalid');
 if(url.origin!=='https://workspace.invalid')return href;
 const match=masterModules.find(item=>company==='alislah'
  ? item.alislah!==null&&url.pathname===`/management/dashboard${item.alislah}`
  : item[company]!==null&&[`/management/agencies/${company}`,`/management/companies/${company}`].includes(url.pathname)&&url.searchParams.get('module')===item[company]);
 if(!match)return href;
 url.searchParams.delete('module');
 return masterModuleHref(company,match.id)+(url.searchParams.size?`?${url.searchParams}`:'')+url.hash;
}
