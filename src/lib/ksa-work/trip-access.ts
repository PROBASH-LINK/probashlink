import 'server-only';
import {createHash} from 'node:crypto';
import {passportReaderService} from '@/lib/passport-reader/server';
import {requirePermission,AccessError} from '@/lib/security/access';
import {validFlightKey,flightTicketFolder, FLIGHT_TICKET_LIMIT} from '@/lib/ksa-work/flight-ticket';
import {validLegacyName} from '@/lib/documents/legacy-reference';
import {detectFile} from '@/lib/documents/format';

export const tripHost = 'https://probashlink.com';
export const tripHeaders = {
  'Cache-Control':'private, no-store, max-age=0', 'Referrer-Policy':'no-referrer', 'X-Robots-Tag':'noindex, nofollow, noarchive',
  'X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Vary':'Cookie',
};
export type TripRole = 'saudi_rep'|'staff'|'passenger';
export type DocKind = 'ticket'|'passport'|'photo'|'ec'|'visa';
const kinds: Record<TripRole, readonly DocKind[]> = {
  saudi_rep:['ticket','passport','photo'],staff:['ticket','passport','visa','ec'],passenger:['ticket','passport','visa','ec'],
};
const uuid4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const allowedMimes = new Set(['image/jpeg','image/png','image/webp','application/pdf']);
type Descriptor = {kind:DocKind; source?:'inline'; bucket?:string;path?:string;mime:string;size?:number;sha256?:string};
export type TripScope = 'trip'|'ticket'|'legacy_ticket';
export type TripContext = {role:TripRole;accessScope:TripScope;ticketFileToken:string|null;key:string;assignmentVersion:number;passengerName:string;passportNumber:string|null;representative:string;representativePhone:string|null;
  flightAt:string|null;arrivalAt:string|null;departureAirport:string|null;arrivalAirport:string|null;received:boolean;
  documents:Descriptor[];due:number|null};

export function tripKinds(role:TripRole, scope:TripScope = 'trip'):readonly DocKind[] { return scope === 'trip' ? kinds[role] : ['ticket']; }
export function tripFailure(status=404) { return new AccessError(status,'TRIP_UNAVAILABLE'); }
export function validTripToken(token:string) { return uuid4.test(token); }

export function safeDescriptor(value:unknown,key:string,role:TripRole):value is Descriptor {
  if (!value || typeof value!=='object' || !validFlightKey(key)) return false;
  const d = value as Descriptor;
  if (!kinds[role].includes(d.kind) || !allowedMimes.has(d.mime) ||
      (d.size!==undefined && (!Number.isSafeInteger(d.size) || d.size<1 || d.size>FLIGHT_TICKET_LIMIT)) ||
      (d.sha256!==undefined && !/^[a-f0-9]{64}$/.test(d.sha256))) return false;
  if (d.kind==='photo' && !d.mime.startsWith('image/')) return false;
  if (['ticket','visa','ec'].includes(d.kind) && d.mime!=='application/pdf') return false;
  if (d.source==='inline') return ['passport','photo'].includes(d.kind) && key.startsWith('passport:') &&
    d.path===undefined && d.bucket===undefined && !!d.sha256 && !!d.size;
  if (d.source!==undefined || !validLegacyName(d.path) || typeof d.path !== 'string') return false;
  if (d.kind==='ticket') {
    const prefix=flightTicketFolder(key)+'/';
    return d.bucket==='alislah-flight-tickets' && d.path.startsWith(prefix) && d.path.endsWith('.pdf') && uuid4.test(d.path.slice(prefix.length,-4));
  }
  if (d.kind==='visa') return d.bucket==='okala-visa-documents' && /^alislah\/[a-f0-9-]{36}\/[a-f0-9-]{36}$/.test(d.path) && !!d.sha256;
  if (d.kind==='ec') return d.bucket==='manpower-ec-documents' && (key.startsWith('passport:') ?
    /^alislah\/[1-9]\d*\/[a-f0-9-]{36}$/ : /^alislah\/processing\/[a-f0-9-]{36}\/[a-f0-9-]{36}$/).test(d.path) && !!d.sha256;
  return key.startsWith('passport:') && (d.bucket==='passport_docs' ||
    d.bucket==='passport-reader-private' && /^alislah\/[a-f0-9-]{36}\/[a-f0-9-]{36}$/.test(d.path) && !!d.sha256);
}
async function verifiedClaim(role:TripRole,request:Request) {
  // These deliberately shareable links are read-only. The service RPC rechecks
  // the consented recipient, assignment version, expiry and revocation on every read.
  if (role==='saudi_rep' || role==='passenger') return {p_verified_user:null,p_verified_phone:null};
  if (role==='staff') {
    try {
      const actor=await requirePermission('portal.management',request);
      return {p_verified_user:actor.user.id,p_verified_phone:null};
    } catch (error) {
      if (error instanceof AccessError && error.status>=500) throw error;
      throw tripFailure(401);
    }
  }
  throw tripFailure();
}

export async function tripContext(request:Request,token:string):Promise<TripContext> {
  if (!validTripToken(token) || new URL(request.url).origin!==tripHost || process.env.VERCEL_ENV==='preview') throw tripFailure();
  const db=passportReaderService();
  const challenge=await db.rpc('alislah_ksa_trip_challenge',{p_token:token});
  if (challenge.error) throw tripFailure(503);
  const role=challenge.data?.role;
  if (role!=='saudi_rep' && role!=='staff' && role!=='passenger') throw tripFailure();
  const proof=await verifiedClaim(role,request);
  const {data,error}=await db.rpc('alislah_ksa_trip_context',{p_token:token,...proof});
  if (error) throw tripFailure(503);
  if (!data || data.role!==role || !validFlightKey(data.key) || !Number.isSafeInteger(data.assignmentVersion) || data.assignmentVersion<1) throw tripFailure();
  // During a rolling release, previously-issued passenger bearer URLs keep their original ticket-only grant.
  const scope=data.accessScope ?? (role==='passenger'?'legacy_ticket':'trip');
  if (scope!=='trip' && scope!=='ticket' && !(scope==='legacy_ticket' && role==='passenger')) throw tripFailure();
  const permitted=tripKinds(role,scope);
  const docs=Array.isArray(data.documents)?data.documents.filter((item:unknown)=>safeDescriptor(item,data.key,role) && permitted.includes(item.kind)):[];
  const text=(v:unknown)=>typeof v==='string'?v.trim()||null:null;
  const full=scope==='trip', showItinerary=scope!=='ticket', financial=full && role!=='saudi_rep';
  return {role,key:data.key,assignmentVersion:data.assignmentVersion,accessScope:scope,
    ticketFileToken:full && typeof data.ticketFileToken==='string' && validTripToken(data.ticketFileToken) && data.ticketFileToken!==token ? data.ticketFileToken:null,
    passengerName:showItinerary ? text(data.passengerName)??'' : '',passportNumber:full?text(data.passportNumber):null,
    representative:showItinerary ? text(data.representative)??'' : '',
    representativePhone:financial && typeof data.representativePhone==='string' && /^\+[1-9]\d{6,14}$/.test(data.representativePhone)?data.representativePhone:null,
    flightAt:showItinerary?text(data.flightAt):null,arrivalAt:showItinerary?text(data.arrivalAt):null,
    arrivalAirport:showItinerary?text(data.arrivalAirport):null,departureAirport:showItinerary?text(data.departureAirport):null,
    received:showItinerary && data.received===true,
    due:financial && typeof data.due==='number' && Number.isFinite(data.due) && data.due>=0 ? data.due:null,documents:docs};
}

async function fileBytes(doc:Descriptor,context:TripContext) {
  const service=passportReaderService();
  if (doc.source==='inline') {
    const col=doc.kind==='photo'?'person_photo':'passport_scan';
    const {data,error}=await service.from('passport_list').select(col).eq('id',context.key.slice('passport:'.length)).eq('country','Saudi Arabia').maybeSingle();
    const uri=(data as Record<string,unknown>|null)?.[col];
    if (error || typeof uri!=='string' || uri.length>13981056) throw tripFailure();
    const prefix='data:'+doc.mime+';base64,';
    if (!uri.startsWith(prefix)) throw tripFailure();
    return Buffer.from(uri.slice(prefix.length),'base64');
  }
  const {data,error}=await service.storage.from(doc.bucket!).download(doc.path!);
  if (error || !data || !data.size || data.size>FLIGHT_TICKET_LIMIT) throw tripFailure();
  return Buffer.from(await data.arrayBuffer());
}

export async function readTripFile(request:Request,token:string,kind:string) {
  const context=await tripContext(request,token);
  const exact=context.documents.filter(item=>item.kind===kind);
  if (exact.length!==1) throw tripFailure();
  const doc=exact[0], bytes=await fileBytes(doc,context);
  const format=detectFile(bytes)?.mime || (bytes.length>=12 && bytes.toString('ascii',0,4)==='RIFF' && bytes.toString('ascii',8,12)==='WEBP'?'image/webp':'');
  if (format!==doc.mime || !bytes.length || bytes.length>FLIGHT_TICKET_LIMIT || (doc.size!==undefined && bytes.length!==doc.size) ||
      (doc.sha256 && createHash('sha256').update(bytes).digest('hex')!==doc.sha256)) throw tripFailure();
  const current=await tripContext(request,token);
  const again=current.documents.filter(item=>item.kind===kind);
  if (current.key!==context.key || current.role!==context.role || current.accessScope!==context.accessScope || current.assignmentVersion!==context.assignmentVersion ||
      again.length!==1 || JSON.stringify(again[0])!==JSON.stringify(doc)) throw tripFailure();
  const extension=doc.mime==='application/pdf'?'pdf':doc.mime==='image/jpeg'?'jpg':doc.mime.slice(6);
  return new Response(new Blob([new Uint8Array(bytes)],{type:doc.mime}).stream(),{headers:{...tripHeaders,
    'Content-Type':doc.mime,'Content-Disposition':'inline; filename="'+doc.kind+'.'+extension+'"',
    'Content-Security-Policy':"sandbox; default-src 'none'; frame-ancestors 'none'"}});
}
