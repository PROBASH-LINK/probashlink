/** Stable references contain no credential. Access is checked again on every read. */
export const legacyBuckets = ['passport_docs','receipts','remote_docs','tickets','payment_proofs','agent_docs'] as const;
export type LegacyBucket = typeof legacyBuckets[number];
export type LegacyReference = {bucket:LegacyBucket;name:string};
export const legacyStorageOrigins = ['https://qxuxaymcsrjpzjserwzd.supabase.co'] as const;
// Incoming links are parsed into a bucket and name; privileged requests use legacyStorageOrigins.
export const legacyReferenceOrigins: readonly string[] = [
 ...legacyStorageOrigins, 'https://api.alislahint.com', 'https://api.probashlink.com',
];
export const legacyGatewayOrigins = ['https://probashlink.com','https://alislahint.com','https://www.alislahint.com'] as const;
// Keep multipart overhead below the hosting platform request body limit.
export const legacyDocumentMaxBytes = 4 * 1024 * 1024;
export const legacyGatewayPath = '/api/legacy-documents';

export function isLegacyBucket(value:unknown):value is LegacyBucket {
 return typeof value==='string' && (legacyBuckets as readonly string[]).includes(value);
}
export function validLegacyName(value:unknown):value is string {
 return typeof value==='string' && value.length>0 && value.length<=1024 &&
  !/[\\%\u0000-\u001f\u007f]/.test(value) && !value.split('/').some(p=>!p||p==='.'||p==='..');
}
export function legacyReferenceQuery(params:URLSearchParams):LegacyReference|null {
 if([...params.keys()].some(k=>!['bucket','name'].includes(k)) || params.getAll('bucket').length!==1 || params.getAll('name').length!==1)return null;
 const bucket=params.get('bucket'),name=params.get('name');
 return isLegacyBucket(bucket)&&validLegacyName(name)?{bucket,name}:null;
}
export function parseLegacyDocument(value:unknown):LegacyReference|null {
 if(typeof value!=='string'||value.length>4096||/[\u0000-\u001f\u007f\\]/.test(value))return null;
 try{
  const relative=value.startsWith('/api/legacy-documents?');
  const url=new URL(value,relative?'https://probashlink.com':undefined);
  if(url.protocol!=='https:'||url.username||url.password||url.hash)return null;
  if((legacyGatewayOrigins as readonly string[]).includes(url.origin)&&url.pathname===legacyGatewayPath)return legacyReferenceQuery(url.searchParams);
  if(!legacyReferenceOrigins.includes(url.origin))return null;
  if(url.search&&([...url.searchParams.keys()].some(k=>k!=='t')||url.searchParams.getAll('t').length!==1||!/^\d{1,16}$/.test(url.searchParams.get('t')||'')))return null;
  // Reject dot segments before URL's path-normalization can erase them.
  const decoded=decodeURIComponent(value.split('?')[0]);
  if(decoded.split('/').some(p=>p==='.'||p==='..'))return null;
  const match=url.pathname.match(/^\/storage\/v1\/object\/(?:public|authenticated)\/([^/]+)\/(.+)$/);
  if(!match||!isLegacyBucket(match[1]))return null;
  const name=decodeURIComponent(match[2]);
  return validLegacyName(name)?{bucket:match[1],name}:null;
 }catch{return null;}
}

/** For display and delivery, strip old Storage tokens and options before authorizing a fresh read. */
export function legacyReadReference(value:string):LegacyReference|'invalid'|null {
 const parsed=parseLegacyDocument(value);
 if(parsed)return parsed;
 let url:URL;
 try{url=new URL(value,'https://probashlink.com');}catch{return null;}
 const host='https://'+url.host;
 if((legacyGatewayOrigins as readonly string[]).includes(host)&&url.pathname===legacyGatewayPath){
  const canonical=value.startsWith(legacyGatewayPath+'?')||value.startsWith(url.origin+legacyGatewayPath+'?');
  if(!canonical||value.length>4096||/[\\\u0000-\u001f\u007f]/.test(value))return 'invalid';
  if(url.origin!==host||url.username||url.password||url.hash||url.searchParams.getAll('download').length!==1||url.searchParams.get('download')!=='1')return 'invalid';
  url.searchParams.delete('download');
  return legacyReferenceQuery(url.searchParams)??'invalid';
 }
 if(!legacyReferenceOrigins.includes(host))return null;
 const storagePath=/^\/storage\/v1\/(?:object|render\/image)\/(?:public|authenticated|sign)\/([^/]+)(?:\/(.*))?$/;
 let path=url.pathname;
 try{path=decodeURIComponent(path);}catch{
  return isLegacyBucket(storagePath.exec(path)?.[1])?'invalid':null;
 }
 const match=storagePath.exec(path);
 if(!match||!isLegacyBucket(match[1]))return null;
 if(value.length>8192||url.origin!==host||url.username||url.password||/[\\\u0000-\u001f\u007f]/.test(value))return 'invalid';
 try{
  const raw=decodeURIComponent(value.split(/[?#]/,1)[0]);
  if(raw.split('/').some(part=>part==='.'||part==='..')||!validLegacyName(match[2]))return 'invalid';
  return {bucket:match[1],name:match[2]};
 }catch{return 'invalid';}
}
export function legacyGatewayUrl(ref:LegacyReference,absolute=false):string {
 if(!isLegacyBucket(ref.bucket)||!validLegacyName(ref.name))throw Error('INVALID_DOCUMENT');
 const query=new URLSearchParams({bucket:ref.bucket,name:ref.name});
 return `${absolute?'https://probashlink.com':''}${legacyGatewayPath}?${query}`;
}
export function legacyDownloadUrl(value:unknown):string|null {
 if(typeof value!=='string'||!value)return null;
 const ref=legacyReadReference(value);
 return ref&&ref!=='invalid'?legacyGatewayUrl(ref)+'&download=1':null;
}
export function isLegacyDocumentGateway(value:unknown):boolean {
 if(typeof value!=='string')return false;
 try{const u=new URL(value,'https://probashlink.com');return u.pathname===legacyGatewayPath&&parseLegacyDocument(value)!==null;}catch{return false;}
}
export function validLegacySignedUrl(value:unknown,ref:LegacyReference):value is string {
 if(typeof value!=='string'||value.length>8192)return false;
 try{
  const u=new URL(value);
  if(!(legacyStorageOrigins as readonly string[]).includes(u.origin)||u.protocol!=='https:'||u.username||u.password||u.hash)return false;
  const prefix=`/storage/v1/object/sign/${ref.bucket}/`;
  if(!u.pathname.startsWith(prefix)||decodeURIComponent(u.pathname.slice(prefix.length))!==ref.name)return false;
  return u.searchParams.getAll('token').length===1&&Boolean(u.searchParams.get('token'))&&u.searchParams.getAll('download').length<=1&&[...u.searchParams.keys()].every(k=>k==='token'||k==='download');
 }catch{return false;}
}
