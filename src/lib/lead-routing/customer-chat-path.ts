import {isCompanyId,type CompanyId} from '@/lib/companies/catalog';

export function staffCustomerChatHref(company:CompanyId,username?:string):string|null{
 if(!isCompanyId(company)||!username?.trim()||username==='.'||username==='..'||/[\/\\\u0000-\u001f\u007f]/.test(username))return null;
 try{return `/management/${company}/${encodeURIComponent(username)}/customer-chat`;}
 catch{return null;}
}
