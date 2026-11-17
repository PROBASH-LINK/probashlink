type ReadError = { message?: string } | null;
export type ExactCountResult = { count: number | null; error: ReadError };
export type ExactPageResult<T> = ExactCountResult & { data: T[] | null };
type RowIdentity = { id: number | string };

const MAX_ROWS = 100_000;
const MAX_PAGES = 400;
const MAX_TIMEOUT_MS = 120_000;

function stoppedError(timedOut: boolean, label: string) {
  const error = new Error(timedOut
    ? `${label} পড়ার সময়সীমা শেষ হয়েছে। আবার চেষ্টা করুন বা ছোট সময়সীমা বেছে নিন।`
    : 'তথ্য পড়ার অনুরোধ বাতিল হয়েছে।');
  error.name = timedOut ? 'TimeoutError' : 'AbortError';
  return error;
}

/** One deadline also rejects adapters that fail to settle after their fetch is aborted. */
export function createBoundedRead(label: string, signal?: AbortSignal, timeoutMs = 60_000) {
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > MAX_TIMEOUT_MS) {
    throw new Error('তথ্য পড়ার সময়সীমা সঠিক নয়।');
  }
  const controller = new AbortController();
  let timedOut = false;
  const onAbort = () => controller.abort();
  if (signal?.aborted) controller.abort();
  else signal?.addEventListener('abort', onAbort, { once: true });
  const timer = setTimeout(() => { timedOut = true; controller.abort(); }, timeoutMs);
  return {
    signal: controller.signal,
    async run<T>(operation: (signal: AbortSignal) => PromiseLike<T>): Promise<T> {
      if (controller.signal.aborted) throw stoppedError(timedOut, label);
      return new Promise<T>((resolve, reject) => {
        const rejectAbort = () => reject(stoppedError(timedOut, label));
        controller.signal.addEventListener('abort', rejectAbort, { once: true });
        Promise.resolve().then(() => {
          if (controller.signal.aborted) throw stoppedError(timedOut, label);
          return operation(controller.signal);
        }).then(value => {
          if (controller.signal.aborted) rejectAbort();
          else resolve(value);
        }, reject).finally(() => controller.signal.removeEventListener('abort', rejectAbort));
      });
    },
    dispose() {
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
      controller.abort();
    },
  };
}

export function requireExactCount(result: ExactCountResult, label: string): number {
  if (result.error) throw new Error(`${label} পড়া যায়নি। আবার চেষ্টা করুন।`);
  if (!Number.isSafeInteger(result.count) || result.count === null || result.count < 0) {
    throw new Error(`${label}-এর মোট সংখ্যা নিশ্চিত করা যায়নি। আবার চেষ্টা করুন।`);
  }
  return result.count;
}

function identity(value: number | string, label: string): bigint {
  if ((typeof value === 'number' && !Number.isSafeInteger(value)) ||
      (typeof value !== 'number' && (typeof value !== 'string' || !/^-?\d+$/.test(value)))) {
    throw new Error(`${label}-এর রেকর্ড পরিচয় যাচাই করা যায়নি। আবার চেষ্টা করুন।`);
  }
  return BigInt(value);
}

/**
 * Readers must use a unique numeric id ASC, then id > afterId and range(0, size - 1).
 * The exact count on every page is for that remaining query, without the range cap.
 * A shorter server page is continued, never treated as proof of completion.
 * Count/identity checks detect paging drift; these HTTP reads are not a DB snapshot.
 */
export async function readCompleteReportRows<T extends RowIdentity>(options: {
  label: string;
  readPage: (afterId: string | null, pageSize: number, signal: AbortSignal) => PromiseLike<ExactPageResult<T>>;
  readCount: (signal: AbortSignal) => PromiseLike<ExactCountResult>;
  signal?: AbortSignal;
  pageSize?: number;
  maxRows?: number;
  maxPages?: number;
  timeoutMs?: number;
}): Promise<T[]> {
  const { label, readPage, readCount, signal, pageSize = 500, maxRows = 50_000, maxPages = 200, timeoutMs } = options;
  if (!Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > 1000 ||
      !Number.isSafeInteger(maxRows) || maxRows < 1 || maxRows > MAX_ROWS ||
      !Number.isSafeInteger(maxPages) || maxPages < 1 || maxPages > MAX_PAGES) {
    throw new Error('তথ্য পড়ার সীমা সঠিক নয়।');
  }
  const session = createBoundedRead(label, signal, timeoutMs);
  const rows: T[] = [];
  let total: number | null = null, cursor: bigint | null = null, page = 0;
  const changed = () => new Error(`${label} পড়ার সময়ে তথ্য বদলেছে বা কিছু তথ্য পাওয়া যায়নি। অসম্পূর্ণ হিসাব বন্ধ আছে; আবার চেষ্টা করুন।`);
  const tooLarge = () => new Error(`${label} এই ভিউয়ের নিরাপদ সীমার চেয়ে বড়। ছোট সময়সীমা বেছে নিন; অসম্পূর্ণ হিসাব দেখানো হয়নি।`);
  try {
    do {
      if (page >= maxPages) throw tooLarge();
      const result = await session.run(requestSignal => readPage(cursor?.toString() ?? null, pageSize, requestSignal));
      page += 1;
      const remaining = requireExactCount(result, label);
      if (total === null) {
        total = remaining;
        if (total > maxRows) throw tooLarge();
      }
      if (remaining !== total - rows.length || !Array.isArray(result.data) ||
          result.data.length > Math.min(pageSize, remaining) || (remaining > 0 && result.data.length === 0)) {
        throw changed();
      }
      for (const row of result.data) {
        const next = identity(row?.id, label);
        // This rejects duplicate rows within a page and across pages, even if count is unchanged.
        if (cursor !== null && next <= cursor) throw changed();
        cursor = next;
        rows.push(row);
      }
    } while (rows.length < total);
    const finalCount = requireExactCount(await session.run(readCount), label);
    if (finalCount !== total) throw changed();
    return rows;
  } finally {
    session.dispose();
  }
}
