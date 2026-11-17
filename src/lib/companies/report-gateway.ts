import {companyFunctionUrl,type IsolatedCompanyId} from './catalog';
export type CompanyReport={company:IsolatedCompanyId;currency:'BDT';generatedAt:string;conversations:number;leads:number;passports:number;activePassports:number;interviews:number;staff:number;followupsToday:number;followupsOverdue:number;processing:Record<string,number>;leadsByStatus:{label:string;count:number}[];leadsBySource:{label:string;count:number}[];receiptsByStatus:{label:string;count:number;amount:string}[];expenses:{count:number;amount:string}};
export async function readThawabetReport(token:string,transport:typeof fetch=fetch,company:IsolatedCompanyId='thawabet'):Promise<CompanyReport>{
 const response=await transport(`${companyFunctionUrl(company,'workspace')}?report=1`,{headers:{Authorization:`Bearer ${token}`},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(40000)});
 if(!response.ok)throw Error(response.status===401?'SIGN_IN_REQUIRED':response.status===403?'COMPANY_ACCESS_DENIED':'COMPANY_DATA_UNAVAILABLE');
 const data=await response.json();
 if(data?.company!==company||data.currency!=='BDT'||['conversations','leads','passports','activePassports','interviews','staff','followupsToday','followupsOverdue'].some(k=>!Number.isSafeInteger(data[k])||data[k]<0)||!Array.isArray(data.leadsByStatus)||!Array.isArray(data.leadsBySource)||!Array.isArray(data.receiptsByStatus)||!data.processing)throw Error('INVALID_COMPANY_RESPONSE');
 return data;
}
