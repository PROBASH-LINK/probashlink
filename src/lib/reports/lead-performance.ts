import { isSupportedCountry } from '@/lib/finance/country-scope';

export const leadReportMetrics = ['leads', 'contacted_leads', 'uncontacted_leads', 'call_attempts', 'connected_calls', 'unique_contacted', 'current_owned', 'assigned', 'accepted', 'followup_due', 'followup_overdue', 'accept_overdue', 'contact_overdue', 'arrivals'] as const;
export type LeadReportMetric = typeof leadReportMetrics[number];
export type LeadReportPeriod = 'today' | 'yesterday' | 'week' | 'month' | 'custom';
export type LeadReportFilters = { from: string; to: string; country: string | null; staff: string | null; source: string | null; asOf?: string };
export type LeadReportWindow = { from: string; to: string; start: string; end: string; asOf: string };
export type LeadReportScope = { country: string | null; staff: string | null; source: string | null; organizationId: string; role: string };
export type LeadReportStaff = {
  key: string; name: string; identityState: 'known' | 'legacy' | 'unassigned'; leads: number; currentOwned: number;
  attempts: number; connectedCalls: number; uniqueContacted: number; assigned: number; accepted: number;
  followupsToday: number; followupsOverdue: number; awaitingAcceptance: number; contactOverdue: number; medianResponseMinutes: number | null;
};
export type LeadReportSource = { source: string; leads: number; contacted: number; interested: number; visitPlanned: number; attempts: number; connectedCalls: number; uniqueContacted: number; medianResponseMinutes: number | null };
export type LeadPerformanceReport = {
  complete: true; window: LeadReportWindow; scope: LeadReportScope;
  cohort: { leads: number; statuses: { status: string; count: number }[]; contacted: number; uncontacted: number; medianResponseMinutes: number | null; responseEligible: number; responseInvalid: number };
  activity: { attempts: number; connectedCalls: number; uniqueContacted: number };
  backlog: { currentOwned: number; followupsToday: number; followupsOverdue: number; awaitingAcceptance: number; contactOverdue: number };
  work: { assigned: number; accepted: number; arrived: number };
  staff: LeadReportStaff[]; sources: LeadReportSource[];
  coverage: { trackedLeads: number; untrackedLeads: number; countryReview: number; excludedSystemEvents: number; unresolvedStaff: number; visitRecords: number };
  capabilities: { assignmentHistory: 'partial'; sales: false; campaign: false; arrivals: true };
  filters: { staffOptions: { value: string; label: string }[]; sourceOptions: string[] };
};
export type LeadReportDetailRow = { rowId: string; leadId: number; name: string; staff: string; source: string; status: string; country: string | null; occurredAt: string | null; outcome?: string | null; responseMinutes?: number | null };
export type LeadReportDetail = { complete: true; window: LeadReportWindow; scope: LeadReportScope; metric: LeadReportMetric; total: number; uniqueLeads: number; rows: LeadReportDetailRow[]; page: number; pageSize: number };
export type LeadReportRequest = LeadReportFilters & { metric?: LeadReportMetric; status?: string; page: number; pageSize: number };

export const dhakaDay = (date = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(date);
export function leadReportDates(period: Exclude<LeadReportPeriod, 'custom'>, now = new Date()) {
  const today = dhakaDay(now);
  const to = period === 'yesterday' ? new Date(Date.parse(`${today}T00:00:00Z`) - 86400000).toISOString().slice(0, 10) : today;
  const days = period === 'week' ? 6 : period === 'month' ? 29 : 0;
  const from = new Date(Date.parse(`${to}T00:00:00Z`) - days * 86400000).toISOString().slice(0, 10);
  return { from, to };
}
function validDay(value: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
}
export function parseLeadReportRequest(params: URLSearchParams, now = new Date()): LeadReportRequest {
  const from = params.get('from') || '', to = params.get('to') || '';
  const country = params.get('country') || null, staff = params.get('staff') || null, source = params.get('source') || null;
  const metricValue = params.get('report_metric') || params.get('metric') || undefined;
  const metric = metricValue as LeadReportMetric | undefined;
  const status = params.get('status') || undefined;
  const asOf = params.get('as_of') || params.get('asOf') || undefined;
  const page = Number(params.get('page') || '1'), pageSize = Number(params.get('page_size') || '50');
  if (!validDay(from) || !validDay(to) || from < '2000-01-01' || to > '2100-12-31' || to < from || (Date.parse(to) - Date.parse(from)) / 86400000 > 366 ||
      (country !== null && !isSupportedCountry(country)) || (staff?.length || 0) > 200 || (source?.length || 0) > 200 || (status?.length || 0) > 100 ||
      (metric !== undefined && !leadReportMetrics.includes(metric)) || !Number.isSafeInteger(page) || page < 1 || page > 200000 || !Number.isInteger(pageSize) || pageSize < 1 || pageSize > 100 ||
      (asOf !== undefined && (!/^\d{4}-\d{2}-\d{2}T/.test(asOf) || !Number.isFinite(Date.parse(asOf)) || Date.parse(asOf) > now.getTime() || Date.parse(asOf) < Date.parse('2000-01-01')))) {
    throw new Error('INVALID_REPORT_FILTER');
  }
  return { from, to, country, staff, source, asOf, metric, status, page, pageSize };
}

export function leadReportSearch(filters: LeadReportFilters, extra: { metric?: LeadReportMetric; status?: string; page?: number; pageSize?: number } = {}) {
  const params = new URLSearchParams({ from: filters.from, to: filters.to });
  if (filters.country) params.set('country', filters.country);
  if (filters.staff) params.set('staff', filters.staff);
  if (filters.source) params.set('source', filters.source);
  if (filters.asOf) params.set('as_of', filters.asOf);
  if (extra.metric) params.set('report_metric', extra.metric);
  if (extra.status) params.set('status', extra.status);
  if (extra.page) params.set('page', String(extra.page));
  if (extra.pageSize) params.set('page_size', String(extra.pageSize));
  return params;
}
export function leadReportHref(filters: LeadReportFilters, metric: LeadReportMetric, extra: { status?: string; page?: number } = {}) {
  const params = leadReportSearch(filters, { ...extra, metric });
  params.set('view', 'leads');
  return `/management/dashboard/whatsapp-chat?${params}`;
}
