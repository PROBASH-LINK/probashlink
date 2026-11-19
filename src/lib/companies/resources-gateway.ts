import type {IsolatedCompanyId} from './catalog';
import {companyModules,type CompanyModule,type CompanyRows} from './modules';
export async function readCompanyModule(token:string,module:CompanyModule,page:number,search:string,workspaceUrl:string,publicKey:string,company:IsolatedCompanyId,transport:typeof fetch=fetch):Promise<CompanyRows>{
 if(!token||!/^[-A-Za-z0-9._]+$/.test(token)||token.length>9990)throw Error('INVALID_IDENTITY');
 const query=new URLSearchParams({module,page:String(page),search});
 const response=await transport(`${workspaceUrl}?${query}`,{headers:{apikey:publicKey,Authorization:`Bearer ${token}`},cache:'no-store',redirect:'error',credentials:'omit',signal:AbortSignal.timeout(40000)});
 if(!response.ok)throw Error(response.status===401?'SIGN_IN_REQUIRED':response.status===403?'COMPANY_ACCESS_DENIED':response.status===400?'INVALID_FILTER':'COMPANY_DATA_UNAVAILABLE');
 const value=await response.json();
 if(value?.company!==company||value.module!==module||value.page!==page||value.pageSize!==30||!Number.isSafeInteger(value.total)||value.total<0||!Array.isArray(value.rows)||value.rows.length>30)throw Error('INVALID_COMPANY_RESPONSE');
 const fields=companyModules[module].select.split(',');
 return {...value,rows:value.rows.map((row:Record<string,unknown>)=>Object.fromEntries(fields.map(field=>[field,['string','number','boolean'].includes(typeof row[field])?row[field]:null])))};
}
