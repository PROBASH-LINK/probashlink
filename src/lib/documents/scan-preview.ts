import {isCompanyId} from '../companies/catalog';
import {isUuid} from '../security/policy';
import {legacyGatewayUrl,legacyReadReference} from './legacy-reference';

/** Format hints affect display only; document permission remains server-side. */
export function isPdfDocument(value:unknown):boolean {
 if(typeof value!=='string')return false;
 if(/^data:application\/pdf;base64,JVBERi0/i.test(value))return true;
 const legacy=legacyReadReference(value);
 if(legacy==='invalid')return false;
 if(legacy)return /\.pdf$/i.test(legacy.name);
 try{return /\.pdf$/i.test(new URL(value,'https://probashlink.com').pathname);}catch{return false;}
}

/** Preserve inline scans and private adapters without embedding executable URLs. */
export function passportScanPreview(value:unknown):{url:string;kind:'pdf'|'image'}|null {
 if(typeof value!=='string'||!value||/[\u0000-\u001f\u007f]/.test(value))return null;
 if(value.startsWith('data:')){
  if(!/^data:(?:image\/(?:jpeg|png|webp|gif)|application\/pdf);base64,[A-Za-z0-9+/]+=*$/i.test(value))return null;
  if(value.startsWith('data:application/pdf')&&!isPdfDocument(value))return null;
  return {url:value,kind:isPdfDocument(value)?'pdf':'image'};
 }
 const legacy=legacyReadReference(value);
 if(legacy==='invalid')return null;
 if(legacy)return {url:legacyGatewayUrl(legacy),kind:/\.pdf$/i.test(legacy.name)?'pdf':'image'};
 try{
  const url=new URL(value,'https://probashlink.com');
  const reader=/^\/api\/passport-reader\/document\/([a-f0-9-]+)\.(jpg|png|webp|pdf)\?company=([a-z]+)$/i.exec(value);
  const companyScan=/^\/api\/companies\/(thawabet|srp|mahmuda|ayman)\/passport-document\/[1-9]\d{0,15}$/.test(value);
  const relative=companyScan||value.startsWith('/api/operations/document?')||!!reader&&isUuid(reader[1])&&isCompanyId(reader[3]);
  if(url.protocol!=='https:'||url.username||url.password||url.hash||(!relative&&!value.startsWith('https://')))return null;
  return {url:value,kind:isPdfDocument(value)?'pdf':'image'};
 }catch{return null;}
}
