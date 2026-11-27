import 'server-only';
import {customerPreviewDirectory} from './customer-order-directory';
import {readCustomerSession} from './customer-session';
import {medicalPreviewEnabled} from './foundation';
import type {FinanceActor, FinanceRole, PaymentIntent} from './finance-types';
import {currentPartnerSession} from './partner-session';
import {endFinanceOperator, FinanceSessionError, issueFinanceBridge, redeemFinanceCode, resolveFinanceSession,
  signerAuthorized, signFixtureIntent, verifyFixtureEnvelope} from './finance-session-store.mjs';

export {FinanceSessionError};
const path='/api/medical/finance';
type EndpointRole='customer'|'partner'|'operator';
const names={customer:'pl_medical_finance_customer',partner:'pl_medical_finance_partner',operator:'pl_medical_finance_operator'};
function localOnly() {
  return process.env.NODE_ENV==='development' && process.env.APP_ENV==='localqa' && process.env.PL_MEDICAL_LOCAL_PREVIEW==='1' &&
    process.env.PROBASHLINK_LOCAL_READ_ONLY==='true';
}
function localDirectory(){
  if(!localOnly())throw new FinanceSessionError(404,'not_found');
  return customerPreviewDirectory();
}
export function financeRequestHost(request:Request){
  const host=request.headers.get('host')??'',url=new URL(request.url);
  if(!localOnly()||!medicalPreviewEnabled(host)||url.pathname!==path)throw new FinanceSessionError(404,'not_found');
  const normalized=host==='127.0.0.1:'+url.port && url.hostname==='localhost';
  if(url.protocol!=='http:' || url.username || url.password || url.hash || (url.host!==host&&!normalized))
    throw new FinanceSessionError(403,'invalid_origin');
  const site=request.headers.get('sec-fetch-site'),origin=request.headers.get('origin');
  const write=request.method==='POST';
  if(!write && request.method!=='GET' && request.method!=='HEAD')throw new FinanceSessionError(405,'method_not_allowed');
  if((write||origin!==null)&&origin!=='http://'+host)throw new FinanceSessionError(403,'invalid_origin');
  if(site!==null && site!=='same-origin' && (write||site!=='none'))throw new FinanceSessionError(403,'invalid_origin');
  return host;
}
function cookieToken(request:Request,kind:EndpointRole){
  const prefix=names[kind]+'=';
  const parts=(request.headers.get('cookie')??'').split(';').map(p=>p.trim()).filter(p=>p.startsWith(prefix));
  if(!parts.length)return null;
  if(parts.length!==1||!/^[-A-Za-z0-9_]{43}$/.test(parts[0].slice(prefix.length)))throw new FinanceSessionError(401,'session_required');
  return parts[0].slice(prefix.length);
}
function cookie(kind:EndpointRole,token:string,expires:number){
  const age=Math.max(0,Math.floor((expires-Date.now())/1000));
  return `${names[kind]}=${token}; Path=${path}; HttpOnly; SameSite=Strict; Max-Age=${age}`;
}
export function issueFinanceCookie(request:Request,role:'customer'|'partner'){
  if(request.method!=='POST')throw new FinanceSessionError(405,'method_not_allowed');
  const dir=localDirectory(),host=request.headers.get('host')??'';
  let subject;
  if(role==='customer')subject=readCustomerSession(request)?.owner.subject;
  else{
    const parent=currentPartnerSession(request);
    if(parent && parent.role!=='partner')throw new FinanceSessionError(403,'forbidden');
    subject=parent?.subject;
  }
  if(!subject)throw new FinanceSessionError(401,'session_required');
  const grant=issueFinanceBridge(dir,host,subject,role);
  return cookie(role,grant.token,grant.expires);
}
export function operatorSession(request:Request){
  const host=financeRequestHost(request),token=cookieToken(request,'operator');
  if(!token)return null;
  try{return resolveFinanceSession(localDirectory(),host,token,'operator',false).role as FinanceRole;}
  catch(e){if(e instanceof FinanceSessionError && e.status===401)return null;throw e;}
}
export function startFinanceOperator(request:Request,code:unknown){
  const host=financeRequestHost(request);
  const grant=redeemFinanceCode(localDirectory(),host,cookieToken(request,'operator'),code);
  return {role:grant.role as FinanceRole,setCookie:cookie('operator',grant.token,grant.expires)};
}
export function stopFinanceOperator(request:Request){
  const host=financeRequestHost(request);
  endFinanceOperator(localDirectory(),host,cookieToken(request,'operator'));
  return cookie('operator','',0);
}
export function financeActor(request:Request,role:FinanceRole):FinanceActor{
  const host=financeRequestHost(request),scope=role==='customer'||role==='partner'?role:'operator';
  return resolveFinanceSession(localDirectory(),host,cookieToken(request,scope),role,request.method==='POST') as FinanceActor;
}
export function activeFinanceOperator(subject:string,role:'maker'|'checker'|'poster',organization:string){
  return signerAuthorized(localDirectory(),subject,role,organization);
}

declare const verifiedFinanceEvidence:unique symbol;
export type VerifiedSandboxEvidence=Readonly<{
  eventId:string;transactionId:string;intentId:string;orderId:string;organization:string;amountMinor:number;currency:'BDT';
  [verifiedFinanceEvidence]:true;
}>;
export function verifySandboxEvidence(raw:Uint8Array,timestamp:string|null,signature:string|null):VerifiedSandboxEvidence{
  return verifyFixtureEnvelope(localDirectory(),raw,timestamp,signature) as VerifiedSandboxEvidence;
}
export function fixturePaymentEvidence(intent:PaymentIntent):VerifiedSandboxEvidence{
  const envelope=signFixtureIntent(localDirectory(),intent);
  return verifySandboxEvidence(envelope.raw,envelope.timestamp,envelope.signature);
}
