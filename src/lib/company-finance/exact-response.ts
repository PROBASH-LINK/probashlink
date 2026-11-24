/**
 * PostgREST returns jsonb numeric fields as JSON numbers. Preserve their original
 * decimal spelling before the Supabase SDK parses the body into binary64 numbers.
 */
export async function exactFinanceResponse(input: RequestInfo | URL, init: RequestInit | undefined, response: Response) {
  const url = new URL(input instanceof Request ? input.url : String(input));
  if (!response.ok || !['/rest/v1/rpc/master_company_finance_read','/rest/v1/rpc/company_master_finance_read'].includes(url.pathname) ||
      (init?.method ?? (input instanceof Request ? input.method : 'GET')) !== 'POST') return response;
  const body = typeof init?.body === 'string' ? init.body : null;
  if (!body) throw Error('FINANCE_REQUEST_VIEW_UNVERIFIED');
  if (JSON.parse(body)?.p_view !== 'finance') return response;

  const text = await response.text();
  const exact = JSON.parse(text, function(key, value: unknown, context?: {source?: string}) {
    if (typeof value !== 'number') return value;
    if (key==='id' || key.endsWith('_id')) {
      if (typeof context?.source !== 'string' || !/^\d+$/.test(context.source)) throw Error('FINANCE_ID_UNVERIFIED');
      return Number.isSafeInteger(value) ? value : context.source;
    }
    if (!['amount','paid','due'].includes(key)) return value;
    if (typeof context?.source !== 'string') throw Error('FINANCE_DECIMAL_SOURCE_UNAVAILABLE');
    // Preserve ordinary numeric fields for existing consumers when the JSON decimal
    // round-trips and adjacent units remain distinct even at four currency decimals.
    const canonical=context.source.replace(/(\.\d*?[1-9])0+$|\.0+$/, '$1');
    if (Math.abs(value)<2**39 && canonical===String(value)) return value;
    return context.source;
  });
  const headers = new Headers(response.headers);
  headers.delete('content-encoding');
  headers.delete('content-length');
  return new Response(JSON.stringify(exact), {status:response.status, statusText:response.statusText, headers});
}
