import {createHash} from 'node:crypto';
import {requireCompanyAccess} from '@/lib/companies/access';
import {companyBusinessData} from '@/lib/companies/business-data';
import {requestCompany} from '@/lib/companies/request-company';
import {requireCompanyWorkspaces} from '@/lib/companies/server-config';
import {signedPassportAttachment} from '@/lib/companies/passport-document';
import {operationDocumentUrl} from '@/lib/operations/passport-document';
import {validatePassportReaderBytes} from '@/lib/passport-reader/file-validation';
import {AccessError,accessFailure} from '@/lib/security/access';
import {isUuid} from '@/lib/security/policy';
import {privateHeaders,readBody} from '@/lib/security/http';

export const runtime='nodejs';
const limit=5*1024*1024;
const supported=new Set(['image/jpeg','image/png','image/webp','application/pdf']);

export async function GET(request:Request,{params}:{params:Promise<{id:string}>}) {
  try {
    const company=requestCompany(request),{id}=await params;
    const query=new URL(request.url).searchParams,document=query.get('document');
    if(!/^[1-9]\d*$/.test(id)||!Number.isSafeInteger(Number(id))||
       (query.size!==0&&(query.size!==1||!isUuid(document)||company==='thawabet')))throw new AccessError(400,'INVALID_DOCUMENT');
    requireCompanyWorkspaces();
    async function resolve() {
      const actor=await requireCompanyAccess(company,request);
      if(actor.profile.role==='Operations')throw new AccessError(403,'COMPANY_ACCESS_DENIED');
      const data=await companyBusinessData(actor,request);
      const q=company==='thawabet'?{view:'passport-document',id}:{view:'operations',resource:'passport',id};
      const response=await fetch(data.edgeUrl('workspace')+'?'+new URLSearchParams(Object.entries(q)),{
        headers:{apikey:data.publicKey,Authorization:'Bearer '+data.accessToken},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(20000)});
      if(!response.ok)throw new AccessError([401,403,404].includes(response.status)?response.status:503,'DOCUMENT_UNAVAILABLE');
      const value=await response.json(),record=company==='thawabet'?value:value?.passport;
      if(value?.company!==company||String(record?.id)!==id)throw new AccessError(503,'DOCUMENT_BINDING_INVALID');
      const docs=record.documents;
      const matches=document&&Array.isArray(docs)?docs.filter((row:{id?:unknown}|null)=>row?.id===document):[];
      if(document&&matches.length!==1)throw new AccessError(404,'DOCUMENT_UNAVAILABLE');
      const raw=document?company+'doc:'+document:company==='thawabet'?record.scan:record.scanRef;
      if(typeof raw!=='string'||!raw)throw new AccessError(404,'DOCUMENT_UNAVAILABLE');
      const linkedId=raw.startsWith(company+'doc:')?raw.slice(company.length+4):null;
      if(linkedId){
        const url=signedPassportAttachment(company,linkedId,document?matches[0].url:record.passport_scan,data.origin);
        return {actor:actor.user.id,identity:new URL(url).pathname,url};
      }
      const reader=operationDocumentUrl(raw,{company,id,field:'passport_scan'});
      if(reader?.startsWith('/api/passport-reader/document/'))return {actor:actor.user.id,identity:reader,reader};
      const inline=/^data:(image\/(?:jpeg|png|webp)|application\/pdf);base64,/.exec(raw);
      if(inline && raw.length<=4*Math.ceil(limit/3)+64){
        const encoded=raw.slice(inline[0].length);
        const bytes=Buffer.from(encoded,'base64');
        if(!bytes.length||bytes.length>limit||bytes.toString('base64')!==encoded)throw new AccessError(422,'DOCUMENT_CONTENT_INVALID');
        return {actor:actor.user.id,identity:createHash('sha256').update(bytes).digest('hex'),bytes,mime:inline[1]};
      }
      throw new AccessError(409,'DOCUMENT_REFERENCE_REQUIRES_REVIEW');
    }
    const first=await resolve();
    if(first.reader){
      const location=new URL(first.reader,request.url);
      location.searchParams.set('passport',id);
      return new Response(null,{status:307,headers:{...privateHeaders,Location:location.pathname+location.search}});
    }
    let bytes:Uint8Array<ArrayBuffer>,mime:string;
    if(first.bytes){bytes=new Uint8Array(first.bytes);mime=first.mime;}
    else if(first.url){
      const file=await fetch(first.url,{cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(20000)});
      mime=file.headers.get('content-type')?.split(';')[0].trim().toLowerCase()??'';
      if(!file.ok||!supported.has(mime))throw new AccessError(503,'DOCUMENT_UNAVAILABLE');
      bytes=await readBody(file,limit);
    }else throw new AccessError(404,'DOCUMENT_UNAVAILABLE');
    await validatePassportReaderBytes(bytes,{byte_size:bytes.length,mime_type:mime});
    const fresh=await resolve();
    if(fresh.actor!==first.actor||fresh.identity!==first.identity)throw new AccessError(403,'DOCUMENT_ACCESS_DENIED');
    return new Response(bytes,{headers:{...privateHeaders,'Content-Type':mime,'Content-Length':String(bytes.length),
      'Cross-Origin-Resource-Policy':'same-origin','Content-Security-Policy':"sandbox; default-src 'none'"}});
  }catch(error){return accessFailure(error);}
}
