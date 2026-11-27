import {legacyReferenceQuery,legacyGatewayUrl,isLegacyBucket,legacyDocumentMaxBytes,validLegacyName,validLegacySignedUrl,type LegacyReference} from './legacy-reference';
import {detectFile} from './format';

export class LegacyDocumentError extends Error {
 constructor(public status:number,public code:string){super(code);}
}
export const legacyPrivateHeaders={
 'Cache-Control':'private, no-store, max-age=0',Vary:'Cookie, x-organization-id',
 'Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff',
 'Content-Security-Policy':"default-src 'none'; sandbox allow-downloads; frame-ancestors 'self'",
};
export type LegacyUpload={bucket:LegacyReference['bucket'];recordType:string;recordId:string|null;purpose:string;extension:string};
export type LegacyDependencies<Actor>={
 authenticate(request:Request):Promise<Actor>;
 authorize(actor:Actor,ref:LegacyReference):Promise<void>;
 reserve(actor:Actor,input:LegacyUpload):Promise<LegacyReference>;
 signedUrl(ref:LegacyReference,download?:boolean):Promise<string>;
 inspect(bytes:Uint8Array):Promise<{mime:string;extension:string}>;
 upload(ref:LegacyReference,bytes:Uint8Array,mime:string):Promise<void>;
};
export function legacyFailure(error:unknown):Response {
 const e=error instanceof LegacyDocumentError?error:new LegacyDocumentError(503,'DOCUMENT_UNAVAILABLE');
 return Response.json({success:false,error:e.code},{status:e.status,headers:legacyPrivateHeaders});
}
async function bodyBytes(request:Request,limit:number){
 const declared=request.headers.get('content-length');
 if(declared&&(!/^\d+$/.test(declared)||Number(declared)>limit))throw new LegacyDocumentError(413,'DOCUMENT_TOO_LARGE');
 if(!request.body)throw new LegacyDocumentError(400,'INVALID_DOCUMENT');
 const reader=request.body.getReader(),parts:Uint8Array[]=[];let length=0;
 try{for(;;){const next=await reader.read();if(next.done)break;length+=next.value.length;if(length>limit){await reader.cancel();throw new LegacyDocumentError(413,'DOCUMENT_TOO_LARGE');}parts.push(next.value);}}
 finally{reader.releaseLock();}
 const result=new Uint8Array(length);let at=0;for(const p of parts){result.set(p,at);at+=p.length;}return result;
}
export async function readLegacyMultipart(request: Request, allowed: readonly string[]) {
 const contentType = request.headers.get('content-type');
 if (!contentType?.startsWith('multipart/form-data;')) throw new LegacyDocumentError(415, 'MULTIPART_REQUIRED');
 const bytes = await bodyBytes(request, legacyDocumentMaxBytes + 65536);
 let form: FormData;
 try { form = await new Response(bytes as unknown as BodyInit, { headers: { 'Content-Type': contentType } }).formData(); }
 catch { throw new LegacyDocumentError(400, 'INVALID_DOCUMENT'); }
 if ([...form.keys()].some(key => !allowed.includes(key) || form.getAll(key).length !== 1)) {
  throw new LegacyDocumentError(400, 'INVALID_DOCUMENT');
 }
 return form;
}

export async function readLegacyFile(file: FormDataEntryValue | null) {
 if (!(file instanceof File)) throw new LegacyDocumentError(400, 'INVALID_DOCUMENT');
 if (file.size < 8 || file.size > legacyDocumentMaxBytes) throw new LegacyDocumentError(413, 'DOCUMENT_TOO_LARGE');
 const content = new Uint8Array(await file.arrayBuffer());
 const detected = detectFile(content);
 if (!detected) throw new LegacyDocumentError(415, 'DOCUMENT_FORMAT_INVALID');
 return { content, detected };
}
export async function legacyGet<A>(request:Request,deps:LegacyDependencies<A>):Promise<Response>{
 try{
  const params=new URL(request.url).searchParams;
  const download=params.getAll('download');
  if(download.length>1||(download.length===1&&download[0]!=='1'))throw new LegacyDocumentError(400,'INVALID_DOCUMENT');
  params.delete('download');
  const ref=legacyReferenceQuery(params);if(!ref)throw new LegacyDocumentError(400,'INVALID_DOCUMENT');
  const actor=await deps.authenticate(request);await deps.authorize(actor,ref);
  const url=await deps.signedUrl(ref,download.length===1);
  if(!validLegacySignedUrl(url,ref))throw new LegacyDocumentError(503,'DOCUMENT_UNAVAILABLE');
  // Signing reads Storage metadata and can outlast the caller's record access.
  await deps.authorize(actor,ref);
  return new Response(null,{status:302,headers:{...legacyPrivateHeaders,Location:url}});
 }catch(e){return legacyFailure(e);}
}
export async function legacyPost<A>(request:Request,deps:LegacyDependencies<A>):Promise<Response>{
 try{
  // Authorization always happens before multipart parsing or any Storage access.
  const actor=await deps.authenticate(request);
  const form=await readLegacyMultipart(request,['file','bucket','recordType','recordId','purpose']);
  const file=form.get('file'),bucket=form.get('bucket'),recordType=form.get('recordType'),recordId=form.get('recordId'),purpose=form.get('purpose')||'';
  if(!(file instanceof File)||!isLegacyBucket(bucket)||typeof recordType!=='string'||!/^[a-z-]{1,40}$/.test(recordType)||typeof purpose!=='string'||!/^[A-Za-z_-]{0,40}$/.test(purpose)||recordId!==null&&(typeof recordId!=='string'||! /^[1-9]\d{0,15}$/.test(recordId)||!Number.isSafeInteger(Number(recordId))))throw new LegacyDocumentError(400,'INVALID_DOCUMENT');
  const {content,detected}=await readLegacyFile(file);
  const input={bucket,recordType,recordId:recordId as string|null,purpose:purpose.toLowerCase(),extension:detected.extension};
  const ref=await deps.reserve(actor,input);
  // Permission and the durable per-user quota run before expensive PDF/image parsing.
  const kind=await deps.inspect(content);
  if(kind.mime!==detected.mime||kind.extension!==detected.extension)throw new LegacyDocumentError(415,'DOCUMENT_FORMAT_INVALID');
  if(ref.bucket!==bucket||!validLegacyName(ref.name)||!/^sec01\/alislah\/(?:passport|money-return|interview)\/[1-9]\d{0,15}\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(?:pdf|jpg|png)$/.test(ref.name)||ref.name.split('/')[2]!==recordType||ref.name.split('/')[3]!==recordId||!ref.name.endsWith(`.${kind.extension}`))throw new LegacyDocumentError(503,'DOCUMENT_RESERVATION_INVALID');
  // Re-check the live record/session after reservation and before upload.
  await deps.authorize(actor,ref);await deps.upload(ref,content,kind.mime);
  return Response.json({success:true,url:legacyGatewayUrl(ref,true)},{status:201,headers:legacyPrivateHeaders});
 }catch(e){return legacyFailure(e);}
}
