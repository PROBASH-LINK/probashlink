import type { SupabaseClient } from '@supabase/supabase-js';
import { buildStaffReport, leadCountryFilter, leadCountryReviewFilter, type ReportWindow } from './country-report';
import { createBoundedRead, readCompleteReportRows, requireExactCount } from './paged-read';

type ReportClient = Pick<SupabaseClient, 'from'>;
export type ReportLead = { id: number | string; status: string | null; visit_date: string | null; assigned_to: string | null; created_at: string };
type ReportCall = { id: number | string; lead_id: number | string; created_at: string };
type ReportStaff = { id: number | string; name: string | null; username: string | null; on_ad: boolean | null };

function validateWindow(window: ReportWindow) {
  if (!Number.isFinite(Date.parse(window.start)) || !Number.isFinite(Date.parse(window.end)) || Date.parse(window.start) > Date.parse(window.end)) {
    throw new Error('রিপোর্টের সময়সীমা সঠিক নয়।');
  }
}

function leadCount(client: ReportClient, country: string, window: ReportWindow, signal: AbortSignal) {
  return client.from('leads').select('id', { count: 'exact', head: true })
    .gte('created_at', window.start).lte('created_at', window.end).or(leadCountryFilter(country)).abortSignal(signal);
}

function staffCount(client: ReportClient, signal: AbortSignal) {
  return client.from('staff_list').select('id', { count: 'exact', head: true }).abortSignal(signal);
}

function requireUnchanged(actual: number, expected: number) {
  if (actual !== expected) throw new Error('রিপোর্ট পড়ার সময়ে তথ্য বদলেছে। অসম্পূর্ণ হিসাব বন্ধ আছে; আবার চেষ্টা করুন।');
}

async function readLeads(client: ReportClient, country: string, window: ReportWindow, signal: AbortSignal) {
  const filter = leadCountryFilter(country);
  return readCompleteReportRows<ReportLead>({
    label: 'লিডের তালিকা', signal,
    readPage(afterId, pageSize, requestSignal) {
      let query = client.from('leads').select('id,status,visit_date,assigned_to,created_at', { count: 'exact' })
        .gte('created_at', window.start).lte('created_at', window.end).or(filter);
      if (afterId !== null) query = query.gt('id', afterId);
      return query.order('id', { ascending: true }).range(0, pageSize - 1).abortSignal(requestSignal);
    },
    readCount: requestSignal => leadCount(client, country, window, requestSignal),
  });
}

async function readReviewCount(client: ReportClient, window: ReportWindow, signal: AbortSignal) {
  return requireExactCount(await client.from('leads').select('id', { count: 'exact', head: true })
    .gte('created_at', window.start).lte('created_at', window.end).or(leadCountryReviewFilter()).abortSignal(signal), 'দেশের তথ্য পর্যালোচনার সংখ্যা');
}

async function readStaff(client: ReportClient, signal: AbortSignal) {
  return readCompleteReportRows<ReportStaff>({
    label: 'স্টাফের তালিকা', signal,
    readPage(afterId, pageSize, requestSignal) {
      let query = client.from('staff_list').select('id,name,username,on_ad', { count: 'exact' });
      if (afterId !== null) query = query.gt('id', afterId);
      return query.order('id', { ascending: true }).range(0, pageSize - 1).abortSignal(requestSignal);
    },
    readCount: requestSignal => staffCount(client, requestSignal),
  });
}

async function readCalls(client: ReportClient, leads: ReportLead[], window: ReportWindow, signal: AbortSignal) {
  const batches: string[][] = [];
  for (let offset = 0; offset < leads.length; offset += 200) batches.push(leads.slice(offset, offset + 200).map(lead => String(lead.id)));
  const calls: ReportCall[] = [];
  const seen = new Set<string>();
  let nextBatch = 0;
  // Three workers bound URL size, simultaneous requests and latency for large reports.
  await Promise.all(Array.from({ length: Math.min(3, batches.length) }, async () => {
    while (nextBatch < batches.length) {
      if (signal.aborted) throw Object.assign(new Error('তথ্য পড়ার অনুরোধ বাতিল হয়েছে।'), { name: 'AbortError' });
      const ids = batches[nextBatch++], allowedIds = new Set(ids);
      const rows = await readCompleteReportRows<ReportCall>({
        label: 'কলের তালিকা', signal,
        readPage(afterId, pageSize, requestSignal) {
          let query = client.from('lead_call_logs').select('id,lead_id,created_at', { count: 'exact' }).in('lead_id', ids)
            .gte('created_at', window.start).lte('created_at', window.end);
          if (afterId !== null) query = query.gt('id', afterId);
          return query.order('id', { ascending: true }).range(0, pageSize - 1).abortSignal(requestSignal);
        },
        readCount: requestSignal => client.from('lead_call_logs').select('id', { count: 'exact', head: true }).in('lead_id', ids)
          .gte('created_at', window.start).lte('created_at', window.end).abortSignal(requestSignal),
      });
      if (calls.length + rows.length > 100_000) throw new Error('কলের তালিকা এই ভিউয়ের নিরাপদ সীমার চেয়ে বড়। ছোট সময়সীমা বেছে নিন; অসম্পূর্ণ হিসাব দেখানো হয়নি।');
      for (const call of rows) {
        const id = String(call.id);
        if (seen.has(id) || !allowedIds.has(String(call.lead_id))) throw new Error('কলের রেকর্ড নির্বাচিত লিডের সঙ্গে মেলেনি। আবার চেষ্টা করুন।');
        seen.add(id);
        calls.push(call);
      }
    }
  }));
  return calls;
}

export async function loadReportLeads(client: ReportClient, country: string, window: ReportWindow, signal?: AbortSignal) {
  validateWindow(window);
  leadCountryFilter(country); // Reject unsupported countries before opening any query.
  const session = createBoundedRead('রিপোর্ট', signal);
  try {
    const [leads, reviewCount] = await Promise.all([
      session.run(requestSignal => readLeads(client, country, window, requestSignal)),
      session.run(requestSignal => readReviewCount(client, window, requestSignal)),
    ]);
    requireUnchanged(await session.run(requestSignal => readReviewCount(client, window, requestSignal)), reviewCount);
    return { leads, reviewCount, completeness: { leads: leads.length } };
  } finally {
    session.dispose();
  }
}

export async function loadReportAnalytics(client: ReportClient, country: string, window: ReportWindow, signal?: AbortSignal) {
  validateWindow(window);
  leadCountryFilter(country);
  const session = createBoundedRead('রিপোর্ট', signal);
  try {
    const [leads, reviewCount, staff] = await Promise.all([
      session.run(requestSignal => readLeads(client, country, window, requestSignal)),
      session.run(requestSignal => readReviewCount(client, window, requestSignal)),
      session.run(requestSignal => readStaff(client, requestSignal)),
    ]);
    const calls = await session.run(requestSignal => readCalls(client, leads, window, requestSignal));
    // Call batches can take longer than the lead read. Recheck the earlier sets
    // before publishing rather than accepting membership drift during that gap.
    const [finalLeads, finalStaff, finalReview] = await Promise.all([
      session.run(requestSignal => leadCount(client, country, window, requestSignal)),
      session.run(requestSignal => staffCount(client, requestSignal)),
      session.run(requestSignal => readReviewCount(client, window, requestSignal)),
    ]);
    requireUnchanged(requireExactCount(finalLeads, 'লিডের তালিকা'), leads.length);
    requireUnchanged(requireExactCount(finalStaff, 'স্টাফের তালিকা'), staff.length);
    requireUnchanged(finalReview, reviewCount);
    return { value: buildStaffReport(leads, calls, staff), reviewCount, completeness: { leads: leads.length, calls: calls.length, staff: staff.length } };
  } finally {
    session.dispose();
  }
}
