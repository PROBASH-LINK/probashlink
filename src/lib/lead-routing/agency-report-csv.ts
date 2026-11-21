import {activityMetrics, type Report} from './master-communication-report';

export const agencyMetricNames = {
  inquiries: 'New inquiries',
  assigned: 'Assigned leads',
  awaiting: 'Chats awaiting Staff reply',
  pending: 'Pending assignment',
  firstReplies: 'First human replies',
  followups: 'Active follow-ups by due time',
  completed: 'Completed inquiries',
  ai: 'AI handling',
  requested: 'Human assistance requested',
  taken: 'Staff accepted',
  open: 'Open assigned chats',
  today: 'Open follow-ups due today',
  overdue: 'Open overdue follow-ups',
  waitingFirst: 'Awaiting first human reply',
  timedFirst: 'First human replies with measured response time',
} as const;

export type ReportCsvFilters = {
  from:string|null; to:string|null; startTime:string|null; endTime:string|null; channel:string|null; agency:string|null;
};

function csvCell(value:string|number|null) {
  let field=String(value??'');
  // Preserve names as spreadsheet text, including names starting with a formula prefix.
  if (/^\s*[=+@-]|^[\t\r\n]/.test(field)) field="'"+field;
  return '"'+field.replaceAll('"','""')+'"';
}

export function agencyReportCsv(
  report:Pick<Report,'asOf'|'agencies'|'totals'|'coverage'>, filters:ReportCsvFilters, headers:Record<string,string>={},
) {
  const keys=activityMetrics;
  const recorded=report.coverage==='recorded';
  const columns=['Row','Agency ID','Agency','Period start (Dhaka, inclusive)','Period end (Dhaka, inclusive minute)',
    'Channel filter','Agency filter','Report time (ISO 8601)',...(recorded?['Historical coverage']:[]),...keys.map(key=>agencyMetricNames[key])];
  const periodStart=filters.from ? filters.from+' '+(filters.startTime??'00:00') : 'All time';
  const periodEnd=filters.to ? filters.to+' '+(filters.endTime??'23:59') : 'All time';
  const details=[periodStart,periodEnd,filters.channel??'All',filters.agency??'All',report.asOf];
  if (recorded) details.push('Recorded evidence only. Earlier events may be unavailable.');
  const rows:(string|number|null)[][]=[columns];
  for (const agency of report.agencies) {
    rows.push(['Agency',agency.id,agency.name,...details,...keys.map(key=>agency.counts[key])]);
  }
  rows.push(['Total','','All selected agencies',...details,...keys.map(key=>report.totals[key])]);
  return new Response('\uFEFF'+rows.map(row=>row.map(csvCell).join(',')).join('\r\n')+'\r\n',{
    headers:{...headers,'Content-Type':'text/csv; charset=utf-8',
      'Content-Disposition':'attachment; filename="agency-inquiry-report-'+(filters.from??'all')+'-'+(filters.to??'dates')+'.csv"'},
  });
}
