import {modules as originalModules,navigationGroups as originalGroups} from '@/components/command-center/modules';
import {hasCompanyFinance,type IsolatedCompanyId} from '@/lib/companies/catalog';
import {canOpenCompanySection} from '@/lib/companies/module-access';
export const navigationGroups=[...originalGroups,
 {id:'finance-center',label:'Finance Center',paths:['/finance-center']},
 {id:'reports',label:'Company reports',paths:['/reports']},
 {id:'work-center',label:'Work Center',paths:['/work-center']},
 {id:'staff',label:'Staff directory',paths:['/staff-list']},
 {id:'office',label:'Office & categories',paths:['/office-categories']},
 {id:'work-categories',label:'Work Categories',paths:['/work-category-catalogue']},
 {id:'tools',label:'All tools',paths:['/tools']},
 {id:'account',label:'My account',paths:['/profile']},
];
const routes:Record<string,string>={'':'overview','/whatsapp-chat':'leads','/follow-ups':'followups','/passports':'passports','/passports/workflow':'workflow','/money-receipt':'receipts','/paid-services':'paid-services','/finance-center':'expenses','/staff-list':'staff','/rider-tasks':'rider','/work-center':'work-center','/office-categories':'office-categories','/work-category-catalogue':'categories','/reports':'reports','/profile':'account','/tools':'tools'};
export const moduleHref=(suffix:string,company:IsolatedCompanyId='thawabet')=>`/management/companies/${company}${Object.hasOwn(routes,suffix)&&routes[suffix]!=='overview'?`?module=${hasCompanyFinance(company)&&suffix==='/finance-center'?'commissions':routes[suffix]}`:''}`;
export const visibleModules=(profile:unknown,company:IsolatedCompanyId='thawabet')=>{
 const role=(profile as {role?:string}|null)?.role;
 return originalModules.filter(item=>Object.hasOwn(routes,item[1])&&canOpenCompanySection(company,role,hasCompanyFinance(company)&&item[1]==='/finance-center'?'commissions':routes[item[1]]));
};
export function activeModule(_pathname:string,resource?:string|null){return originalModules.find(item=>Object.hasOwn(routes,item[1])&&routes[item[1]]===(resource||'overview'));}
