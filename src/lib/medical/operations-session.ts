import 'server-only';
import {customerPreviewDirectory} from './customer-order-directory';
import {endFinanceOperator,FinanceSessionError,financeOrganization,redeemFinanceCode,resolveFinanceSession} from './finance-session-store.mjs';
import {medicalOperationsEnabled,operationsApi} from './operations-preview';
import type {OperationsActor} from './operations-types';

export {FinanceSessionError as OperationsSessionError};
const cookie='pl_medical_operations';
const roles=new Map<string,OperationsActor['role']>([
  ['operations_manager','manager'],['operations_master','master'],['operations_backup','backup'],
]);

export function medicalOperationsHost(request:Request){
  const host=request.headers.get('host')??'',url=new URL(request.url);
  if(!medicalOperationsEnabled(host)||url.pathname!==operationsApi)throw new FinanceSessionError(404,'not_found');
  const normalized=host==='127.0.0.1:'+url.port&&url.hostname==='localhost';
  if(url.protocol!=='http:'||url.username||url.password||url.hash||(url.host!==host&&!normalized)){
    throw new FinanceSessionError(403,'invalid_origin');
  }
  const origin=request.headers.get('origin'),site=request.headers.get('sec-fetch-site'),write=request.method==='POST';
  if((!write&&request.method!=='GET')||((write||origin!==null)&&origin!=='http://'+host)||
      (site!==null&&site!=='same-origin'&&(write||site!=='none'))){throw new FinanceSessionError(403,'invalid_origin');}
  return host;
}
function readToken(request:Request){
  const parts=(request.headers.get('cookie')??'').split(';').map(part=>part.trim()).filter(part=>part.startsWith(cookie+'='));
  if(!parts.length)return null;
  const token=parts[0].slice(cookie.length+1);
  if(parts.length!==1||!/^[A-Za-z0-9_-]{43}$/.test(token))throw new FinanceSessionError(401,'session_required');
  return token;
}
function sessionCookie(token:string,age:number){
  return `${cookie}=${token}; Path=${operationsApi}; HttpOnly; SameSite=Strict; Max-Age=${age}`;
}
export function medicalOperationsActor(request:Request):OperationsActor{
  const host=medicalOperationsHost(request);
  const token=readToken(request);
  if(!token)throw new FinanceSessionError(401,'session_required');
  const actor=resolveFinanceSession(customerPreviewDirectory(),host,token,'operations_operator',request.method==='POST');
  const role=roles.get(actor.role);
  if(!role||actor.organization!==financeOrganization)throw new FinanceSessionError(403,'forbidden');
  return {subject:actor.subject,role,organization:actor.organization,sector:'medical'};
}
export function startMedicalOperationsSession(request:Request,code:unknown){
  const host=medicalOperationsHost(request);
  const grant=redeemFinanceCode(customerPreviewDirectory(),host,readToken(request),code,Date.now(),'operations');
  const role=roles.get(grant.role);
  if(!role)throw new FinanceSessionError(403,'forbidden');
  const actor:OperationsActor={subject:grant.subject,role,organization:financeOrganization,sector:'medical'};
  return {actor,cookie:sessionCookie(grant.token,Math.max(0,Math.floor((grant.expires-Date.now())/1000)))};
}
export function endMedicalOperationsSession(request:Request){
  const host=medicalOperationsHost(request);
  endFinanceOperator(customerPreviewDirectory(),host,readToken(request));
  return sessionCookie('',0);
}
