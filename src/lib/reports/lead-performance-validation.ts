import type { LeadReportRequest, LeadPerformanceReport, LeadReportDetail } from './lead-performance';

type ObjectValue = Record<string, unknown>;
const object = (value: unknown): value is ObjectValue => value !== null && typeof value === 'object' && !Array.isArray(value);
const count = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
const counts = (value: unknown, keys: string[]): value is ObjectValue => object(value) && keys.every(key => count(value[key]));
const median = (value: unknown) => value === null || (typeof value === 'number' && Number.isFinite(value) && value >= 0);
const timestamp = (value: unknown): value is string => typeof value === 'string' && Number.isFinite(Date.parse(value));
const unique = (rows: ObjectValue[], key: string) => rows.every(row => typeof row[key] === 'string' && String(row[key]).length > 0) && new Set(rows.map(row => row[key])).size === rows.length;
const sum = (rows: ObjectValue[], key: string) => rows.reduce((total, row) => total + Number(row[key]), 0);

/** A mismatched or truncated success must never be released as a complete report. */
export function verifyLeadReportResponse(value: unknown, input: LeadReportRequest, organizationId: string): value is LeadPerformanceReport | LeadReportDetail {
  if (!object(value) || value.complete !== true || !object(value.scope) || !object(value.window)) return false;
  const scope = value.scope, window = value.window;
  if (scope.organizationId !== organizationId || !['Admin', 'HR', 'Staff'].includes(String(scope.role)) || scope.country !== input.country || scope.source !== input.source || scope.staff !== input.staff ||
      window.from !== input.from || window.to !== input.to || !timestamp(window.asOf) || !timestamp(window.start) || !timestamp(window.end)) return false;
  const start = Date.parse(`${input.from}T00:00:00+06:00`);
  const end = Date.parse(`${input.to}T00:00:00+06:00`) + 86400000;
  if (Date.parse(window.start) !== start || Date.parse(window.end) !== Math.min(end, Date.parse(window.asOf)) || Date.parse(window.asOf) > Date.now() + 60000 ||
      (input.asOf && Math.abs(Date.parse(window.asOf) - Date.parse(input.asOf)) > 1000)) return false;
  if (input.metric) {
    if (value.metric !== input.metric || value.page !== input.page || value.pageSize !== input.pageSize || !count(value.total) || !count(value.uniqueLeads) || value.uniqueLeads > value.total || !Array.isArray(value.rows)) return false;
    const expected = Math.min(input.pageSize, Math.max(0, value.total - (input.page - 1) * input.pageSize));
    if (value.rows.length !== expected) return false;
    const ids = new Set<string>();
    return value.rows.every(row => {
      if (!object(row) || typeof row.rowId !== 'string' || ids.has(row.rowId) || !Number.isSafeInteger(row.leadId) || Number(row.leadId) <= 0 ||
          !['name','staff','source','status'].every(key => typeof row[key] === 'string') || !(row.country === null || typeof row.country === 'string') ||
          !(row.occurredAt === null || timestamp(row.occurredAt)) ||
          !(row.outcome === undefined || row.outcome === null || typeof row.outcome === 'string') ||
          !(row.responseMinutes === undefined || median(row.responseMinutes))) return false;
      ids.add(row.rowId); return true;
    });
  }
  const { cohort, activity, backlog, work, coverage } = value;
  if (!counts(cohort, ['leads','contacted','uncontacted','responseEligible','responseInvalid']) || !median(cohort.medianResponseMinutes) || !Array.isArray(cohort.statuses) ||
      !counts(activity, ['attempts','connectedCalls','uniqueContacted']) || !counts(backlog, ['currentOwned','followupsToday','followupsOverdue','awaitingAcceptance','contactOverdue']) ||
      !counts(work, ['assigned','accepted','arrived']) || !counts(coverage, ['trackedLeads','untrackedLeads','countryReview','excludedSystemEvents','unresolvedStaff','visitRecords'])) return false;
  if (Number(cohort.contacted) + Number(cohort.uncontacted) !== cohort.leads || cohort.responseEligible !== cohort.contacted || Number(cohort.responseInvalid) > Number(cohort.leads) ||
      Number(coverage.trackedLeads) + Number(coverage.untrackedLeads) !== cohort.leads ||
      Number(activity.uniqueContacted) > Number(activity.connectedCalls) || Number(activity.connectedCalls) > Number(activity.attempts)) return false;
  if (!cohort.statuses.every(row => object(row) && typeof row.status === 'string' && count(row.count)) || cohort.statuses.reduce((sum, row) => sum + Number(row.count), 0) !== cohort.leads) return false;
  if (!Array.isArray(value.staff) || !value.staff.every(row => counts(row, ['leads','currentOwned','attempts','connectedCalls','uniqueContacted','assigned','accepted','followupsToday','followupsOverdue','awaitingAcceptance','contactOverdue']) && typeof row.key === 'string' && typeof row.name === 'string' && ['known','legacy','unassigned'].includes(String(row.identityState)) && median(row.medianResponseMinutes))) return false;
  if (!Array.isArray(value.sources) || !value.sources.every(row => counts(row, ['leads','contacted','interested','visitPlanned','attempts','connectedCalls','uniqueContacted']) && typeof row.source === 'string' && median(row.medianResponseMinutes))) return false;
  if (!unique(value.staff, 'key') || !unique(value.sources, 'source')) return false;
  // Every additive metric belongs to exactly one staff identity. Distinct leads
  // contacted by different callers overlap, so uniqueContacted is not additive.
  const staffTotals: Record<string, unknown> = {
    leads: cohort.leads, currentOwned: backlog.currentOwned, attempts: activity.attempts, connectedCalls: activity.connectedCalls,
    assigned: work.assigned, accepted: work.accepted, followupsToday: backlog.followupsToday, followupsOverdue: backlog.followupsOverdue,
    awaitingAcceptance: backlog.awaitingAcceptance, contactOverdue: backlog.contactOverdue,
  };
  if (Object.entries(staffTotals).some(([key, total]) => sum(value.staff as ObjectValue[], key) !== total) ||
      value.staff.some(row => row.uniqueContacted > row.connectedCalls || row.connectedCalls > row.attempts)) return false;
  // A canonical lead has one stored source, so source-level unique counts add up.
  if (sum(value.sources, 'leads') !== cohort.leads || sum(value.sources, 'contacted') !== cohort.contacted ||
      sum(value.sources, 'attempts') !== activity.attempts || sum(value.sources, 'connectedCalls') !== activity.connectedCalls ||
      sum(value.sources, 'uniqueContacted') !== activity.uniqueContacted ||
      value.sources.some(row => row.contacted > row.leads || row.uniqueContacted > row.connectedCalls || row.connectedCalls > row.attempts)) return false;
  if (!object(value.filters) || !Array.isArray(value.filters.staffOptions) || !value.filters.staffOptions.every(row => object(row) && typeof row.value === 'string' && typeof row.label === 'string') || !Array.isArray(value.filters.sourceOptions) || !value.filters.sourceOptions.every(row => typeof row === 'string')) return false;
  if (!object(value.capabilities) || value.capabilities.assignmentHistory !== 'partial' || value.capabilities.sales !== false || value.capabilities.campaign !== false || value.capabilities.arrivals !== true) return false;
  return true;
}
