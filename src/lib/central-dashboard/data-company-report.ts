import 'server-only';
import { effectivePermissions, type Authority } from '@/lib/access-control/policy';
import type { PermissionKey } from '@/lib/access-control/registry';
import { requireCompanyAccess } from '@/lib/companies/access';
import { companyBusinessData } from '@/lib/companies/business-data';
import { isIsolatedCompanyId, type IsolatedCompanyId } from '@/lib/companies/catalog';
import { readFixedCompanyReport, type CompanyReport } from '@/lib/companies/report-gateway';
import { requireCompanyWorkspaces } from '@/lib/companies/server-config';
import { AccessError } from '@/lib/security/access';
import type { WorkspaceQuery } from './data';
import type { CentralMetric, CentralWorkspace } from './data-contract';
import { requireCentralAgency } from './server';

const reportPermissions: Record<string, PermissionKey> = {
  passport:'passport.view', leads:'lead.view', visa:'visa.view', medical:'medical.view', bmet:'bmet.view',
  flight:'flight.view', interviews:'report.view', finance:'finance.receipt.view', pending:'finance.receipt.view',
  financeReport:'finance.report.view',
};
const stages: Record<string, { field: string; key: string; label: string }> = {
  medical:{field:'medical',key:'medicalFit',label:'মেডিকেল ফিট'}, visa:{field:'visa',key:'visaStamped',label:'ভিসা স্ট্যাম্পিং'},
  bmet:{field:'permission',key:'bmetPermission',label:'BMET অনুমতি'}, flight:{field:'flight',key:'flightConfirmed',label:'নিশ্চিত ফ্লাইট'},
};
const count = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;

function reportedMetric(metric: CentralMetric, report: CompanyReport): CentralMetric | null {
  let key = metric.key, label = metric.label, value: number | string | null = null, empty = false;
  if (Object.hasOwn(stages,key)) {
    const stage = stages[key];
    const amount = report.processing?.[stage.field];
    if (!count(amount)) return null;
    key = stage.key; label = stage.label; value = amount;
  } else if (key === 'passport' || key === 'leads' || key === 'interviews') {
    value = key === 'passport' ? report.passports : report[key];
    if (!count(value)) return null;
  } else {
    const groups = report.receiptsByStatus;
    if (!Array.isArray(groups) || groups.some(row => !row || typeof row.label !== 'string' || !row.label || row.label !== row.label.trim() || !count(row.count)) ||
        new Set(groups.map(row=>row.label.toLowerCase())).size !== groups.length) return null;
    const group = groups.find(row => row.label.toLowerCase() === (key === 'pending' ? 'pending' : 'approved'));
    if (key === 'financeReport') {
      value = group ? group.amount : '0.00';
      if (typeof value !== 'string' || !/^-?\d{1,32}(\.\d{1,2})?$/.test(value)) return null;
      empty = !group || group.count === 0;
      if (empty && !/^-?0+(\.0+)?$/.test(value)) return null;
    } else {
      value = key === 'finance' ? groups.reduce((total,row)=>total+row.count,0) : group?.count ?? 0;
      if (!count(value)) return null;
    }
  }
  return { key, label, value, state: empty || value === 0 ? 'empty' : 'available',
    ...(key === 'financeReport' ? {unit:'BDT' as const} : {}), source:'agency-report', asOf:report.generatedAt };
}

export async function requireNativeCompanyOwnerOrAdmin(request: Request, agency: IsolatedCompanyId, userId: string) {
  const actor = await requireCompanyAccess(agency,request,'company-only');
  if (actor.user.id !== userId || actor.company !== agency || actor.profile.identityScope !== 'company' ||
      (actor.companyRole !== 'owner' && actor.companyRole !== 'admin')) throw new AccessError(403,'COMPANY_ACCESS_DENIED');
  return actor;
}

export async function addAgencyReportMetrics(request: Request, input: WorkspaceQuery, authority: Authority, payload: CentralWorkspace): Promise<CentralWorkspace> {
  return addScopedCompanyMetrics(request,input,authority,payload,'central_admin',requireCentralAgency);
}

type ReportScope = {agency:string;query:string;status:string;page:number;compare:boolean};
type ReportPage = Pick<CentralWorkspace,'agencyId'|'metrics'|'state'|'total'> & {resource:string};
export async function addScopedCompanyMetrics<P extends ReportPage>(request: Request, input:ReportScope, authority:Authority,
  payload:P, role:'central_admin'|'agency_admin', refresh:(agency:string,permission?:PermissionKey)=>Promise<{authority:Authority}>):Promise<P> {
  const agency = input.agency;
  if (request.method !== 'GET' || !isIsolatedCompanyId(agency) || authority.role !== role ||
      authority.platformMaster || authority.agencyId !== agency || payload.agencyId !== agency || input.page || input.status || input.query) return payload;
  const env = process.env, prefix=agency.toUpperCase();
  if (!env.PROBASHLINK_DATABASE_MODE && !env.PROBASHLINK_DASHBOARD_READ_MODE &&
      env[prefix+'_WORKSPACE_DATA_MODE'] !== 'destination' && env[prefix+'_MASTER_OVERVIEW_SOURCE'] !== 'central-company-gateway') return payload;
  const permissions = effectivePermissions(authority);
  const missing = payload.metrics.filter(m => m.state === 'unavailable' && Object.hasOwn(reportPermissions,m.key) &&
    permissions.includes(reportPermissions[m.key]) && (payload.resource === 'overview' || payload.resource === m.key ||
      (payload.resource === 'finance' && m.key === 'pending')));
  if (!missing.length) return payload;

  let report: CompanyReport | null = null;
  try {
    requireCompanyWorkspaces();
    const actor = await requireNativeCompanyOwnerOrAdmin(request,agency,authority.userId);
    // The existing agency report route selects exactly one configured source from this fixed path.
    const target = new URL('/api/companies/'+agency+'/report',request.url);
    const route = new Request(target,{headers:request.headers,signal:request.signal});
    const business = await companyBusinessData(actor,route);
    const result = await readFixedCompanyReport(agency,business.edgeUrl('workspace'),business.publicKey,business.accessToken,request.signal);
    if (result.company === agency && result.currency === 'BDT' && typeof result.generatedAt === 'string' &&
        /^\d{4}-\d{2}-\d{2}T/.test(result.generatedAt) && Number.isFinite(Date.parse(result.generatedAt))) {
      const after = await requireNativeCompanyOwnerOrAdmin(request,agency,authority.userId);
      if (after.profile.id === actor.profile.id && after.companyRole === actor.companyRole) report = result;
    }
  } catch {
    // This supplemental source is independently authorized. Its failure leaves each original fact unknown.
  }

  const { authority:fresh } = await refresh(agency,input.compare ? 'report.view' : undefined);
  if (fresh.userId !== authority.userId || fresh.role !== role || fresh.platformMaster ||
      fresh.agencyId !== agency || effectivePermissions(fresh).join(',') !== permissions.join(',')) {
    throw new AccessError(403,role === 'central_admin' ? 'CENTRAL_ACCESS_DENIED' : 'AGENCY_ACCESS_DENIED');
  }
  if (!report) return payload;
  const metrics = [...payload.metrics];
  for (const original of missing) {
    const measured = reportedMetric(original,report);
    if (!measured) continue;
    if (measured.key === original.key) metrics[metrics.indexOf(original)] = measured;
    else metrics.push(measured); // Completed stages and counts of records with a status answer different questions.
  }
  const approved = metrics.find(m => m.key === 'financeReport' && m.source === 'agency-report');
  if (payload.resource === 'financeReport' && approved) {
    return { ...payload, metrics, state:approved.state, total:report.receiptsByStatus.find(row=>row.label.toLowerCase()==='approved')?.count ?? 0 };
  }
  return { ...payload,metrics };
}
