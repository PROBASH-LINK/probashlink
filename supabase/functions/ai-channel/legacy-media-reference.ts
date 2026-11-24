import {isLegacyBucket,legacyGatewayOrigins,legacyGatewayPath,legacyReferenceOrigins,legacyStorageOrigins,parseLegacyDocument,type LegacyReference} from './legacy-reference.ts';

// Preserve the existing notification/send bucket scope. Other protected buckets
// are not implicitly made sendable just because the shared parser knows them.
const sendableLegacyBuckets = ['receipts','tickets','passport_docs'];
export class LegacyMediaError extends Error {
 constructor(readonly code:string){super(code);}
}
export function legacyMediaReference(source:string):LegacyReference|null {
 const ref=parseLegacyDocument(source);
 if(ref){
  if(!sendableLegacyBuckets.includes(ref.bucket))throw new LegacyMediaError('UNTRUSTED_NOTIFICATION_MEDIA');
  return ref;
 }
 // A malformed, signed or otherwise unsupported protected reference must not
 // fall through to the old unauthenticated URL fetch. Signed capabilities do
 // not prove a current document/recipient grant.
 try {
  const url=new URL(source,source.startsWith('/')?'https://probashlink.com':undefined);
  const storageBucket=url.pathname.match(/^\/storage\/v1\/object\/[^/]+\/([^/]+)(?:\/|$)/)?.[1];
  const originalBucket=source.split('?')[0].match(/\/storage\/v1\/object\/[^/]+\/([^/]+)(?:\/|$)/)?.[1];
  if((legacyReferenceOrigins.includes(url.origin)&&(isLegacyBucket(storageBucket)||isLegacyBucket(originalBucket))) ||
    ((legacyGatewayOrigins as readonly string[]).includes(url.origin)&&url.pathname===legacyGatewayPath)){
   throw new LegacyMediaError('UNTRUSTED_NOTIFICATION_MEDIA');
  }
 }catch(error){if(error instanceof LegacyMediaError)throw error;}
 return null;
}
export function legacyAuthenticatedMediaUrl(ref:LegacyReference,base:string):string {
 if(!(legacyStorageOrigins as readonly string[]).includes(base))throw new LegacyMediaError('UNTRUSTED_NOTIFICATION_MEDIA');
 return `${base}/storage/v1/object/authenticated/${ref.bucket}/${ref.name.split('/').map(encodeURIComponent).join('/')}`;
}
