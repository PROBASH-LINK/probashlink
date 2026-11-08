import {isCompanyId,type CompanyId} from '@/lib/companies/catalog';
export function aiCompany(value:unknown):CompanyId|null {return isCompanyId(value)?value:null;}
export function masterAiHref(section:string,company:CompanyId){return `/admin/ai/${section}?company=${company}`;}
export function companyApprovalOwner(owner:string,company:CompanyId){return `${owner}:company:${company}`;}
