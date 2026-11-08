import type {CompanyId} from '@/lib/companies/catalog';
export function operationDocumentUrl(value:unknown,context?:{company:CompanyId;id:string|number;field:'passport_scan'|'person_photo'}){
 if(typeof value!=='string'||!value.trim())return null;
 const privateRef=/^(srpdoc|mahmudadoc|aymandoc):[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.exec(value);
 if(privateRef){
  const prefix:Partial<Record<CompanyId,string>>={srp:'srpdoc',mahmuda:'mahmudadoc',ayman:'aymandoc'};
  if(!context||prefix[context.company]!==privateRef[1]||!['passport_scan','person_photo'].includes(context.field)||!/^[1-9]\d{0,17}$/.test(String(context.id))||(typeof context.id==='number'&&!Number.isSafeInteger(context.id)))return null;
  return `/api/operations/document?${new URLSearchParams({company:context.company,id:String(context.id),field:context.field})}`;
 }
 try{const url=new URL(value);return url.protocol==='https:'&&!url.username&&!url.password?url.href:null;}catch{return null;}
}
