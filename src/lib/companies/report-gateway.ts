import 'server-only';
import {AccessError} from '@/lib/security/access';
import {requireCompanyAccess} from './access';
import {companyBusinessData,stagedPortalReportGateway} from './business-data';
import {companyServices,type IsolatedCompanyId} from './catalog';

export type CompanyReport={company:IsolatedCompanyId;currency:'BDT';generatedAt:string;conversations:number;leads:number;passports:number;activePassports:number;interviews:number;staff:number;followupsToday:number;followupsOverdue:number;processing:Record<string,number>;leadsByStatus:{label:string;count:number}[];leadsBySource:{label:string;count:number}[];receiptsByStatus:{label:string;count:number;amount:string}[];expenses:{count:number;amount:string}};

type BusinessClient = Awaited<ReturnType<typeof companyBusinessData>>['client'];
type PortalActor = {user: {id: string}; organizationId: string};

export async function readCompanyReport(client: BusinessClient, company: IsolatedCompanyId, signal: AbortSignal): Promise<CompanyReport> {
  const {data,error,response} = await client.functions.invoke<CompanyReport>(
    companyServices[company].functionPrefix + '-workspace?report=1',
    {method:'GET', signal, timeout:40000},
  );
  if (error) {
    if (response?.status===401) throw new AccessError(401,'SIGN_IN_REQUIRED');
    if (response?.status===403) throw new AccessError(403,'COMPANY_ACCESS_DENIED');
    throw new AccessError(503,'COMPANY_DATA_UNAVAILABLE');
  }
  return verifiedCompanyReport(data,company);
}

export async function readFixedCompanyReport(company: IsolatedCompanyId, url: string, key: string, token: string, signal: AbortSignal, transport: typeof fetch = fetch) {
  const response = await transport(url + '?report=1', {
    method:'GET', headers:{apikey:key, Authorization:'Bearer ' + token},
    credentials:'omit', cache:'no-store', redirect:'error', signal:AbortSignal.any([signal, AbortSignal.timeout(40000)]),
  });
  if (!response.ok) {
    if (response.status === 401) throw new AccessError(401, 'SIGN_IN_REQUIRED');
    if (response.status === 403) throw new AccessError(403, 'COMPANY_ACCESS_DENIED');
    throw new AccessError(503, 'COMPANY_DATA_UNAVAILABLE');
  }
  return verifiedCompanyReport(await response.json(), company);
}

export function verifiedCompanyReport(data: CompanyReport|null, company: IsolatedCompanyId): CompanyReport {
  const counts = ['conversations','leads','passports','activePassports','interviews','staff','followupsToday','followupsOverdue'] as const;
  if (!data || data.company!==company || data.currency!=='BDT' ||
      counts.some(key=>!Number.isSafeInteger(data[key])||data[key]<0) ||
      !Array.isArray(data.leadsByStatus) || !Array.isArray(data.leadsBySource) ||
      !Array.isArray(data.receiptsByStatus) || !data.processing ||
      data.leadsByStatus.some(row=>!row||typeof row.label!=='string'||!Number.isSafeInteger(row.count)||row.count<0) ||
      data.leadsByStatus.reduce((total,row)=>total+row.count,0)!==data.leads ||
      new Set(data.leadsByStatus.map(row=>row.label)).size!==data.leadsByStatus.length) {
    throw new AccessError(503,'INVALID_COMPANY_RESPONSE');
  }
  return data;
}

export async function requirePortalReportActor(request: Request, company: IsolatedCompanyId, portal: PortalActor) {
  const actor=await requireCompanyAccess(company,request);
  if (actor.company!==company || actor.companyRole==='operations' || actor.user.id!==portal.user.id ||
      (actor.profile.identityScope==='management' && actor.profile.organizationId!==portal.organizationId)) {
    throw new AccessError(403,'COMPANY_ACCESS_DENIED');
  }
  return actor;
}

export async function readPortalCompanyReport(request: Request, company: IsolatedCompanyId, portal: PortalActor) {
  return (await readScopedPortalCompanyReport(request,company,portal)).report;
}

export async function readScopedPortalCompanyReport(request: Request, company: IsolatedCompanyId, portal: PortalActor) {
  const actor=await requirePortalReportActor(request,company,portal);
  const gateway=await stagedPortalReportGateway(actor,request);
  if (gateway) {
    const report=await readFixedCompanyReport(company,gateway.edgeUrl('workspace'),gateway.publicKey,gateway.accessToken,request.signal);
    return {report,role:actor.companyRole};
  }
  const {client}=await companyBusinessData(actor,request);
  return {report:await readCompanyReport(client,company,request.signal),role:actor.companyRole};
}
