import {companyFunctionUrl,type IsolatedCompanyId} from './catalog';
/** Server-only caller passes its verified session; the remote gateway verifies it again. */
export async function readThawabetOverview(accessToken:string,transport:typeof fetch=fetch,company:IsolatedCompanyId='thawabet'){
 if(!accessToken||!/^[-A-Za-z0-9._]+$/.test(accessToken)||accessToken.length>9990)throw Error('INVALID_IDENTITY');
 const response=await transport(companyFunctionUrl(company,'workspace'),{
  headers:{Authorization:`Bearer ${accessToken}`},cache:'no-store',redirect:'error',credentials:'omit',signal:AbortSignal.timeout(25000),
 });
 if(!response.ok)throw Error(response.status===401?'SIGN_IN_REQUIRED':response.status===403?'COMPANY_ACCESS_DENIED':'COMPANY_DATA_UNAVAILABLE');
 const value=await response.json();
 if(value?.company!==company||!['owner','admin','hr','staff'].includes(value.role)||!Number.isSafeInteger(value.leads)||value.leads<0||!Number.isSafeInteger(value.newLeads)||value.newLeads<0||value.newLeads>value.leads)throw Error('INVALID_COMPANY_RESPONSE');
 return {company,role:value.role as 'owner'|'admin'|'hr'|'staff',leads:value.leads as number,newLeads:value.newLeads as number};
}
