import 'server-only';
import { createDashboardReader } from '@/lib/security/dashboard-reader';
import { readBody } from '@/lib/security/http';
import { dayBefore, dhakaDay, summarizeRecords, type Overview, type PassportSummary, type ReceiptSummary } from './overview';

type Reader = Awaited<ReturnType<typeof createDashboardReader>>;

async function body<T>(response: Response): Promise<T> {
  const bytes = await readBody(new Request('http://preview.invalid', { method: 'POST', body: response.body,
    headers: response.headers, duplex: 'half' } as RequestInit), 4 * 1024 * 1024);
  return JSON.parse(new TextDecoder().decode(bytes)) as T;
}

async function rows<T>(read: Reader, table: string, select: string, filters: Record<string, string> = {}, max = 20_000): Promise<T[]> {
  const result: T[] = [];
  let total: number | undefined;
  do {
    const query = new URLSearchParams({ ...filters, select, order: 'id.asc', limit: '1000', offset: String(result.length) });
    const response = await read(table, query, new Headers({ Prefer: 'count=exact' }));
    const rawTotal = response.headers.get('content-range')?.split('/')[1];
    if (!rawTotal || !/^\d+$/.test(rawTotal)) throw Error('OVERVIEW_COUNT_UNAVAILABLE');
    total = Number(rawTotal);
    if (total > max) throw Error('OVERVIEW_AGGREGATION_LIMIT');
    const page = await body<T[]>(response);
    if (!Array.isArray(page) || (!page.length && result.length < total)) throw Error('OVERVIEW_INCOMPLETE_DATA');
    result.push(...page);
  } while (result.length < total);
  if (result.length !== total) throw Error('OVERVIEW_DATA_CHANGED_RETRY');
  return result;
}

async function count(read: Reader, table: string, filters: Record<string, string> = {}) {
  const response = await read(table, new URLSearchParams({ ...filters, select: 'id', limit: '1' }), new Headers({ Prefer: 'count=exact' }), 'HEAD');
  const value = response.headers.get('content-range')?.split('/')[1];
  if (!value || !/^\d+$/.test(value)) throw Error('OVERVIEW_COUNT_UNAVAILABLE');
  return Number(value);
}

export async function loadOverview(request: Request): Promise<Overview> {
  const read = await createDashboardReader(request);
  const now = new Date(), today = dhakaDay(now);
  const stageLabels = ['New', 'Contacted', 'Interested', 'Will Visit Office', 'Verified', 'Not Interested', 'Recycled'];
  // Exact HEAD counts avoid downloading tens of thousands of private lead rows.
  const jobs: Array<() => Promise<unknown>> = [
    () => rows<PassportSummary>(read, 'passport_list', 'id,status,medical_status,police_status,mofa_status,tasheer_status,visa_status,bmet_status,ticket_status,is_delivered,due,amount,paid'),
    () => rows<ReceiptSummary>(read, 'money_receipts', 'id,date,amount,status'),
    // A legacy interview query can return zero under default-deny RLS. Other verified totals remain independent.
    () => count(read, 'interview_list').catch(() => null), () => count(read, 'staff_list'), () => count(read, 'leads'),
    () => count(read, 'whatsapp_conversations'),
    () => count(read, 'leads', { next_followup_date: `eq.${today}`, status: 'not.in.(Not Interested,Recycled)' }),
    () => count(read, 'leads', { next_followup_date: `lt.${today}`, status: 'in.(New,Contacted,Interested,Will Visit Office)' }),
    ...stageLabels.map(status => () => count(read, 'leads', { status: `eq.${status}` })),
    async () => body<Overview['notices']>(await read('notices', new URLSearchParams({ select: 'id,title,message', is_active: 'eq.true', order: 'id.desc', limit: '3' }))),
    async () => body<Overview['activity']>(await read('activity_logs', new URLSearchParams({ select: 'id,created_at,action_type,module,username', created_at: `gte.${dayBefore(today, 30)}T00:00:00+06:00`, order: 'id.desc', limit: '5' }))),
  ];
  // Bound parallelism; a refresh authenticates once and never causes writes.
  const results: unknown[] = new Array(jobs.length);
  let next = 0;
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (next < jobs.length) { const index = next++; const started=Date.now(); try{results[index] = await jobs[index]();}catch(error){console.error('[dashboard-read-job]',{job:index,elapsedMs:Date.now()-started});throw error;} }
  }));
  const [passports, receipts, interviews, staff, leads, conversations, followupsToday, followupsOverdue] = results as [PassportSummary[], ReceiptSummary[], number | null, number, number, number, number, number];
  const stages = stageLabels.map((label, i) => ({ label, count: results[8 + i] as number }));
  const known = stages.reduce((sum, stage) => sum + stage.count, 0);
  if (known > leads) throw Error('OVERVIEW_DATA_CHANGED_RETRY');
  if (known < leads) stages.push({ label: 'Other / unset', count: leads - known });
  return { ...summarizeRecords(passports, receipts, today), checkedAt: new Date().toISOString(), today,
    interviews: interviews !== null && interviews > 0 ? interviews : null, staff, leads, conversations, followupsToday, followupsOverdue, stages,
    notices: results[15] as Overview['notices'], activity: results[16] as Overview['activity'] };
}
