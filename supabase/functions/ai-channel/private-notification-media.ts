import {legacyStorageOrigins} from './legacy-reference.ts';
import {legacyMediaReference,legacyAuthenticatedMediaUrl,LegacyMediaError} from './legacy-media-reference.ts';
type Media={type:'image'|'document';source:string;filename?:string};
export type LegacyNotificationJob={id:string;lease:string;account_id:string;peer:string};
type GrantRequest={p_job:string;p_lease:string;p_bucket:string;p_name:string};
type Grant={bucket?:string;name?:string;company?:string;job_id?:string;lease?:string;account_id?:string;peer?:string;recipient_verified?:boolean;binding_count?:number};
type Authorize=(value:GrantRequest)=>Promise<unknown>;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Interactive send tools cannot use their service client to bypass file scope. */
export async function checkInteractiveLegacyMedia(source:string,actorAuthorization:string,authorize:(v:{p_bucket:string;p_name:string})=>Promise<unknown>):Promise<void>{
 const ref=legacyMediaReference(source);if(!ref)return;
 if(!/^Bearer \S+$/.test(actorAuthorization))throw new LegacyMediaError('DOCUMENT_ACCESS_DENIED');
 const grant=await authorize({p_bucket:ref.bucket,p_name:ref.name}) as {bucket?:string;name?:string}|null;
 if(!grant||grant.bucket!==ref.bucket||grant.name!==ref.name)throw new LegacyMediaError('DOCUMENT_ACCESS_DENIED');
}
/** The service-only RPC must prove the exact lease, channel, recipient and every
 * parent binding. An existing AL ISLAH record alone is not permission to send it. */
export async function checkNotificationLegacyMedia(media:Media|undefined,job:LegacyNotificationJob,authorize:Authorize):Promise<void>{
 if(!media)return;
 const ref=legacyMediaReference(media.source);if(!ref)return;
 if(!uuid.test(job.id)||!uuid.test(job.lease)||!/^\d{5,30}$/.test(job.account_id)||!/^\d{8,15}$/.test(job.peer))throw new LegacyMediaError('NOTIFICATION_DOCUMENT_DENIED');
 const grant=await authorize({p_job:job.id,p_lease:job.lease,p_bucket:ref.bucket,p_name:ref.name}) as Grant|null;
 if(!grant||grant.company!=='alislah'||grant.bucket!==ref.bucket||grant.name!==ref.name||
  grant.job_id!==job.id||grant.lease!==job.lease||grant.account_id!==job.account_id||grant.peer!==job.peer||
  grant.recipient_verified!==true||!Number.isSafeInteger(grant.binding_count)||Number(grant.binding_count)<1){
  throw new LegacyMediaError('NOTIFICATION_DOCUMENT_DENIED');
 }
}
/** Call this after any slow provider upload and immediately before /messages.
 * The original reference is retained separately from the converted bytes. */
export async function sendWithLegacyDocumentCheck<T>(original:Media|undefined,job:LegacyNotificationJob,authorize:Authorize,send:()=>Promise<T>):Promise<T>{
 await checkNotificationLegacyMedia(original,job,authorize);
 return send();
}
/** Existing leased outbox jobs retain delivery only with current recipient proof. */
export async function privateNotificationMedia(media:Media,job:LegacyNotificationJob,config:{base:string;service:string},authorize:Authorize,fetcher:typeof fetch=fetch):Promise<Media>{
 const ref=legacyMediaReference(media.source);if(!ref)return media;
 if(!(legacyStorageOrigins as readonly string[]).includes(config.base)||!config.service)throw new LegacyMediaError('NOTIFICATION_DOCUMENT_DENIED');
 await checkNotificationLegacyMedia(media,job,authorize);
 const response=await fetcher(legacyAuthenticatedMediaUrl(ref,config.base),{headers:{Authorization:`Bearer ${config.service}`,apikey:config.service},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(20000)});
 if(!response.ok||!response.body){void response.body?.cancel();throw new LegacyMediaError('NOTIFICATION_DOCUMENT_UNAVAILABLE');}
 const max=5_000_000;if(Number(response.headers.get('content-length'))>max){await response.body.cancel();throw new LegacyMediaError('NOTIFICATION_MEDIA_TOO_LARGE');}
 const reader=response.body.getReader(),parts:Uint8Array[]=[];let size=0;
 try{for(;;){const chunk=await reader.read();if(chunk.done)break;size+=chunk.value.length;if(size>max){await reader.cancel();throw new LegacyMediaError('NOTIFICATION_MEDIA_TOO_LARGE');}parts.push(chunk.value);}}finally{reader.releaseLock();}
 const bytes=new Uint8Array(size);let at=0;for(const part of parts){bytes.set(part,at);at+=part.length;}
 const mime=bytes.length>=8&&bytes[0]===37&&bytes[1]===80&&bytes[2]===68&&bytes[3]===70&&bytes[4]===45?'application/pdf':bytes.length>=8&&bytes[0]===255&&bytes[1]===216&&bytes[2]===255?'image/jpeg':bytes.length>=8&&[137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v)?'image/png':null;
 if(!mime||(media.type==='image')!==mime.startsWith('image/'))throw new LegacyMediaError('NOTIFICATION_MEDIA_TYPE');
 let binary='';for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
 await checkNotificationLegacyMedia(media,job,authorize);
 return {...media,source:`data:${mime};base64,${btoa(binary)}`};
}
