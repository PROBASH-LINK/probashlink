import type { SupabaseClient } from '@supabase/supabase-js';
import { createBoundedRead, readCompleteReportRows } from '@/lib/reports/paged-read';

type WorkClient = Pick<SupabaseClient, 'from'>;
export type WorkPassport = {
  id: number; name: string | null; passport_no: string | null; staff: string | null;
  category: string | null; amount: number | null; due: number | null;
  ksa_status: string | null; ksa_status_note: string | null; show_in_work_mgt: boolean;
  iqama_no: string | null; mobile: string | null;
  flight_date: string | null; country: string;
};
type WorkCost = { id: number; passport_id: number; job_arrangement_cost: number | null; other_costs: number | null };
const columns = 'id, name, passport_no, staff, category, amount, due, ksa_status, ksa_status_note, show_in_work_mgt, iqama_no, mobile, flight_date, country';

/** Large legacy inline scans are fetched only for an already requested notification. */
export async function readWorkPassportScan(client: WorkClient, passportId: number | string, country: string, signal?: AbortSignal): Promise<string | null> {
  if (!/^[1-9]\d*$/.test(String(passportId)) || !country.trim()) throw new Error('পাসপোর্টের পরিচয় বা দেশ সঠিক নয়।');
  const session = createBoundedRead('পাসপোর্টের কপি', signal, 20_000);
  try {
    const result = await session.run(requestSignal => client.from('passport_list')
      .select('id, country, passport_scan').eq('id', passportId).eq('country', country)
      .abortSignal(requestSignal).maybeSingle());
    if (result.error || !result.data || String(result.data.id) !== String(passportId) || result.data.country !== country ||
        (result.data.passport_scan !== null && typeof result.data.passport_scan !== 'string')) {
      throw new Error('পাসপোর্টের কপি পড়া যায়নি। Manager notification queue-তে যোগ হয়নি।');
    }
    return result.data.passport_scan || null;
  } finally { session.dispose(); }
}

/** Read existing RLS-visible rows completely before publishing either list or costs. */
export async function readWorkManagement(client: WorkClient, country: string, signal: AbortSignal) {
  const session = createBoundedRead('Work Management', signal);
  try { return await session.run(requestSignal => loadWorkManagement(client, country, requestSignal)); }
  finally { session.dispose(); }
}

async function loadWorkManagement(client: WorkClient, country: string, signal: AbortSignal) {
  const passportFilter = () => client.from('passport_list');
  const passports = await readCompleteReportRows<WorkPassport>({
    label: 'Work Management পাসপোর্ট', signal, pageSize: 100,
    readPage: (afterId, pageSize, requestSignal) => {
      let query = passportFilter().select(columns, { count: 'exact' })
        .eq('status', 'Delivered').eq('show_in_work_mgt', true).eq('country', country)
        .order('id', { ascending: true }).range(0, pageSize - 1).abortSignal(requestSignal);
      if (afterId !== null) query = query.gt('id', afterId);
      return query;
    },
    readCount: requestSignal => passportFilter().select('id', { count: 'exact', head: true })
      .eq('status', 'Delivered').eq('show_in_work_mgt', true).eq('country', country).abortSignal(requestSignal),
  });
  if (passports.some(row => row.country !== country)) throw new Error('Work Management-এর দেশ মিলছে না। আবার চেষ্টা করুন।');
  const costs: Record<number, WorkCost> = {};
  for (let index = 0; index < passports.length; index += 100) {
    const ids = passports.slice(index, index + 100).map(row => row.id);
    const batch = await readCompleteReportRows<WorkCost>({
      label: 'Work Management খরচ', signal, pageSize: 100,
      readPage: (afterId, pageSize, requestSignal) => {
        let query = client.from('passport_costs').select('id, passport_id, job_arrangement_cost, other_costs', { count: 'exact' })
          .in('passport_id', ids).order('id', { ascending: true }).range(0, pageSize - 1).abortSignal(requestSignal);
        if (afterId !== null) query = query.gt('id', afterId);
        return query;
      },
      readCount: requestSignal => client.from('passport_costs').select('id', { count: 'exact', head: true })
        .in('passport_id', ids).abortSignal(requestSignal),
    });
    for (const row of batch) {
      if (!ids.includes(row.passport_id) || costs[row.passport_id]) throw new Error('Work Management-এর খরচের তালিকা মিলছে না। আবার চেষ্টা করুন।');
      costs[row.passport_id] = row;
    }
  }
  // Existing status-priority sorting uses DESC id within each status group.
  return { passports: passports.reverse(), costs };
}

type ReadToken = { country: string; generation: number; signal: AbortSignal };
export function createWorkReadGate() {
  let country = '', generation = 0, controller: AbortController | null = null, ready: ReadToken | null = null;
  const accepts = (token: ReadToken) => !token.signal.aborted && token.country === country && token.generation === generation;
  const invalidate = () => { controller?.abort(); generation += 1; ready = null; };
  return {
    setScope(next: string) { if (next !== country) { invalidate(); country = next; } },
    begin(next: string): ReadToken { invalidate(); country = next; controller = new AbortController(); return { country, generation, signal: controller.signal }; },
    accepts,
    complete(token: ReadToken) { if (accepts(token)) ready = token; },
    capture() { return ready; },
    inScope(next: string) { return next === country; },
    isReady(next: string) { return ready !== null && next === country && accepts(ready); },
    canUse(token: ReadToken | null, next: string) { return token !== null && token === ready && next === country && accepts(token); },
    invalidate,
  };
}
