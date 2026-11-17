/** Public branding only. Never put credentials or authorization in this catalogue. */
export const companies = {
  alislah: {id:'alislah',name:'AL ISLAH INTERNATIONAL',license:'RL-1628',domain:'alislahint.com',whatsapp:'+8801321586501',initials:'AI',color:'#007f68'},
  thawabet: {id:'thawabet',name:'Thawabet Recruiting Agency',license:'RL-1439',domain:'thawabetra.com',whatsapp:'+8801977742644',initials:'TR',color:'#3058bb'},
  srp: {id:'srp',name:'S.R.P. International Ltd.',license:'RL-33',domain:'srprl33.com',whatsapp:'',initials:'SRP',color:'#004b32'},
  mahmuda: {id:'mahmuda',name:'Mahmuda Global',license:'',domain:'mahmudaglobal.com',whatsapp:'+8801737728089',initials:'MG',color:'#071221'},
  ayman: {id:'ayman',name:'AYMAN TOURS & TRAVELS',license:'',domain:'flyayman.com',whatsapp:'+966562522994',initials:'AT',color:'#10263D'},
} as const;
export type CompanyId = keyof typeof companies;
export type IsolatedCompanyId = Exclude<CompanyId,'alislah'>;
export const companyLabels:Record<CompanyId,string>={alislah:'AL ISLAH RL-1628',thawabet:'THAWABET RL-1439',srp:'SRP INT RL-33',mahmuda:'MAHMUDA GLOBAL',ayman:'FLY AYMAN'};
export const companyDetails={
 thawabet:{address:'30, Purana Paltan Lane, Gulf Tower, 3rd Floor, Paltan, Dhaka-1000',phone:'+880 1977-742644',logo:'/images/thawabet-logo.png'},
 srp:{address:'Ka-09, Kuratoli, Khilkhet, Dhaka-1229, 1st Floor',phone:'',logo:'/images/srp-logo.png',banner:'/images/srp-opportunities-banner.png',accent:'#b98516'},
 mahmuda:{address:'Sha-95/2, Level-03, Behind Fuji Tower, Uttar Badda, Dhaka, Bangladesh, 1212',phone:'',logo:'/images/mahmuda-global-logo-20261021.png',accent:'#c9982a',affiliation:'রিক্রুটিং লাইসেন্সধারী প্রতিষ্ঠান (RL-33)-এর সহযোগী প্রতিষ্ঠান',facebook:'https://www.facebook.com/mahmudaglobal'},
 ayman:{address:'Al Rimal, Exit 8, Riyadh, Saudi Arabia',phone:'+966 56 252 2994',logo:'/company-logos/ayman.png',accent:'#C6A15B',affiliation:'রিক্রুটিং লাইসেন্সধারী প্রতিষ্ঠান (RL-33)-এর সহযোগী প্রতিষ্ঠান',facebook:''},
} as const;
export function isIsolatedCompanyId(value:unknown):value is IsolatedCompanyId{return value==='thawabet'||value==='srp'||value==='mahmuda'||value==='ayman';}
/** Feature selection only. Every request still requires its own verified tenant access. */
export function hasCompanyFinance(value:unknown):value is 'mahmuda'|'ayman'{return value==='mahmuda'||value==='ayman';}
export function isolatedCompanyHome(company:IsolatedCompanyId){return `/management/companies/${company}`;}
export function companyApiPath(company:IsolatedCompanyId,resource:string){return `/api/companies/${company}/${resource}`;}
/** These allowlists bind routes to one company's functions; no fallback tenant. */
export const companyServices={
 thawabet:{accessRpc:'app_my_thawabet_access',functionPrefix:'company'},
 srp:{accessRpc:'app_my_srp_access',functionPrefix:'srp'},
 mahmuda:{accessRpc:'app_my_mahmuda_access',functionPrefix:'mahmuda'},
 ayman:{accessRpc:'app_my_ayman_access',functionPrefix:'ayman'},
} as const;
export function companyFunctionUrl(company:IsolatedCompanyId,service:string){
 if(!isIsolatedCompanyId(company)||!['workspace','whatsapp','messenger','ai'].includes(service))throw Error('INVALID_COMPANY_SERVICE');
 return `https://qxuxaymcsrjpzjserwzd.supabase.co/functions/v1/${companyServices[company].functionPrefix}-${service}`;
}
export function isCompanyId(value:unknown):value is CompanyId {
  return typeof value==='string' && Object.hasOwn(companies,value);
}
/** A cache key must include company AND verified user; selection is not permission. */
export function companyCacheScope(company:CompanyId,userId:string,resource:string):readonly string[] {
  if(!isCompanyId(company)||!userId.trim()||!resource.trim())throw Error('INVALID_COMPANY_SCOPE');
  return ['company',company,'user',userId,resource];
}
