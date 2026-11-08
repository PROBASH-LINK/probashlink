import {companies,type IsolatedCompanyId} from '@/lib/companies/catalog';
export type CompanyPreviewReader={readOnly:true;load:(resource:string)=>Promise<any[]>;company?:IsolatedCompanyId;name?:string;href?:(tab:string)=>string};
export function createCompanyReaders(company:IsolatedCompanyId){
/** Every page is verified. Failure never becomes an empty successful result. */
async function readCompanyRows(resource:string,kind:'module'|'operations'='operations',signal?:AbortSignal):Promise<any[]>{
 const rows:any[]=[];let page=1,total:number|undefined;
 do{
  const query=new URLSearchParams(kind==='module'?{module:resource,page:String(page)}:{view:'operations',resource,page:String(page)});
  const response=await fetch(`/api/companies/${company}/${kind==='module'?'modules':'read-model'}?${query}`,{cache:'no-store',signal});
  if(!response.ok)throw Error('Could not load company records. Please retry.');
  const value=await response.json();
  if(value.company!==company||value.page!==page||!Array.isArray(value.rows)||!Number.isSafeInteger(value.total)||value.total<0||value.pageSize!==30||(kind==='module'?value.module:value.resource)!==resource)throw Error('Could not verify company records.');
  if(total!==undefined&&total!==value.total)throw Error('Records changed while loading. Please retry.');
  total=value.total;if(total!>100000)throw Error('This list is too large to load. Use a filtered report.');
  if(!value.rows.length&&rows.length<total!)throw Error('Incomplete company records. Please retry.');
  rows.push(...value.rows);page++;
 }while(rows.length<total!);
 return rows;
}
const thawabetOfficeReader:CompanyPreviewReader={readOnly:true,load:async resource=>{
 const rows=await readCompanyRows(resource==='work_categories'?'categories':resource,resource==='work_categories'?'module':'operations');
 return resource==='work_categories'?rows.map(row=>({...row,country:row.destination})):rows;
},href:tab=>`/management/companies/${company}?module=office-categories&tab=${encodeURIComponent(tab)}`};
async function readCompanyWorkRows():Promise<any[]>{
 const rows:any[]=[];let page=1,total:number|undefined;
 do{
  const response=await fetch(`/api/companies/${company}/read-model?view=work-center&page=${page}`,{cache:'no-store'});
  if(!response.ok)throw Error('Could not load work records.');const data=await response.json();
  if(data.company!==company||data.page!==page||!Array.isArray(data.rows)||!Number.isSafeInteger(data.total)||data.total<0||data.total>100000||(total!==undefined&&total!==data.total))throw Error('Could not verify complete work records.');
  total=data.total;if(!data.rows.length&&rows.length<total!)throw Error('Incomplete work records.');rows.push(...data.rows);page++;
 }while(rows.length<total!);return rows;
}
const thawabetWorkReader:CompanyPreviewReader={readOnly:true,load:readCompanyWorkRows,href:tab=>`/management/companies/${company}?module=work-center&tab=${encodeURIComponent(tab)}`};

async function readCompanyPassportRows():Promise<any[]>{
 const work=await readCompanyWorkRows();const rows:any[]=[];let page=0,total:number|undefined;
 do{
  const response=await fetch(`/api/companies/${company}/read-model?view=passports&page=${page}`,{cache:'no-store'});
  if(!response.ok)throw Error('Could not load passports.');const data=await response.json();
  if(data.company!==company||data.page!==page||data.pageSize!==10||!Array.isArray(data.rows)||!Number.isSafeInteger(data.total)||data.total<0||data.total>100000||(total!==undefined&&total!==data.total))throw Error('Could not verify passports.');
  total=data.total;if(!data.rows.length&&rows.length<total!)throw Error('Incomplete passports.');rows.push(...data.rows);page++;
 }while(rows.length<total!);
 const details=new Map(work.map(row=>[row.id,row]));
 return rows.map(row=>{const detail=details.get(row.id);if(!detail)throw Error('Passport details changed. Retry.');return {...detail,...row};});
}
const thawabetFinanceReader:CompanyPreviewReader={readOnly:true,company,name:companies[company].name,load:async resource=>{
 if(resource==='passport_list')return readCompanyPassportRows();
 if(resource==='staff_list')return readCompanyRows('staff','module');
 if(resource==='staff_transactions')return readCompanyRows('transactions','module');
 if(resource==='staff_commissions'){
  const [commissions,passports]=await Promise.all([readCompanyRows('commissions','module'),readCompanyPassportRows()]);
  const byId=new Map(passports.map(row=>[row.id,row]));
  return commissions.map(row=>({...row,passport_list:byId.get(row.passport_id)??null}));
 }
 if(resource==='after_ksa_list')return readCompanyRows(resource);
 throw Error('Unsupported company resource.');
},href:tab=>`/management/companies/${company}?module=expenses&tab=${encodeURIComponent(tab)}`};

return {readCompanyRows,readCompanyWorkRows,readCompanyPassportRows,officeReader:thawabetOfficeReader,workReader:thawabetWorkReader,financeReader:thawabetFinanceReader};
}
const legacy=createCompanyReaders('thawabet');
export const {readCompanyRows,readCompanyWorkRows,readCompanyPassportRows}=legacy;
export const thawabetOfficeReader=legacy.officeReader,thawabetWorkReader=legacy.workReader,thawabetFinanceReader=legacy.financeReader;
