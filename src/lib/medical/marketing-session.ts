import 'server-only';
import {customerPreviewDirectory} from './customer-order-directory';
import {endFinanceOperator, FinanceSessionError, financeOrganization, redeemFinanceCode, resolveFinanceSession} from './finance-session-store.mjs';
import {medicalMarketingApi, medicalMarketingEnabled} from './marketing-preview';

export {FinanceSessionError as MarketingSessionError};
export type MedicalMarketingActor = {subject: string; organization: string; role: 'marketing'|'manager'|'master'; sector: 'medical'};
const roles = new Map<string,MedicalMarketingActor['role']>([
  ['marketing_writer','marketing'],['marketing_manager','manager'],['marketing_master','master'],
]);
const cookie = 'pl_medical_marketing';
const path = medicalMarketingApi;

export function medicalMarketingHost(request: Request) {
  const host = request.headers.get('host') ?? '';
  const url = new URL(request.url);
  if (!medicalMarketingEnabled(host) || url.pathname!==path) throw new FinanceSessionError(404,'not_found');
  const normalized = host === '127.0.0.1:'+url.port && url.hostname === 'localhost';
  if (url.protocol!=='http:' || url.username || url.password || url.hash || (url.host!==host&&!normalized)) {
    throw new FinanceSessionError(403,'invalid_origin');
  }
  const write = request.method==='POST';
  const origin = request.headers.get('origin'), site = request.headers.get('sec-fetch-site');
  if ((!write && request.method!=='GET') || ((write||origin!==null) && origin!=='http://'+host) ||
      (site!==null && site!=='same-origin' && (write||site!=='none'))) {
    throw new FinanceSessionError(403,'invalid_origin');
  }
  return host;
}
function token(request: Request) {
  const values=(request.headers.get('cookie')??'').split(';').map(x=>x.trim()).filter(x=>x.startsWith(cookie+'='));
  if (values.length===0) return null;
  const value=values[0].slice(cookie.length+1);
  if(values.length!==1||!/^[A-Za-z0-9_-]{43}$/.test(value)) throw new FinanceSessionError(401,'session_required');
  return value;
}
function cookieValue(value: string, age: number) {
  return `${cookie}=${value}; Path=${path}; HttpOnly; SameSite=Strict; Max-Age=${age}`;
}
export function marketingActor(request: Request): MedicalMarketingActor {
  const host = medicalMarketingHost(request);
  const result = resolveFinanceSession(customerPreviewDirectory(),host,token(request),'marketing_operator',request.method==='POST');
  const role = roles.get(result.role);
  if (!role || result.organization!==financeOrganization) throw new FinanceSessionError(403,'forbidden');
  return {subject:result.subject, role, organization:result.organization, sector:'medical'};
}
export function startMedicalMarketingSession(request: Request, code: unknown) {
  const host = medicalMarketingHost(request);
  const grant = redeemFinanceCode(customerPreviewDirectory(),host,token(request),code,Date.now(),'marketing');
  return cookieValue(grant.token,Math.max(0,Math.floor((grant.expires-Date.now())/1000)));
}
export function endMedicalMarketingSession(request: Request) {
  const host = medicalMarketingHost(request);
  endFinanceOperator(customerPreviewDirectory(),host,token(request));
  return cookieValue('',0);
}
