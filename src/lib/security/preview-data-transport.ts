export const previewDataEvent = 'alislah-preview-data';
export type PreviewReport={state:string;message?:string;resource?:string};
export function applyPreviewReport(previous:Record<string,string>,detail:PreviewReport){
  const key=(detail.state==='read-only'?'write:':'')+(detail.resource||'unknown');
  if(detail.state==='connected'){
    if(!(key in previous))return previous;
    const next={...previous};delete next[key];return next;
  }
  return detail.message?{...previous,[key]:detail.message}:previous;
}

function report(state: 'connected' | 'error' | 'read-only', message?: string, resource?:string) {
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(previewDataEvent, { detail: { state, message, resource } }));
}

export function previewDataFetch(upstream: typeof fetch = fetch): typeof fetch {
  return async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    const method = (init?.method || (input instanceof Request ? input.method : 'GET')).toUpperCase();
    const table = /^\/rest\/v1\/([a-z_][a-z_0-9]*)$/.exec(url.pathname)?.[1];
    if (url.origin !== 'http://127.0.0.1:54329' || url.username || url.password || !table || !['GET', 'HEAD'].includes(method)) {
      const message = 'এটি আসল ডাটার প্রিভিউ। এখানে তথ্য যোগ, পরিবর্তন, মুছে ফেলা বা ফাইল আপলোড চালু নেই।';
      report('read-only', message, table);
      return Response.json({ code: 'PREVIEW_READ_ONLY', message, details: null, hint: null }, { status: 403 });
    }
    const source = new Headers(init?.headers || (input instanceof Request ? input.headers : undefined));
    const headers = new Headers();
    // Never forward synthetic Auth, API keys, cookies or arbitrary browser headers.
    for (const name of ['accept', 'prefer', 'range', 'range-unit', 'accept-profile']) {
      if (source.has(name)) headers.set(name, source.get(name)!);
    }
    if (!headers.has('accept')) headers.set('accept', 'application/json');
    try {
      const response = await upstream(`/api/preview/data/${table}${url.search}`, {
        method, headers, signal: init?.signal || (input instanceof Request ? input.signal : undefined),
        credentials: 'same-origin', cache: 'no-store', redirect: 'error',
      });
      if (response.ok) report('connected',undefined,table);
      else {
        const error = await response.clone().json().catch(() => null);
        report('error', error?.message || 'ডাটা লোড হয়নি। সংযোগ বা লগইন পরীক্ষা করুন; খালি তালিকাকে প্রকৃত হিসাব ধরে নেবেন না।',table);
      }
      return response;
    } catch (error) {
      // Switching chats cancels the old read. Cancellation is not a database outage.
      const signal=init?.signal||(input instanceof Request?input.signal:undefined);
      if(signal?.aborted||(error instanceof Error&&error.name==='AbortError'))throw error;
      report('error', 'ডাটাবেজের সংযোগ পাওয়া যাচ্ছে না। পৃষ্ঠাটি আবার লোড করুন।',table);
      return Response.json({ code: 'PREVIEW_CONNECTION_FAILED', message: 'ডাটা লোড হয়নি। আবার চেষ্টা করুন।', details: null, hint: null }, { status: 503 });
    }
  };
}
