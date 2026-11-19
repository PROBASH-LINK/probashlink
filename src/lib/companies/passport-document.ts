import type {IsolatedCompanyId} from './catalog';
import {companyDocumentUrl} from './document-ticket';
import {isUuid} from '../security/policy';

export function passportDocumentLink(company:IsolatedCompanyId,id:number,document?:string) {
  if(!Number.isSafeInteger(id)||id<1||(document!==undefined&&!isUuid(document)))throw Error('INVALID_DOCUMENT');
  return `/api/companies/${company}/passport-document/${id}`+(document?'?document='+document:'');
}

export function signedPassportAttachment(company:IsolatedCompanyId,id:unknown,url:unknown,origin?:string) {
  if(company==='thawabet'||!isUuid(id)||typeof url!=='string')throw Error('DOCUMENT_BINDING_INVALID');
  const parts=new URL(url).pathname.split('/');
  const owner=parts.at(-2);
  if(!isUuid(owner)||parts.at(-1)!==id)throw Error('DOCUMENT_BINDING_INVALID');
  return companyDocumentUrl(company,url,owner+'/'+id,false,origin);
}
