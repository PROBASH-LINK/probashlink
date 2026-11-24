import type {CompanyId} from '@/lib/companies/catalog';
import {legacyGatewayOrigins,legacyGatewayUrl,legacyReadReference} from '@/lib/documents/legacy-reference';

const prefixes:Partial<Record<CompanyId,string>>={srp:'srpdoc',mahmuda:'mahmudadoc',ayman:'aymandoc'};
const uuid='[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}';
const privateReference=new RegExp('^(srpdoc|mahmudadoc|aymandoc):'+uuid+'$','i');
const readerFile=new RegExp('^/api/passport-reader/document/'+uuid+'\\.(pdf|jpg|png|webp)$','i');

export function operationDocumentUrl(value:unknown,context:{company:CompanyId;id:string|number;field:'passport_scan'|'person_photo'}) {
  if(typeof value!=='string'||!value||!context||/[\\\\\u0000-\u001f\u007f]/.test(value))return null;
  const {company,id,field}=context;
  const ref=privateReference.exec(value);
  if(ref){
    if(prefixes[company]!==ref[1]||!['passport_scan','person_photo'].includes(field)||
       !/^[1-9]\d{0,15}$/.test(String(id))||!Number.isSafeInteger(Number(id)))return null;
    return '/api/operations/document?'+new URLSearchParams({company,id:String(id),field});
  }
  if(company==='alislah'){
    const legacy=legacyReadReference(value);
    if(legacy==='invalid')return null;
    if(legacy)return legacyGatewayUrl(legacy);
  }
  try{
    const url=new URL(value,'https://probashlink.com');
    if(!(legacyGatewayOrigins as readonly string[]).includes(url.origin)||url.username||url.password||url.hash||
       !readerFile.test(url.pathname)||url.searchParams.size!==1||url.searchParams.get('company')!==company)return null;
    return url.pathname+'?'+new URLSearchParams({company});
  }catch{return null;}
}
