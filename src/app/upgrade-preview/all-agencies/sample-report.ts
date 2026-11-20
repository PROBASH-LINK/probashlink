import {agencyReportCsv, type ReportCsvFilters} from '@/lib/lead-routing/agency-report-csv';
import {
  dateInDhaka, metricLabels, reportPath, type Counts, type InquiryRow, type Metric, type Report, type StaffRow,
} from '@/lib/lead-routing/master-communication-report';
import {makeSampleInquiries, sampleAgencies} from './sample-inquiries';

const metrics = Object.keys(metricLabels) as Metric[];
const reportAgency = (row: InquiryRow) => row.agency ?? row.routingPreference ?? '__central';
type Fact = {row: InquiryRow; matches: Record<Metric, boolean>};

function classify(rows: InquiryRow[], filters: ReportCsvFilters, asOf: string): Fact[] {
  const now = Date.parse(asOf);
  const today = dateInDhaka(new Date(now));
  const start = filters.from ? Date.parse(filters.from + 'T' + (filters.startTime ?? '00:00') + ':00+06:00') : -Infinity;
  const end = filters.to ? Date.parse(filters.to + 'T' + (filters.endTime ?? '23:59') + ':00+06:00') + 60_000 : Infinity;
  if (!(start < end)) throw Error('শুরু ও শেষের তারিখ এবং সময় ক্রমানুসারে দিন।');
  const inWindow = (time: string|null) => {
    if (!time) return false;
    const at = Date.parse(time);
    return start <= at && at < end;
  };
  const eventInWindow = (time: string|null) => time !== null && inWindow(time) && Date.parse(time) <= now;
  return rows.map(row => {
    const cohort = !filters.from || inWindow(row.receivedAt);
    const openInCohort = cohort && row.chatOpen;
    const due = row.chatOpen && row.workStatus !== 'completed' ? row.dueAt : null;
    const first = eventInWindow(row.firstReplyAt);
    const completed = row.workStatus === 'completed';
    return {row, matches: {
      inquiries: cohort,
      assigned: eventInWindow(row.assignedAt) || (!filters.from && !row.assignedAt && Boolean(row.staff)),
      awaiting: openInCohort && row.waitingSeconds !== null,
      pending: openInCohort && !row.staff,
      firstReplies: first || (!filters.from && row.firstReplyTimeUnknown),
      followups: inWindow(due),
      completed: eventInWindow(row.completedAt) || (!filters.from && completed && !row.completedAt),
      ai: openInCohort && row.handover === 'ai',
      requested: openInCohort && row.handover === 'awaiting_staff',
      taken: openInCohort && row.handover === 'staff_active',
      open: openInCohort && Boolean(row.staff),
      today: Boolean(due && inWindow(due) && dateInDhaka(new Date(due)) === today),
      overdue: Boolean(due && Date.parse(due) < now && (inWindow(asOf) || inWindow(due))),
      waitingFirst: openInCohort && row.firstWaitSeconds !== null,
      timedFirst: first && row.firstReplySeconds !== null,
    }};
  });
}

function counts(facts: Fact[]): Counts {
  return Object.fromEntries(metrics.map(key => [key, facts.filter(f => f.matches[key]).length])) as Counts;
}

function staffSummary(rows: InquiryRow[], facts: Fact[]): StaffRow[] {
  const members = new Map<string, InquiryRow>();
  for (const row of rows) {
    if (row.agency && row.staff) members.set(row.agency + '/' + row.staff, row);
  }
  return Array.from(members.values(), member => {
    const owned = facts.filter(f => f.row.agency === member.agency && f.row.staff === member.staff);
    const replies = owned.filter(f => f.matches.timedFirst).map(f => f.row.firstReplySeconds!);
    const waits = owned.filter(f => f.matches.waitingFirst).map(f => f.row.firstWaitSeconds!);
    return {
      agency: member.agency!, id: member.staff!, name: member.staffName, counts: counts(owned),
      avgFirstReplySeconds: replies.length ? Math.round(replies.reduce((sum,n) => sum+n,0)/replies.length) : null,
      longestWaitSeconds: waits.length ? Math.max(...waits) : null,
    };
  });
}

// A reader owns one frozen set of sample events. Drill pages and CSV must
// present the same reference time and filter revision that produced the tile.
export function createSampleReportReader(asOf: string) {
  const rows = makeSampleInquiries(asOf).sort((a,b) => Number(b.id)-Number(a.id));
  return async (path: string, signal?: AbortSignal): Promise<Response> => {
    signal?.throwIfAborted();
    const [endpoint, search] = path.split('?');
    if (endpoint !== reportPath) throw Error('স্থানীয় নমুনায় এই তথ্য নেই।');
    const query = new URLSearchParams(search);
    const filters: ReportCsvFilters = {
      from: query.get('from'), to: query.get('to'), startTime: query.get('startTime'), endTime: query.get('endTime'),
      agency: query.get('agency'), channel: query.get('channel'),
    };
    const revision = JSON.stringify([asOf, filters]);
    const selected = rows.filter(row => !filters.agency || filters.agency === reportAgency(row));
    const scoped = selected.filter(row => !filters.channel || filters.channel === row.channel);
    const facts = classify(scoped, filters, asOf);
    const metric = query.get('metric');
    const csv = query.get('format') === 'csv';
    if ((metric || csv) && (query.get('asOf') !== asOf || query.get('revision') !== revision))
      throw Error('ফিল্টার বা রিপোর্টের সময় বদলেছে। রিপোর্ট হালনাগাদ করে আবার খুলুন।');

    if (metric) {
      if (!Object.hasOwn(metricLabels, metric)) throw Error('এই সূচকের নমুনা তালিকা নেই।');
      const agency = query.get('drillAgency'), staff = query.get('staff'), before = query.get('before');
      const matches = facts.filter(f => f.matches[metric as Metric] &&
        (!agency || agency === reportAgency(f.row)) && (!staff || staff === f.row.staff));
      const remaining = matches.filter(f => !before || Number(f.row.id) < Number(before));
      const items = remaining.slice(0,50).map(({row}) => ({
        ...row,
        waitingSeconds: metric === 'pending' && row.receivedAt
          ? Math.floor((Date.parse(asOf)-Date.parse(row.receivedAt))/1000) : row.waitingSeconds,
      }));
      return Response.json({asOf, revision, items, matchedCount: matches.length,
        next: remaining.length > items.length ? items.at(-1)?.id : null});
    }

    const directory: {id:string; name:string}[] = [...sampleAgencies];
    if (facts.some(f => reportAgency(f.row) === '__central' && metrics.some(k => f.matches[k])))
      directory.push({id:'__central',name:'Central · Agency pending'});
    const report: Report = {
      asOf, revision, totals: counts(facts),
      agencies: directory.filter(a => !filters.agency || a.id === filters.agency).map(a => ({
        ...a, counts: counts(facts.filter(f => reportAgency(f.row) === a.id)),
      })),
      staff: staffSummary(selected, facts),
      dataGaps: {
        completionTime: scoped.filter(r => r.workStatus === 'completed' && !r.completedAt).length,
        assignmentTime: scoped.filter(r => r.staff && !r.assignedAt).length,
        firstReplyTime: scoped.filter(r => r.firstReplyTimeUnknown).length,
        receiptTime: scoped.filter(r => !r.receivedAt).length,
      },
    };
    return csv ? agencyReportCsv(report,filters) : Response.json(report);
  };
}
