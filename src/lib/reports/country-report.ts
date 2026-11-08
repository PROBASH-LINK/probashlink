import { REPORT_COUNTRIES, isSupportedCountry } from '@/lib/finance/country-scope';

export type ReportRange = 'today' | 'week' | 'month';
export type ReportWindow = { start: string; end: string; label: string };

const quoted = (value: string) => `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
const absent = (column: string) => `or(${column}.is.null,${column}.eq."")`;

/** Neither a company label nor a conflicting second country is country evidence. */
export function leadCountryFilter(country: string): string {
  if (!isSupportedCountry(country)) throw new Error('অসমর্থিত দেশ নির্বাচন করা হয়েছে।');
  const value = quoted(country);
  return `and(country.eq.${value},or(target_country.is.null,target_country.eq."",target_country.eq.${value})),and(${absent('country')},target_country.eq.${value})`;
}

/** A single HEAD query counts all ambiguous rows without downloading personal data. */
export function leadCountryReviewFilter(): string {
  const allowed = ['""', ...REPORT_COUNTRIES.map(quoted)].join(',');
  return [
    `and(${absent('country')},${absent('target_country')})`,
    `and(country.not.is.null,country.not.in.(${allowed}))`,
    `and(${absent('country')},target_country.not.is.null,target_country.not.in.(${allowed}))`,
    ...REPORT_COUNTRIES.map(country => `and(country.eq.${quoted(country)},target_country.not.is.null,target_country.not.in.("",${quoted(country)}))`),
  ].join(',');
}

/** Keep the established seven/thirty day lookback, and print its exact boundaries. */
export function reportWindow(range: ReportRange, now = new Date()): ReportWindow {
  const date = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(now);
  const start = new Date(`${date}T00:00:00+06:00`);
  start.setTime(start.getTime() - (range === 'week' ? 7 : range === 'month' ? 30 : 0) * 86400000);
  const format = (value: Date) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Dhaka', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }).format(value);
  return { start: start.toISOString(), end: now.toISOString(), label: `${format(start)} – ${format(now)} (Dhaka)` };
}

export function requireCompleteRows<T>(result: { data: T[] | null; error: { message?: string } | null; count: number | null }, label: string): T[] {
  if (result.error) throw new Error(`${label} লোড করা যায়নি। আবার চেষ্টা করুন।`);
  if (!Array.isArray(result.data) || result.count === null || result.count !== result.data.length) {
    throw new Error(`${label}-এর সব তথ্য একসঙ্গে পাওয়া যায়নি। অসম্পূর্ণ হিসাব দেখানো বা ডাউনলোড বন্ধ আছে; ছোট সময়সীমা বেছে নিন।`);
  }
  return result.data;
}

export async function readScopedCalls<T>(leadIds: (number | string)[], readBatch: (ids: string[]) => PromiseLike<{ data: T[] | null; error: { message?: string } | null; count: number | null }>): Promise<T[]> {
  const ids = [...new Set(leadIds.map(String))];
  const rows: T[] = [];
  // Bound URL size; do not fetch unrelated countries' calls or silently accept a capped batch.
  for (let index = 0; index < ids.length; index += 200) {
    rows.push(...requireCompleteRows(await readBatch(ids.slice(index, index + 200)), 'কলের তালিকা'));
  }
  return rows;
}

type Token = { scope: string; generation: number };
/** Invalidates old loads and in-progress image captures, including A → B → A switches. */
export function createReportScopeGate() {
  let scope = '', generation = 0, ready: Token | null = null;
  const matches = (token: Token) => token.scope === scope && token.generation === generation;
  return {
    setScope(next: string) { if (scope !== next) { scope = next; generation += 1; ready = null; } },
    begin(next: string): Token { scope = next; generation += 1; ready = null; return { scope, generation }; },
    accepts: matches,
    complete(token: Token) { if (matches(token)) ready = token; },
    invalidate() { generation += 1; ready = null; },
    capture() { return ready; },
    canExport(token: Token | null) { return token !== null && ready === token && matches(token); },
  };
}

type StaffStat={username:string;totalAssigned:number;totalCalled:number;uncalledLeads:number;updatedLeads:number;totalResponseTimeMins:number;totalInterested:number;on_ad:boolean};
export function buildStaffReport(
  leads: { id: number | string; assigned_to: string | null; created_at: string; status: string | null }[],
  calls: { lead_id: number | string; created_at: string }[],
  staffList: { username: string | null; name: string | null; on_ad: boolean | null }[],
) {
      const staffData: Record<string, StaffStat> = {};
      // Calls arrive from independently paged lead batches. Preserve the earliest
      // response semantics without scanning the entire call history for each lead.
      const firstCalls = new Map<string, { created_at: string }>();
      for (const call of calls || []) {
        const key = String(call.lead_id);
        const first = firstCalls.get(key);
        if (!first || Date.parse(call.created_at) < Date.parse(first.created_at)) firstCalls.set(key, call);
      }

      (staffList || []).forEach(staff => {
        const staffKey = (staff.username || staff.name || '').toLowerCase().trim();
        if (staffKey) {
          staffData[staffKey] = {
            username: staff.username || staff.name || staffKey,
            totalAssigned: 0,
            totalCalled: 0,
            uncalledLeads: 0,
            updatedLeads: 0,
            totalResponseTimeMins: 0,
            totalInterested: 0,
            on_ad: Boolean(staff.on_ad)
          };
        }
      });

      if (leads) {
        leads.forEach(lead => {
          const staffRaw = lead.assigned_to || "Unassigned";
          const staffKey = staffRaw.toLowerCase().trim();

          if (!staffData[staffKey]) {
            staffData[staffKey] = {
              username: staffRaw,
              totalAssigned: 0,
              totalCalled: 0,
              uncalledLeads: 0,
              updatedLeads: 0,
              totalResponseTimeMins: 0,
              totalInterested: 0,
              on_ad: true
            };
          }

          staffData[staffKey].totalAssigned += 1;

          if (lead.status === "New") staffData[staffKey].uncalledLeads += 1;
          else staffData[staffKey].updatedLeads += 1;

          if (lead.status === "Interested" || lead.status === "Will Visit Office") {
            staffData[staffKey].totalInterested += 1;
          }

          const firstCall = firstCalls.get(String(lead.id));
          if (firstCall) {
            const leadTime = new Date(lead.created_at).getTime();
            const callTime = new Date(firstCall.created_at).getTime();
            staffData[staffKey].totalCalled += 1;
            staffData[staffKey].totalResponseTimeMins += Math.max(0, (callTime - leadTime) / (1000 * 60));
          }
        });
      }

      const formattedData = Object.values(staffData)
        .filter((s) => s.totalAssigned > 0)
        .map((s) => {
          const avgMins = s.totalCalled > 0 ? Math.round(s.totalResponseTimeMins / s.totalCalled) : 0;
          const convRate = s.totalAssigned > 0 ? Math.round((s.totalInterested / s.totalAssigned) * 100) : 0;

          let score = 100 - (s.uncalledLeads * 30) + (s.updatedLeads * 25) + (s.totalCalled * 15);
          score = Math.max(1, score);
          const isBlocked = s.uncalledLeads >= 5;

          // 🚀 রুল ১০: ২০টির বেশি ফাইল ওপেন করলে Rocket Closer ব্যাজ
          const isRocketCloser = s.updatedLeads >= 20;

          return {
            ...s,
            avgResponseTime: avgMins,
            conversionRate: convRate,
            score,
            isBlocked,
            isRocketCloser
          };
        });

      const sortedResult = formattedData.sort((a, b) => {
        if (a.isBlocked !== b.isBlocked) return a.isBlocked ? 1 : -1;
        if (a.uncalledLeads !== b.uncalledLeads) return a.uncalledLeads - b.uncalledLeads;
        if (b.score !== a.score) return b.score - a.score;
        if (b.conversionRate !== a.conversionRate) return b.conversionRate - a.conversionRate;
        const aTime = a.totalCalled > 0 ? a.avgResponseTime : 999999;
        const bTime = b.totalCalled > 0 ? b.avgResponseTime : 999999;
        return aTime - bTime;
      });

  return sortedResult;
}
