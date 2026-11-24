import 'server-only';
import {customerPreviewDirectory} from './customer-order-directory';
import {medicalPreviewEnabled} from './foundation';
import type {RegistryActor} from './partner-registry';
import {createPartnerFixture, partnerSessionSeconds, PartnerFixtureError, readPartnerFixture, revokePartnerFixture} from './partner-session-store.mjs';

export {PartnerFixtureError};
const path='/api/medical/partner';
const cookieName='pl_medical_partner_fixture';

export function partnerRequestHost(request: Request): string {
  const host=request.headers.get('host') ?? '';
  const url=new URL(request.url);
  if (!medicalPreviewEnabled(host) || url.pathname!==path) throw new PartnerFixtureError(404,'not_found');
  const loopbackNormalized=host==='127.0.0.1:'+url.port && url.hostname==='localhost';
  if (url.protocol!=='http:' || url.username || url.password || url.hash || (url.host!==host && !loopbackNormalized))
    throw new PartnerFixtureError(403,'invalid_origin');
  const write=request.method!=='GET' && request.method!=='HEAD';
  if (write && (request.method!=='POST' || process.env.APP_ENV!=='localqa' || process.env.PROBASHLINK_LOCAL_READ_ONLY!=='true'))
    throw new PartnerFixtureError(403,'preview_read_only');
  const origin=request.headers.get('origin'),site=request.headers.get('sec-fetch-site');
  if ((origin!==null || write) && origin!=='http://'+host) throw new PartnerFixtureError(403,'invalid_origin');
  if (site!==null && site!=='same-origin' && (write || site!=='none')) throw new PartnerFixtureError(403,'invalid_origin');
  return host;
}

function token(request: Request) {
  const cookies=(request.headers.get('cookie') ?? '').split(';').map(part=>part.trim()).filter(part=>part.startsWith(cookieName+'='));
  if(cookies.length!==1) return null;
  const raw=cookies[0].slice(cookieName.length+1);
  return /^[A-Za-z0-9_-]{43}$/.test(raw) ? raw : null;
}

const cookie=(value:string, age:number)=>`${cookieName}=${value}; Path=${path}; HttpOnly; SameSite=Strict; Max-Age=${age}`;
type PartnerSession = {role:string;expiresAt:string;subject:string};

export function projectPartnerSession(session: PartnerSession|null) {
  return {active:session!==null, role:session?.role??null, expiresAt:session?.expiresAt??null};
}
export function currentPartnerSession(request: Request) {
  const host=partnerRequestHost(request), secret=token(request);
  return secret && process.env.APP_ENV==='localqa' ? readPartnerFixture(customerPreviewDirectory(),host,secret) : null;
}
function mutationHost(request: Request) {
  const host=partnerRequestHost(request);
  if (request.method!=='POST') throw new PartnerFixtureError(405,'method_not_allowed');
  return host;
}
export function startPartnerSession(request: Request,role:'partner'|'manager',code?:unknown) {
  const host=mutationHost(request);
  const issued=createPartnerFixture(customerPreviewDirectory(),host,token(request),role,code);
  return {session:projectPartnerSession(issued.session),setCookie:issued.token?cookie(issued.token,partnerSessionSeconds):null};
}
export function endPartnerSession(request: Request) {
  const host=mutationHost(request),secret=token(request);
  if(secret)revokePartnerFixture(customerPreviewDirectory(),host,secret);
  return cookie('',0);
}
export function requirePartnerActor(request:Request, role:'partner'|'manager'): RegistryActor {
  const host=partnerRequestHost(request),secret=token(request);
  if(!secret || process.env.APP_ENV!=='localqa') throw new PartnerFixtureError(401,'session_required');
  const session=readPartnerFixture(customerPreviewDirectory(),host,secret,role,request.method==='POST');
  if(!session) throw new PartnerFixtureError(401,'session_required');
  return {subject:session.subject,sector:'medical',role,
    permissions:role==='partner'?['application','availability']:['review','approve','registry_read']};
}
