import type { CompanyId } from '../companies/catalog';
import type { CompanyReport, readScopedPortalCompanyReport } from '../companies/report-gateway';
import type { MessagingHealth } from './messaging-health';

export type AgencyOperations = {
  agency: CompanyId; asOf: string; source: 'management' | 'central-company-gateway' | 'destination';
  staff: number | null; passports: number | null; medical: number | null; visas: number | null; flights: number | null;
  overdue: number | null; pendingReceipts: number | null; approvedBDT: string | null;
};
export type RegistrySummary = { agencies: number; activeAgencies: number; suspendedAgencies: number; inheritedAgencies: number; assignedUsers: number };
const count = (n: unknown): number | null => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0 ? n : null;
const date = (d: unknown): d is string => typeof d === 'string' && Number.isFinite(Date.parse(d));
const money = (amount: unknown): string | null => typeof amount === 'string' && /^-?\d{1,20}(?:\.\d{1,2})?$/.test(amount) ? amount : null;

export function registrySummary(raw: unknown): RegistrySummary | null {
  if (!raw || typeof raw !== 'object') return null;
  const row = raw as Record<string, unknown>;
  const agencies = count(row.agencies), activeAgencies = count(row.activeAgencies);
  const inheritedAgencies = count(row.inheritedAgencies), suspendedAgencies = count(row.suspendedAgencies), assignedUsers = count(row.assignedUsers);
  if (agencies === null || inheritedAgencies === null || activeAgencies === null || suspendedAgencies === null || assignedUsers === null ||
      activeAgencies + suspendedAgencies + inheritedAgencies !== agencies) return null;
  return { agencies, activeAgencies, suspendedAgencies, inheritedAgencies, assignedUsers };
}

type ReportRole = Awaited<ReturnType<typeof readScopedPortalCompanyReport>>['role'];
type ReportSource = 'central-company-gateway' | 'destination';

export function scopedReceiptGroups(agency: Exclude<CompanyId,'alislah'>, source: ReportSource, role: ReportRole, row: CompanyReport) {
  const groups = row.receiptsByStatus;
  if (row.company !== agency || !Array.isArray(groups) || groups.some(item =>
    !item || typeof item.label !== 'string' || count(item.count) === null) ||
    new Set(groups.map(item => item.label)).size !== groups.length) return null;
  // Some reports return an empty array when this company role cannot see receipts.
  const hrSource = groups.length > 0 || (source === 'central-company-gateway' && (agency === 'mahmuda' || agency === 'ayman'));
  return role === 'owner' || role === 'admin' || (role === 'hr' && hrSource) ? groups : null;
}

export function agencySummary(agency: Exclude<CompanyId,'alislah'>, source: ReportSource, role: ReportRole, row: CompanyReport): AgencyOperations {
  if (row.company !== agency || row.currency !== 'BDT' || !date(row.generatedAt)) throw Error('INVALID_AGENCY_REPORT');
  const groups = scopedReceiptGroups(agency, source, role, row);
  // These are grouped totals from this tenant's report. An absent group has zero rows only when the grouping is complete.
  const approved = groups?.find(item => item.label === 'Approved');
  return { agency, source, asOf: row.generatedAt, staff: count(row.staff), passports: count(row.passports),
    medical: count(row.processing?.medical), visas: count(row.processing?.visa), flights: count(row.processing?.flight),
    overdue: count(row.followupsOverdue), pendingReceipts: groups ? groups.find(item => item.label === 'Pending')?.count ?? 0 : null,
    approvedBDT: !groups ? null : approved ? money(approved.amount) : '0.00' };
}

export function integrationSummary(report: MessagingHealth) {
  return { asOf: report.checked_at, companies: report.companies.map(row => ({
    agency: row.company, channels: row.channels.filter(item => ['whatsapp','messenger','instagram'].includes(item.channel))
      .map(({ channel, verified, enabled }) => ({ channel, verified, enabled })),
    queues: row.queues.map(({ source, state, total }) => ({ source, state, total })),
    outcomes: row.outcomes.map(({ state, total }) => ({ state, total })),
  })) };
}
export type IntegrationSummary = ReturnType<typeof integrationSummary>;
