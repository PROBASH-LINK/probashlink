import 'server-only';
import {customerPreviewDirectory} from './customer-order-directory';
import {medicalPreviewEnabled} from './foundation';
import type {RegistryActor} from './partner-registry';
import {assignmentFixtureActor, createPartnerFixture, documentFixtureActor, issueAssignmentFixture, issueDocumentFixture, partnerSessionSeconds, PartnerFixtureError, readPartnerFixture, revokePartnerFixture} from './partner-session-store.mjs';

export {PartnerFixtureError};
const path='/api/medical/partner';
const cookieName='pl_medical_partner_fixture';
const assignmentPath='/api/medical/assignment';
const assignmentCookie='pl_medical_assignment_fixture';
const documentsPath='/api/medical/documents';
const documentsCookie='pl_medical_documents_fixture';

export function documentRequestHost(request: Request): string {
  return fixtureRequestHost(request, documentsPath);
}

export function partnerRequestHost(request: Request): string {
  return fixtureRequestHost(request, path);
}
export function assignmentRequestHost(request: Request): string {
  return fixtureRequestHost(request, assignmentPath);
}
function fixtureRequestHost(request: Request, expectedPath: string): string {
  const host=request.headers.get('host') ?? '';
  const url=new URL(request.url);
  if (!medicalPreviewEnabled(host) || url.pathname!==expectedPath) throw new PartnerFixtureError(404,'not_found');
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

function token(request: Request, name: string = cookieName) {
  const cookies=(request.headers.get('cookie') ?? '').split(';').map(part=>part.trim()).filter(part=>part.startsWith(name+'='));
  if(cookies.length!==1) return null;
  const raw=cookies[0].slice(name.length+1);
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

export function issueAssignmentCookie(request:Request):string {
  const host=mutationHost(request);
  const issued=issueAssignmentFixture(customerPreviewDirectory(),host,token(request));
  const seconds=Math.max(0,Math.floor((Date.parse(issued.expiresAt)-Date.now())/1000));
  return `${assignmentCookie}=${issued.ticket}; Path=${assignmentPath}; HttpOnly; SameSite=Strict; Max-Age=${seconds}`;
}

export function requireAssignmentActor(request:Request, role:'partner'|'manager'):RegistryActor {
  const host=assignmentRequestHost(request),ticket=token(request,assignmentCookie);
  if(!ticket || process.env.APP_ENV!=='localqa') throw new PartnerFixtureError(401,'session_required');
  const subject=assignmentFixtureActor(customerPreviewDirectory(),host,ticket,role,request.method==='POST');
  return {subject,sector:'medical',role,permissions:role==='manager'?['approve','registry_read']:['availability']};
}

export function issueDocumentCookie(request:Request, reviewCode?:unknown):string {
  const host=mutationHost(request);
  const issued=issueDocumentFixture(customerPreviewDirectory(),host,token(request),reviewCode);
  const seconds=Math.max(0,Math.floor((Date.parse(issued.expiresAt)-Date.now())/1000));
  return `${documentsCookie}=${issued.ticket}; Path=${documentsPath}; HttpOnly; SameSite=Strict; Max-Age=${seconds}`;
}

export function requireDocumentActor(request:Request,role:'partner'|'manager',consumeRate=request.method==='POST'):RegistryActor {
  const host=documentRequestHost(request),ticket=token(request,documentsCookie);
  if (!ticket || process.env.APP_ENV!=='localqa') throw new PartnerFixtureError(401,'session_required');
  const subject=documentFixtureActor(customerPreviewDirectory(),host,ticket,role,consumeRate);
  return {subject,role,sector:'medical',permissions:role==='manager'?['registry_read','document_review']:['application','availability']};
}
