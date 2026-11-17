import { leadReportSearch, parseLeadReportRequest, type LeadReportMetric, type LeadReportRequest } from './lead-performance';

type MetricDescription = { title: string; unit: string; kind: 'lead' | 'call' | 'work' | 'visit'; time: string; note: string };
const cohortNote = 'নির্বাচিত সময়ে তৈরি লিডের বর্তমান অবস্থা। এটি অতীতের status history নয়।';
const stockNote = 'এই তালিকা বর্তমান বকেয়া দায়িত্বের; নির্বাচিত সময়ে তৈরি লিডের মধ্যে সীমাবদ্ধ নয়।';
export const leadReportMetricDescriptions: Record<LeadReportMetric, MetricDescription> = {
  leads: { title: 'নির্বাচিত সময়ে পাওয়া লিড', unit: 'লিড', kind: 'lead', time: 'লিড তৈরির সময়', note: cohortNote },
  contacted_leads: { title: 'সফল যোগাযোগ পাওয়া লিড', unit: 'লিড', kind: 'lead', time: 'প্রথম সফল যোগাযোগ', note: `${cohortNote} সময়টি প্রথম নথিভুক্ত সফল যোগাযোগের।` },
  uncontacted_leads: { title: 'সফল যোগাযোগ বাকি লিড', unit: 'লিড', kind: 'lead', time: 'লিড তৈরির সময়', note: `${cohortNote} সফল outcome নেই মানে কখনও কলের চেষ্টা হয়নি এমন নয়।` },
  call_attempts: { title: 'কলের প্রচেষ্টার তালিকা', unit: 'কলের রেকর্ড', kind: 'call', time: 'কল লগের সময়', note: 'প্রতিটি row একটি নথিভুক্ত call attempt। একই লিডে একাধিক কল আলাদা রেকর্ড; স্টাফ হলেন প্রকৃত নথিভুক্ত কলকারী।' },
  connected_calls: { title: 'সফল call outcome', unit: 'কলের রেকর্ড', kind: 'call', time: 'কল লগের সময়', note: 'স্টাফের সংরক্ষিত সফল outcome; provider-verified ফোন সংযোগ নয়। একই লিডে একাধিক সফল কল থাকতে পারে।' },
  unique_contacted: { title: 'পৃথক contacted leads', unit: 'লিড', kind: 'lead', time: 'সময়ের মধ্যে প্রথম সফল কল', note: 'নির্বাচিত সময়ে সফল outcome পাওয়া পৃথক লিড; পুরোনো লিডে নতুন কলও অন্তর্ভুক্ত। স্টাফ filter নথিভুক্ত কলকারীর।' },
  current_owned: { title: 'বর্তমান দায়িত্বে থাকা লিড', unit: 'লিড', kind: 'lead', time: '', note: stockNote },
  assigned: { title: 'নথিভুক্ত assignment', unit: 'দায়িত্বের রেকর্ড', kind: 'work', time: 'দায়িত্ব দেওয়ার সময়', note: 'নির্বাচিত সময়ে নথিভুক্ত assignment। পুরোনো সব লিডের assignment history নেই; একই লিডে একাধিক দায়িত্বের রেকর্ড থাকতে পারে।' },
  accepted: { title: 'নথিভুক্ত দায়িত্ব গ্রহণ', unit: 'দায়িত্বের রেকর্ড', kind: 'work', time: 'গ্রহণের সময়', note: 'নির্বাচিত সময়ে নথিভুক্ত acceptance। অনুপস্থিত history-কে দায়িত্ব গ্রহণ করেননি ধরে নেওয়া হয়নি।' },
  followup_due: { title: 'আজ follow-up বাকি', unit: 'লিড', kind: 'lead', time: '', note: `${stockNote} “আজ” রিপোর্ট cutoff-এর ঢাকা তারিখ।` },
  followup_overdue: { title: 'Follow-up overdue', unit: 'লিড', kind: 'lead', time: '', note: stockNote },
  accept_overdue: { title: 'দায়িত্ব গ্রহণে বিলম্ব', unit: 'দায়িত্বের রেকর্ড', kind: 'work', time: '', note: `${stockNote} কেবল নথিভুক্ত work deadline থেকে গণনা।` },
  contact_overdue: { title: 'প্রথম যোগাযোগে বিলম্ব', unit: 'দায়িত্বের রেকর্ড', kind: 'work', time: '', note: `${stockNote} কেবল নথিভুক্ত work deadline থেকে গণনা।` },
  arrivals: { title: 'নথিভুক্ত office arrival', unit: 'ভিজিটের রেকর্ড', kind: 'visit', time: 'ভিজিটের সময়', note: 'নির্বাচিত সময়ে arrived হিসেবে নথিভুক্ত ভিজিট; planned visit ও বাস্তব arrival আলাদা।' },
};

export function parseLeadDrilldown(params: URLSearchParams, now = new Date()) {
  const input = parseLeadReportRequest(params, now);
  if (!input.metric) throw new Error('INVALID_REPORT_FILTER');
  return input as LeadReportRequest & { metric: LeadReportMetric };
}

/** Preserve literal filter values and cutoff; never navigate by phone/name matching. */
export function leadDrilldownHref(input: LeadReportRequest, options: { leadId?: number | null; page?: number; asOf?: string } = {}) {
  if (!input.metric) throw new Error('INVALID_REPORT_FILTER');
  const params = leadReportSearch({ ...input, asOf: options.asOf ?? input.asOf }, { metric: input.metric, status: input.status, page: options.page ?? input.page, pageSize: input.pageSize });
  params.set('view', 'leads');
  if (options.leadId != null) {
    if (!Number.isSafeInteger(options.leadId) || options.leadId <= 0) throw new Error('INVALID_LEAD');
    params.set('lead', String(options.leadId));
  }
  return `/management/dashboard/whatsapp-chat?${params}`;
}

export function leadDrilldownBackHref(input: LeadReportRequest, asOf?: string) {
  const params = leadReportSearch({ ...input, asOf: asOf ?? input.asOf });
  params.set('view', 'reports');
  return `/management/dashboard/whatsapp-chat?${params}`;
}
